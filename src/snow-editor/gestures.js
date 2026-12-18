import {makePiece,position} from './placement.js';

// The editor works on a temporary pose until release. Unlike the game,
// authoring allows crossing objects and never imparts a push to neighbours.
export function bindEditing({canvas,stage,palette,getLevel,select,update,add,preview,reset,warn}){
 let grip=null;
 let suppressClick=false;
 const inside=e=>{
   const b=canvas.getBoundingClientRect();
   return e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom;
 };
 function begin(e,target,props){
   target.setPointerCapture(e.pointerId);
   grip={pid:e.pointerId,sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,target,...props};
 }
 function stop(){
   const g=grip;
   if(!g)return;
   grip=null;
   if(g.target.hasPointerCapture(g.pid))g.target.releasePointerCapture(g.pid);
   canvas.style.cursor='';
   return g;
 }
 function cancel(){
   if(!grip)return;
   if(grip.fresh)suppressClick=true;
   stop();reset();
 }
 function move(e){
   const g=grip;
   const x=e.clientX,y=e.clientY;
   if(!g){
     if(e.target===canvas&&e.pointerType==='mouse')canvas.style.cursor=stage.pick(x,y,false)?'grab':'default';
     return;
   }
   if(g.pid!==e.pointerId)return;
   if(!g.moved&&Math.hypot(x-g.sx,y-g.sy)<4)return;
   g.moved=true;
   if(!g.item){
     stage.orbitBy(x-g.x,y-g.y);g.x=x;g.y=y;return;
   }
   if(!inside(e)){g.pose=null;reset();return}
   const p=stage.point(x,y,g.z);
   g.pose=position(p.x-g.dx,p.y-g.dy);
   preview({...g.item,...g.pose},g.fresh);
 }
 function release(e){
   if(e.pointerId!==grip?.pid)return;
   move(e);
   const g=stop();
   if(g.fresh&&g.moved)suppressClick=true;
   if(!g.moved&&!g.item){select(null);return}
   if(!g.pose)return;
   if(g.fresh)add({...g.item,...g.pose});
   else update(g.item.id,g.pose);
 }
 canvas.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button||grip)return;
   canvas.focus({preventScroll:true});
   const hit=stage.pick(e.clientX,e.clientY,e.pointerType!=='mouse');
   const item=hit&&getLevel().items.find(p=>p.id===hit.id);
   if(!item){begin(e,canvas,{});return}
   const start=stage.point(e.clientX,e.clientY,hit.z);
   select(item.id);
   begin(e,canvas,{item,z:hit.z,dx:start.x-item.x,dy:start.y-item.y});
   canvas.style.cursor='grabbing';
 });
 palette.addEventListener('pointerdown',e=>{
   const button=e.target.closest('button:enabled');
   if(!button||!e.isPrimary||e.button||grip)return;
   suppressClick=false;
   try{
     const item=makePiece(getLevel(),button.dataset.kind);
     begin(e,button,{item,z:0,dx:0,dy:0,fresh:true});
   }catch(error){warn(error.message)}
 });
 palette.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(button&&!(e.detail&&suppressClick))add(null,button.dataset.kind);
   suppressClick=false;
 });
 for(const el of [canvas,palette]){
   el.addEventListener('contextmenu',e=>e.preventDefault());
   el.addEventListener('pointermove',move);
   el.addEventListener('pointerup',release);
   for(const name of ['pointercancel','lostpointercapture'])el.addEventListener(name,e=>{
     if(e.pointerId===grip?.pid)cancel();
   });
 }
 window.addEventListener('blur',cancel);
 window.addEventListener('resize',cancel);
 return {cancel,get active(){return !!grip}};
}
