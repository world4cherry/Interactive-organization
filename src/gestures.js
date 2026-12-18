// Pointer capture and screen-to-scene conversion are independent of a level's solver.
export function bindPush(canvas,{stage,session,surface,enabled,action,mark,audio,frame,drop,interruptHint,
 holdMs=180,feedback,interaction}){
 let drag=null;
 // Once pushing begins, pauses cannot pick the piece up. A solver may
 // still explicitly support pulling it out.
 function clearHold(){
  if(!drag)return;
  clearTimeout(drag.timer);
  drag.timer=null;
 }
 function pick(h){
  if(h!==drag||h.started||!enabled())return;
  clearHold();
  if(!session.lift())return;
  h.lifted=true;
  h.slop=Math.max(h.slop,4);
  // A large world-space filter may have ignored several screen pixels.
  // That pre-lift drift must not turn a stationary release into a drop.
  if(h.jitter){
   h.cx=h.jitter.x;h.cy=h.jitter.y;
  }
  audio.rest();
  action();
 }
 function coordinates(e){return stage.point(e.clientX,e.clientY,drag?.plane??0)}
 const dirty=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)>.001;
 function move(e){
  if(!drag||e.pointerId!==drag.pid)return;
  const p=coordinates(e),hand=session.hand;
  if(drag.lifted&&drag.jitter){
   p.x-=drag.jitter.dx;p.y-=drag.jitter.dy;
  }
  const dx=p.x-hand.point.x,dy=p.y-hand.point.y;
  if(!drag.started){
   // Until the first accepted sample, hand.point remains the original
   // pickup point. Jitter must neither cancel the hold nor reach the solver.
   // After lifting, allow a short deliberate stroke even at high zoom.
   const start=hand.engine.beyondSlop;
   if(start&&!drag.lifted){
    if(!start(dx,dy)){drag.jitter={dx,dy,x:e.clientX,y:e.clientY};return}
   }else if(Math.hypot(e.clientX-drag.cx,e.clientY-drag.cy)<drag.slop)return;
   clearHold();drag.started=true;
  }
  if(Math.hypot(dx,dy)<1e-4)return;
  const before=hand.view,now=performance.now(),dt=Math.max(6,now-drag.at);
  hand.engine.pointer?.(e.clientX,e.clientY,stage,dt);
  drag.at=now;
  const view=session.move(p.x,p.y);
  if(!view)return;
  const {id}=hand,held=view.items.find(a=>a.id===id);
  if(!drag.moved&&(dirty(hand.source,held)||view.items.some((a,i)=>dirty(a,session.committed[i])))){
   drag.moved=true;mark('change',{...p,id})
  }
  if(!view.effect&&!drag.blocked&&!drag.moved&&Math.hypot(dx,dy)>2&&!dirty(held,before.items.find(a=>a.id===id))){
   drag.blocked=true;mark('blocked',{...p,id});
  }
  if(view.effect?.blocked&&!drag.blocked){
   drag.blocked=true;mark('blocked',{...p,id});
  }
  if(feedback?.({audio,frame:frame(),before,view,id,held,now,dt,dx,dy,drag}))return;
  audio.motion({before:before.items,after:view.items,contacts:view.contacts,previous:before.contacts,
     id,dx,dy,dt,support:surface,frame:frame()});
  if(view.guides.some(g=>g.kind==='line')&&!before.guides.some(g=>g.kind==='line')){
   audio.trigger({event:'snap',id,type:held.type,other:surface,force:.27,frame:frame()});
  }
 }
 function finish(accept,point){
  if(!drag)return;
  const {id,pid,started,pressed,lifted}=drag;
  clearHold();
  drag=null;
  if(canvas.hasPointerCapture(pid))canvas.releasePointerCapture(pid);
  canvas.style.cursor='default';audio.rest();
  if(!accept){
   session.cancel();
   point?mark('outside',{id,...point}):mark('cancel',{id});
  }else if(!started){
   session.cancel();mark('end',{changed:false});
   if(!pressed&&!lifted)interaction?.tap?.(id);
  }else{
   const effect=session.hand.view.effect;
   const changed=interaction?.finish?interaction.finish(session.hand):session.end(true);
   // An invalid airborne preview is informational. Only a failed release
   // at that point is a rejected drop. Cancellation never passes here.
   if(!changed&&effect?.dropBlocked)mark('rejected',{...point,id});
   mark('end',{changed});
   if(changed)drop(id,effect);
  }
  action();
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{
  if(!enabled()||drag||!e.isPrimary||e.button!==0)return;
  e.preventDefault();interruptHint();
  const target=stage.hit(session.items,e.clientX,e.clientY,e.pointerType==='touch'?10:5);
  if(!target){interaction?.select?.(null);mark('miss',coordinates(e));return}
  const plane=target.z+target.depth/2;
  const point=stage.point(e.clientX,e.clientY,plane);
  const intent=stage.intent?.(target,e)??target.gesture;
  interaction?.select?.(null);
  if(!session.begin(target.id,point.x,point.y,intent))return;
  // On compact screens, the last nudge may cover just 8 px. Scale the
  // recognition threshold to the visible target, not the whole viewport.
  const a=stage.xy(target.x-target.w/2,target.y,plane);
  const b=stage.xy(target.x+target.w/2,target.y,plane);
  const slop=Math.max(1.75,Math.min(4,Math.hypot(a[0]-b[0],a[1]-b[1])*.05));
  drag={id:target.id,pid:e.pointerId,plane,at:performance.now(),moved:false,
   cx:e.clientX,cy:e.clientY,started:false,slop,pressed:intent?.kind==='press'};
  const delay=typeof holdMs==='function'?holdMs():holdMs;
  if(session.hand.engine.lift&&delay>0&&!target.parked&&intent?.kind!=='press'){
   drag.timer=setTimeout(pick,delay,drag);
  }
  canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
  mark('start',{id:target.id,...point});
  audio.trigger({event:'pick',id:target.id,type:target.type,other:surface,force:.22,frame:frame()});
  action();
 });
 canvas.addEventListener('pointermove',e=>{
  if(drag){move(e);return}
  if(e.pointerType==='mouse')canvas.style.cursor=enabled()&&stage.hit(session.items,e.clientX,e.clientY,4)?'grab':'default';
 });
 canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==drag?.pid)return;
  const rect=canvas.getBoundingClientRect();
  const inside=e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
  // On an open surface a captured stroke can already have dislodged
  // an object. Other scenes retain the usual outside-release rollback.
  const outside=session.hand.engine.commitOutside;
  if(inside||outside)move(e);
  finish(inside||outside?.(session.hand.view),coordinates(e));
 });
 for(const evt of ['pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>{
  if(e.pointerId===drag?.pid)finish(false)
 });
 return {cancel:()=>finish(false)}
}
