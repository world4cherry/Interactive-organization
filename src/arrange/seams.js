import {carryBook} from '../shelf/insertion.js';
import {bookBox,penetration} from '../reading/physicsShape.js';
import {bounds,canLift,checkSurface} from '../reading/surfaces.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const walls=bounds.shelf;
const epsilon=.0001;
const leaning=b=>Math.abs(b.angle)>.05&&Math.abs(b.angle)<89.95;

// Project a tilted spine onto its standing footprint, keeping the lower
// outside corner in place. Its overhang must not hide the mouth of a gap.
function foot(b){
 const box=bookBox(b);
 if(Math.abs(b.angle)>=89.95||b.z>.1)
  return {fixed:true,id:b.id,x:b.x,left:box.left,right:box.right};
 const x=b.x-Math.sign(b.angle)*(box.halfX-b.w/2);
 return {id:b.id,x,left:x-b.w/2,right:x+b.w/2,book:b,
  pose:{...b,x,angle:0,z:0,support:null}};
}

// A pile is a single immovable boundary, including any overhanging cover.
// Only the floor row on the chosen side of it participates in a squeeze.
function segments(items,b){
 const parts=items.filter(p=>p.zone==='shelf'&&p.id!==b.id).map(foot);
 const posts=[];
 for(const p of parts.filter(q=>q.fixed).sort((a,c)=>a.left-c.left)){
  const prev=posts.at(-1);
  if(prev&&p.left<=prev.right+epsilon){
   prev.right=Math.max(prev.right,p.right);
   prev.x=(prev.left+prev.right)/2;
  }else posts.push(p);
 }
 return [...posts,...parts.filter(q=>!q.fixed)].sort((a,c)=>a.x-c.x);
}

function choices(items,b,x,parameters){
 const parts=segments(items,b),half=b.w/2;
 const tolerance=Number.isFinite(parameters.seamTolerance)?Math.max(0,parameters.seamTolerance):30;
 const overFlat=parts.some(p=>p.fixed&&x>=p.left&&x<=p.right);
 const list=[];
 for(let slot=0;slot<=parts.length;slot++){
  const a=parts[slot-1],c=parts[slot];
  let lo=a?.right??walls.left,hi=c?.left??walls.right;
  if(hi<lo)lo=hi=(lo+hi)/2;
  const distance=Math.max(0,lo-x,x-hi);
  const edge=!overFlat&&((!a&&x<=walls.left+half+5)||(!c&&x>=walls.right-half-5));
  const open=edge||distance<=tolerance+epsilon;
  const seam={slot,lo,hi,left:a?.id??null,right:c?.id??null,open,distance,tolerance,
   overFlat,empty:!parts.length,at:clamp((lo+hi)/2,walls.left+half,walls.right-half)};
  list.push({seam,edge,parts});
 }
 return list.sort((a,c)=>Number(c.edge)-Number(a.edge)||a.seam.distance-c.seam.distance);
}

// Reuse the original compression solver with the selected gap as the
// pointer. Its internal 27-unit hit margin no longer decides S1.4 intent.
function squeeze(span,slot,left,right,b,aim){
 if(span.reduce((w,p)=>w+p.book.w,b.w)>right-left+epsilon)return null;
 const driver={...b,zone:'shelf',z:0,angle:0,support:null,parked:true};
 const engine=carryBook([...span.map(p=>p.pose),driver],driver,{bounds:{left,right},front:308},600);
 const sample=p=>engine.move(aim,410-70*p);
 const final=sample(1);
 if(final.effect.slot!==slot||final.effect.progress!==1)return null;
 return {span,sample,final};
}

function plan({seam,parts},b,x){
 let start=seam.slot,end=start;
 while(parts[start-1]?.book)start--;
 while(parts[end]?.book)end++;
 const left=parts[start-1]?.right??walls.left,right=parts[end]?.left??walls.right;
 const row=parts.slice(start,end),slot=seam.slot-start,aim=clamp(x,seam.lo,seam.hi);
 seam.space=right-left-row.reduce((w,p)=>w+p.book.w,0);
 let result=squeeze(row,slot,left,right,b,aim);
 if(!result)return null;
 // If the opposite side can absorb the displacement, stop at a leaning
 // neighbour instead of disturbing it. A slope directly covering the
 // intended landing is deliberately left in the active row to stand up.
 const target={...b,x:result.final.effect.at,z:0,angle:0};
 const guard=p=>leaning(p.book)&&penetration(p.book,target)<=epsilon;
 const lo=row.slice(0,slot).findLastIndex(guard)+1;
 const hi=row.findIndex((p,i)=>i>=slot&&guard(p));
 if(lo||hi>=0){
  // Actual tilted corners may overhang the edge of a shorter upright
  // spine. Preserve that SAT-validated contact without pushing it closer.
  const l=lo?Math.min(bookBox(row[lo-1].book).right,row[lo]?.left??right):left;
  const r=hi>=0?Math.max(bookBox(row[hi].book).left,row[hi-1]?.right??left):right;
  result=squeeze(row.slice(lo,hi<0?row.length:hi),slot-lo,l,r,b,aim)??result;
 }
 seam.at=result.final.effect.at;
 return result;
}

// open is a pointer hit; fits also considers the available width. A
// controller can still choose a flat landing over the middle of a cover.
export function findSeam(items,b,x,parameters={}){
 const pick=choices(items,b,x,parameters)[0];
 pick.seam.fits=!!plan(pick,b,x);
 return pick.seam;
}

// The projected row plans the required translations only. Restore every
// real slope unless it is touched, or its actual supporting neighbour is
// being moved away. Follow that contact path, never the entire shelf.
function standingSet(span,final,target){
 const raised=new Set(),changed=new Map();
 const byId=new Map(final.items.map(a=>[a.id,a]));
 for(const p of span){
  const to=byId.get(p.id);
  if(Math.abs(p.x-to.x)>epsilon){
   if(leaning(p.book))raised.add(p.id);
   changed.set(p.id,{from:p.book,to});
  }
 }
 for(let i=0;i<span.length;i++){
  let added=false;
  for(const {book:q} of span){
   if(!leaning(q)||raised.has(q.id))continue;
   const interferes=penetration(q,target)>epsilon||[...changed.values()].some(({from,to})=>
    penetration(q,to)>epsilon||(Math.sign(from.x-q.x)===Math.sign(q.angle)&&
     penetration(q,from)>=-.1&&penetration(q,to)<-.1));
   if(!interferes)continue;
   raised.add(q.id);
   changed.set(q.id,{from:q,to:byId.get(q.id)});
   added=true;
  }
  if(!added)break;
 }
 return raised;
}

function realize(items,span,view,raised,target,amount){
 const update=new Map();
 if(amount===1)update.set(target.id,target);
 const byId=new Map(view.items.map(a=>[a.id,a]));
 for(const p of span){
  const q=p.book,move=byId.get(q.id);
  if(raised.has(q.id)){
   const angle=q.angle*(1-amount);
   const x=move.x+Math.sign(angle)*(bookBox({...q,angle}).halfX-q.w/2);
   update.set(q.id,{...q,x,angle:angle||0,z:0,support:null});
  }else if(Math.abs(move.x-p.x)>epsilon)update.set(q.id,{...q,x:move.x});
 }
 return items.map(q=>update.get(q.id)??q);
}

function offer(items,b,choice,x,p,auto){
 const {seam}=choice,solution=plan(choice,b,x);
 seam.fits=!!solution;
 const target={...b,zone:'shelf',angle:0,x:seam.at,y:auto?218:254,z:0,support:null};
 delete target.parked;
 const effect={id:b.id,kind:'carry',slot:seam.slot,at:seam.at,progress:0,
  contact:false,blocked:true,seam,raised:[]};
 const fail=reason=>({valid:false,items,target,effect,reason,contacts:[],guides:[]});
 if(!auto&&!seam.open)return fail(seam.overFlat?'移到书摞边缘再立起':'对准两本书的缝隙');
 if(!solution)return fail('这段架面宽度不足，请先移开横放的书或换个空位');
 const {span,sample,final}=solution;
 const raised=standingSet(span,final,target);
 const complete=realize(items,span,final,raised,target,1);
 const checked=checkSurface(complete);
 if(!checked.valid)return fail(checked.reason);
 effect.blocked=false;
 const raw=p===1?final:sample(p),contacts=[...raw.contacts];
 let preview=p===1?complete:p===0?items:realize(items,span,raw,raised,target,p);
 if(p>0&&p<1&&!checkSurface(preview.filter(a=>a.id!==b.id)).valid){
  // A nearly flat book can grow slightly wider as it rotates. Use its
  // clear endpoint instead of passing through a nearby spine.
  preview=complete.map(a=>a.id===b.id?b:a);
 }
 if(p>0)for(const id of raised){
  if(!contacts.some(c=>c.b===id)){
   const q=span.find(a=>a.id===id);
   contacts.push({a:b.id,b:id,nx:Math.sign(q.x-target.x),ny:0,pressure:.25+.75*p});
  }
 }
 Object.assign(effect,{kind:p>0?'insert':'carry',progress:p,contact:contacts.length>0,raised:[...raised]});
 return {valid:p===1,items:preview,target,effect,contacts,guides:[],reason:p===1?undefined:'再往里推一点'};
}

export function insert(items,b,x,progress,auto=false,parameters={}){
 const reject=reason=>({valid:false,items,reason,contacts:[],guides:[],effect:{blocked:true}});
 if(!b||!items.some(q=>q.id===b.id))return reject('找不到要插入的书');
 if(!canLift(items,b.id))return reject('请先拿走上面的书');
 if(!Number.isFinite(x)||!Number.isFinite(progress))return reject('请移到书架范围内');
 const p=clamp(progress,0,1);
 let first;
 for(const candidate of choices(items,b,x,parameters)){
  const result=offer(items,b,candidate,x,p,auto);
  if(!auto||!result.effect.blocked)return result;
  first??=result;
 }
 return first;
}
