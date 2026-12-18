import {beginReading,flat,replace} from '../reading/handling.js';
import {checkSurface,canLift} from '../reading/surfaces.js';
import {createGrip} from './grip.js';
import {createPivot} from './pivot.js';
import {align,carryStrategy} from './carry.js';

const rotated=new Set(['pivot','foot','raise']);
function settledPush(view,b,params){
 if(!view.valid||view.effect?.kind==='press')return view;
 const q=view.items.find(a=>a.id===b.id);
 if(q.x===b.x&&q.y===b.y)return view;
 // The solver includes indirect supports, even when the top cover no
 // longer overlaps the grabbed book. Keep that membership through snap.
 const carried=new Set(view.carried);
 const moving=view.items.filter(a=>a.id!==b.id&&carried.has(a.id));
 const row=view.items.filter(a=>!moving.includes(a));
 // Leave the legacy push path untouched on simple upright rows.
 if(b.zone==='shelf'&&row.every(a=>a.zone!=='shelf'||a.angle===0))return view;
 const target=align(row,b,q,params);
 const dx=target.x-q.x,dy=target.y-q.y;
 if(!dx&&!dy)return view;
 const next=replace(view.items,[target,...moving.map(a=>({...a,x:a.x+dx,y:a.y+dy}))]);
 return checkSurface(next).valid?{...view,items:next}:view;
}

export function arrangeDrag(items,id,point,intent={},params){
 const b=items.find(a=>a.id===id);
 const hit=intent?.hit??{v:.5,u:0};
 const grip=createGrip(b,hit,params);
 const slide=beginReading(items,id,point,intent,carryStrategy(params,hit));
 const press=intent?.kind==='press';
 let locked=press||!canLift(items,id)?'push':null,engine,dt=16;
 let speed=0,lastDx=0,lastAt=0,now=0;
 function pointer(cx,cy,stage,time){
  slide.pointer(cx,cy,stage);dt=time;now=performance.now();
 }
 function lift(){
  if(engine)return null;
  const v=slide.lift();
  if(v)locked='carry';
  return v;
 }
 function move(x,y){
  const dx=x-b.x,dy=y-b.y;
  const motion=grip.move(dx,dy,dt);
  if(!locked&&motion.kind)locked=motion.kind;
  if(!locked&&motion.candidate!=='push'&&(dx||dy))
    return {items,valid:true,contacts:[],guides:[],effect:{kind:'pending',id,hit}};
  if(rotated.has(locked)){
   engine??=createPivot(items,id,locked,hit,params);
   if(engine){
    speed=.35*speed+.65*(dx-lastDx)/Math.max(8,dt);
    lastDx=dx;lastAt=now;
    const v=engine.move(dx,dy,dt);
    return {...v,effect:{...v.effect,hit}};
   }
   locked='push';
  }
  const view=slide.move(x,y);
  if(view.effect?.kind==='carry')locked='carry';
  return view;
 }
 function release(view){
  if(!engine){
   if(view.effect?.kind==='pending')return {valid:true,items};
   const offer=slide.release(view);
   return locked==='carry'?offer:settledPush(offer,b,params);
  }
  const e=view.effect;
  if(!view.valid)return view;
  // Finish a deliberate return to vertical without adding a counter-impulse.
  // Do not snap a newly tipped book away from its supporting corner.
  if(Math.abs(e.angle)<=params.standSnap&&Math.abs(e.angle)<Math.abs(b.angle)){
   const u=engine.move(locked==='raise'?0:Math.sign(b.angle)*(locked==='foot'?1:-1)*1200,-1200,16);
   if(Math.abs(u.effect.angle)<.01)view=u;
  }
  const pose=view.items.find(a=>a.id===id);
  const fresh=lastAt&&performance.now()-lastAt<98;
  const flick=fresh&&Math.abs(speed)>params.flickSpeed&&Math.sign(speed)===Math.sign(pose.angle);
  const tip=locked==='pivot'&&!flat(pose)&&Math.abs(pose.angle)>=Math.abs(b.angle)&&params.allowFall&&
   (flick||e.pressure>.15)&&params.inertia>0;
  const impulse=Math.min(1,(flick?Math.min(1,Math.abs(speed)*.27):0)+.48*e.pressure);
  return {...view,drive:tip?{type:'tip',id,side:Math.sign(pose.angle)||e.side,power:impulse*params.inertia}:{type:'release'}};
 }
 // A bookend has no grip regions. Keep its original screen-space threshold.
 return {pointer,lift,move,release,beyondSlop:press?undefined:grip.beyondSlop,
  grip:()=>({hit,kind:locked??'pending'})};
}
