// Direct manipulation stays deterministic. Gravity only enters once a
// stroke changes a real support relationship or the player requests a tip.
import {shelf} from '../shelf/definition.js';
import {weightedPush} from '../shelf/resistance.js';
import {carryBook} from '../shelf/insertion.js';
import {pushEnd} from '../shelf/arrange.js';
import {bookBox} from './physicsShape.js';
import {deskAim} from './deskAim.js';
import {bounds,centerBounds,placement,checkSurface,canLift,pushSurface} from './surfaces.js';

export const rack=items=>items.filter(b=>b.zone==='shelf');
export const flat=b=>Math.abs(Math.abs(b.angle)-90)<.1;
export const upright=b=>Math.abs(b.angle)<.1;
const clamp=(x,l,r)=>Math.max(l,Math.min(r,x));
const find=(items,id)=>items.find(b=>b.id===id);
export const replace=(items,updated)=>{const map=new Map(updated.map(p=>[p.id,p]));return items.map(b=>map.get(b.id)??b)};
const fail=(items,reason)=>({items,reason,valid:false,guides:[],contacts:[]});
export const edge=(p,zone,angle,x,y)=>{
 const b=centerBounds(p,zone,angle);
 return {zone,angle,x:clamp(x,b.left,b.right),y:clamp(y,b.top,b.bottom)};
};
const baseX=b=>b.x-Math.sign(b.angle)*(bookBox(b).halfX-b.w/2);
export function stand(items,id,place=insert){
 const b=find(items,id);
 if(!canLift(items,id))return fail(items,'先拿走上面的书');
 const intended=b.zone==='shelf'?baseX(b):b.x;
 const options=[intended,b.x];
 for(const p of rack(items).filter(p=>p.id!==id)){
  const shape=bookBox(p);
  options.push(shape.left-b.w/2-.1,shape.right+b.w/2+.1);
 }
 options.push(28+b.w/2,872-b.w/2);
 for(const x of options.sort((a,c)=>Math.abs(a-intended)-Math.abs(c-intended))){
  const placed=placement(items,id,edge(b,'shelf',0,x,b.zone==='desk'?218:b.y));
  if(placed.valid)return placed;
 }
 return place(items,b,intended,1,true);
}

// Preserve the existing seam solver for upright rows. It never repacks
// gaps merely because a held book passes in front of another one.
function insert(items,b,x,progress,auto=false){
 const row=rack(items).filter(q=>q.id!==b.id);
 const open=row.every(a=>upright(a)&&a.z<.1);
 if(!open||!row.length){
  if(progress<.999)return fail(items,'对准空位，再往里推');
  const result=placement(items,b.id,edge(b,'shelf',0,x,auto?218:254));
  if(!result.valid)result.reason='这里放不下，换个空位或先扶正邻书';
  return result;
 }
 if(auto){
  const r=row.slice().sort((a,c)=>a.x-c.x);
  const gaps=r.map((p,i)=>[(i?r[i-1].x+r[i-1].w/2:28),p.x-p.w/2]);
  gaps.push([r.at(-1).x+r.at(-1).w/2,872]);
  x=gaps.map(([l,h])=>(l+h)/2).sort((a,c)=>Math.abs(a-x)-Math.abs(c-x))[0];
 }
 const driver={...b,angle:0,zone:'shelf',z:0,support:null,parked:true};
 const engine=carryBook([...row,driver],driver,{bounds:bounds.shelf,front:308},600);
 const raw=engine.move(x,410-70*progress);
 const other=raw.items.filter(q=>q.id!==b.id);
 const target={...b,zone:'shelf',angle:0,x:raw.effect.at,y:auto?218:254,z:0,support:null};
 const valid=raw.effect.progress>=1;
 return {valid,target,items:replace(items,valid?[...other,target]:other),
  effect:raw.effect,contacts:raw.contacts,reason:raw.effect.blocked?'对准书缝再往里推':'再往里推一点'};
}

export function restFlat(items,id,zone){
 const b=find(items,id);
 if(!canLift(items,id))return fail(items,'先拿走上面的书');
 const others=items.filter(a=>a.zone===zone&&a.id!==id);
 const options=[];
 const add=(x,y)=>options.push(edge(b,zone,90,x,y));
 if(zone==='desk'){
  for(const [x,y] of [[242,650],[658,650],[242,865],[658,865]])add(x,y);
 }else{
  add(b.x,218);
  const limits=others.map(bookBox);
  for(const p of limits){add(p.left-b.depth/2,218);add(p.right+b.depth/2,218)}
  add(28,218);add(872,218);
 }
 for(const q of others.filter(flat))add(q.x,q.y);
 const legal=options.map(p=>placement(items,id,p)).filter(v=>v.valid);
 legal.sort((a,c)=>a.target.z-c.target.z||Math.abs(a.target.x-b.x)-Math.abs(c.target.x-b.x));
 return legal[0]??fail(items,zone==='desk'?'桌面空间不足，挪开一点再试':'架上没有足够的平放空间');
}
export function pushEngine(items,b,intent){
 const row=rack(items);
 const simple=b.zone==='shelf'&&row.every(a=>upright(a)&&a.z<.1);
 if(simple){
  const original=shelf.drag(row,b.id,null,intent?.kind==='press'?intent:{kind:'push'});
  const engine=intent?.kind==='press'?original:weightedPush(row,b,original);
  return {move(x,y){
   const v=engine.move(x,y);
   return {...v,items:replace(items,v.items)};
  }};
 }
 const solver=pushSurface(items,b.id);
 if(intent?.kind==='press')return pushEnd({...b,w:bookBox(b).halfX*2},intent.side,solver);
 return solver;
}

export function beginReading(items,id,point,intent={},strategy={}){
 const b=find(items,id),press=intent?.kind==='press';
 const slide=pushEngine(items,b,intent);
 let held=false,base=items,peak=b.y,cursor=null,where=null,x=b.x,y=b.y,pulled=false;
 function pointer(cx,cy,stage){
  const plane=stage.point(cx,cy,0);
  cursor={plane,stage,cx,cy};
 }
 function carry(){
  const src=find(base,id);
  const fromDesk=src.zone==='desk';
  const world=cursor?.plane??{x,y};
  let offer,shown;
  const aim=deskAim(base,src,{cursor,x,y,pulled,peak});
  if(aim){
   const pose=strategy.desk?.(base,b,aim)??edge(b,'desk',90,aim.x,aim.y);
   offer=placement(base,id,pose);
   shown={...pose,z:Math.max(-10,(offer.target?.z??-72)+48)};
  }else if(strategy.shelf){
   ({offer,shown}=strategy.shelf({base,src,x,y,world,peak,cursor,fromDesk}));
  }else{
   const cx=fromDesk?world.x:x;
   const p=clamp(fromDesk?(438-world.y)/125:(peak-y-18)/70,0,1);
   offer=insert(base,src,cx,p);
   const dest=offer.target??{x:cx,y:254,z:0};
   const reached=offer.valid?1:p*.45;
   shown={x:cx+(dest.x-cx)*reached,y:460+(dest.y-460)*reached,
    z:offer.valid?12:Math.max(30,Math.min(180,(460-world.y)*.65)),angle:0,zone:'shelf'};
  }
  where=offer;
  const effect={...offer.effect,...shown,kind:'carry',id,target:offer.target,valid:offer.valid,
   contact:!!offer.effect?.contact,source:src.zone};
  return {...offer,effect,contacts:offer.contacts??[],guides:[]};
 }
 function lift(){
  if(press||!canLift(base,id))return null;
  held=true;peak=y;
  return carry();
 }
 return {pointer,lift,move(nx,ny){
  x=nx;y=ny;peak=Math.max(y,peak);
  if(held)return carry();
  if(b.zone==='shelf'&&!press&&y>=400&&y-b.y>=60&&canLift(base,id)){
   pulled=true;return lift();
  }
  const v=slide.move(x,y);
  if(v.valid)base=v.items;
  return v;
 },release(view){
  // An incomplete insertion can rest on the mat, while an invalid
  // desk landing must leave the original work untouched.
  if(!strategy.shelf&&held&&where&&!where.valid&&view.effect.zone==='shelf'&&b.zone==='shelf'&&!view.effect.blocked){
   const parked=restFlat(base,id,'desk');
    if(parked.valid)return parked;
  }
  if(!view.valid)return view;
  const check=checkSurface(view.items);
  return check.valid?view:fail(items,check.reason);
 }};
}
