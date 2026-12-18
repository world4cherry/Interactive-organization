import {degrees,anchor} from '../manipulation/rod.js';
import {chooseSnap,snapCost} from '../manipulation/snap.js';
import {axes} from '../geometry/layout.js';
import {groupOrders,onDesk} from './order.js';

// Assist is a gesture preference. The finish criteria are independent.
export const alignmentGroup={
 id:'snap',label:'对齐',tip:'只微调提起的彩铅。两支之间优先居中，已有扇形和收好标准保持不变。',
 rows:[
  ['snapAngle','角度容差',12,0,20,1,'°'],
  ['snapReach','侧向捕获范围',56,32,80,1,'格'],
  ['snapDistance','最大修正距离',18,1,30,1,'格'],
  ['snapSide','横向修正上限',12,1,20,1,'格'],
  ['snapPitch','默认中心距',44,32,56,1,'格']
 ]
};
export function alignmentSettings(input,prior){
 const out={};
 for(const [key,,base,lo,hi] of alignmentGroup.rows){
  const raw=Number.isFinite(input?.[key])?input[key]:prior?.[key];
  out[key]=Number.isFinite(raw)?Math.max(lo,Math.min(hi,Math.round(raw))):base;
 }
 return out;
}

const eps=1e-5;
const delta=(a,b)=>Math.abs(degrees(a.angle-b.angle));
function references(others,held,p){
 const near=[];
 for(const ref of others){
  if(delta(held,ref)>p.snapAngle+eps)continue;
  const axis=axes(ref.angle);
  const side=axis.across(held)-axis.across(ref);
  if(Math.abs(side)<held.h-1||Math.abs(side)>p.snapReach+p.snapSide+eps||
     Math.abs(axis.along(held)-axis.along(ref))>p.snapDistance+eps)continue;
  near.push({ref,axis,side});
 }
 return near.sort((a,b)=>Math.abs(a.side)-Math.abs(b.side)||a.ref.id.localeCompare(b.ref.id));
}

function outerPose(held,{ref,axis,side},others,p){
 // Extend an established row using the closest gap on its far side.
 const sign=Math.sign(side),{along,across,x,y}=axis;
 let gap=Infinity;
 for(const q of others){
  if(q===ref||delta(q,ref)>p.snapAngle+eps||Math.abs(along(q)-along(ref))>p.snapDistance+eps)continue;
  const d=(across(ref)-across(q))*sign;
  if(d>0&&d<=p.snapReach+eps)gap=Math.min(gap,d);
 }
 const step=sign*(Number.isFinite(gap)?gap:p.snapPitch);
 return {...held,x:ref.x-y*step,y:ref.y+x*step,angle:ref.angle};
}

function between(held,a,b){
 return {...held,x:(a.x+b.x)/2,y:(a.y+b.y)/2,
  angle:degrees(a.angle+degrees(b.angle-a.angle)/2)};
}

// Read the raw layout first. A new contact may join two groups. Every
// previously tidy group must remain intact, even if another is unfinished.
export function matchNeighbour(items,held,check,params,previousKey=null){
 if(!held||held.parked)return null;
 const p=alignmentSettings(params);
 const live=items.filter(q=>!q.parked),others=live.filter(q=>q.id!==held.id);
 const near=references(others,held,p);
 if(!near.length||Math.abs(near[0].side)>p.snapReach+eps)return null;
 const protectedRows=groupOrders(live).filter(r=>r.order.neat);
 if(protectedRows.some(r=>r.order.kind==='fan'&&r.group.includes(held)))return null;
 const candidates=[];
 function offer(pose,refs){
  const score=snapCost(held,pose,p);
  if(!Number.isFinite(score)||!onDesk(pose))return;
  const next=items.map(q=>q.id===held.id?pose:q);
  const g=check(next);
  if(!g.valid||[pose,...refs].some(q=>g.coveredIds.includes(q.id)))return;
  const groups=groupOrders(next.filter(q=>!q.parked));
  for(const {order} of protectedRows){
   if(!groups.some(r=>r.order.neat&&r.order.kind===order.kind&&
    order.ids.every(id=>r.order.ids.includes(id))))return;
  }
  const neat=groups.find(r=>r.group.includes(pose)).order.neat;
  const ids=refs.map(r=>r.id).sort();
  candidates.push({pose,items:next,ref:ids[0],key:ids.join('+'),score,priority:(neat?2:0)+ids.length});
 }
 const a=near[0],b=near.find(q=>q.side*a.side<0);
 if(b){
  // Do not propose one-sided spacing in a gap. Either align to both
  // neighbours or leave the player's exact drop point alone.
  const centre=between(held,a.ref,b.ref);
  const {across}=axes(centre.angle);
  if(Math.abs(across(a.ref)-across(b.ref))<=2*p.snapReach+eps)
   offer(centre,[a.ref,b.ref]);
 }else for(const q of near){
  if(Math.abs(q.side)<=p.snapReach+eps)offer(outerPose(held,q,others,p),[q.ref]);
 }
 return chooseSnap(candidates,previousKey);
}

export function withAlignment(engine,check,params){
 if(!engine)return null;
 const limits=alignmentSettings(params);
 let previous=null;
 return {...engine,move(x,y){
  const v=engine.move(x,y),f=v.effect;
  if(f.kind!=='carry'||!v.valid||f.parked){previous=null;return v}
  const q=v.items.find(p=>p.id===f.id);
  const match=matchNeighbour(v.items,q,check,limits,previous);
  previous=match?.key??null;
  if(!match)return v;
  const {pose:p,items,ref}=match;
  return {...v,items,effect:{...f,x:p.x,y:p.y,angle:p.angle,
   grip:anchor(p,f.hit.u,f.hit.v),aligned:ref}};
 }};
}
