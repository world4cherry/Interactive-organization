// Decide intent in screen pixels. Once a drag starts, a pause cannot turn a push into a lift.
export function bindGesture({canvas,stage,read,sample,start,move,finish,notify,transfer}){
 let held=null,timer=0,assist=0;
 const ring=document.getElementById('holding');
 function clear(){
  clearTimeout(timer);clearTimeout(assist);assist=0;ring.hidden=true;
 }
 function release(ok){
  if(!held)return;
  const h=held;held=null;clear();
  if(canvas.hasPointerCapture(h.id))canvas.releasePointerCapture(h.id);
  canvas.style.cursor='grab';
  if(h.mode)finish(ok);
 }
 function choose(mode){
  const h=held;if(!h||h.mode)return;
  h.mode=mode;clear();
  start(h.obj,h.origin,mode,true);
 }
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
  if(e.button!==0||held||!e.isPrimary)return;
  const r=read();if(r.playing)return;
  const obj=stage.hit(r.items,e.clientX,e.clientY,r.pad);
  if(sample(obj)||!obj)return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);
  const z=stage.readDepth(obj),x=e.clientX,y=e.clientY;
  held={obj,x,y,z,id:e.pointerId,origin:stage.point(x,y,z),start:performance.now(),hold:r.hold,scheme:r.scheme};
  canvas.style.cursor='grabbing';
  if(r.swap)choose('swap');
  else if(r.scheme==='auto'){
   ring.style.left=x+'px';ring.style.top=y+'px';ring.style.setProperty('--hold','0%');ring.hidden=false;
   timer=setTimeout(()=>choose('lift'),r.hold);
  }else choose(r.scheme==='push'?'push':'lift');
 };
 function live(e,last=false){
  const h=held;if(!h||e.pointerId!==h.id)return;
  const x=e.clientX,y=e.clientY,dist=Math.hypot(x-h.x,y-h.y);
  if(!h.mode){
   if(dist<4&&!last)return;
   if(dist<1.5&&last)return;
   choose('push');
  }
  const p=stage.point(x,y,h.z),now=performance.now();
  if(!dist&&!h.moved&&last)return;
  h.moved=true;const view=move(p,now,true);
  if(h.scheme==='assist'&&h.mode==='lift'&&!last){
   if(view.valid){clearTimeout(assist);assist=0;h.stalled=null}
   else if(!h.stalled||Math.hypot(x-h.stalled.x,y-h.stalled.y)>7){
    clearTimeout(assist);h.stalled={x,y};
    notify('此处放不稳 · 停留片刻切换推移',800,true);
    assist=setTimeout(()=>{
     if(held!==h)return;
     if(transfer(performance.now())){h.mode='push';notify('已转为推移 · 继续拖动',1300,true)}
    },480);
   }
  }
 }
 canvas.onpointermove=e=>live(e);
 canvas.onpointerup=e=>{
  if(e.pointerId!==held?.id)return;
  const q=stage.point(e.clientX,e.clientY,held.z),b=canvas.getBoundingClientRect();
  const ok=e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom&&q.x>=-60&&q.x<=960&&q.y>=-100&&q.y<=610;
  if(ok)live(e,true);
  release(ok);
 };
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===held?.id)release(false)};
 return {
  abort:()=>release(false),
  busy:()=>!!held,
  tick:t=>{if(held&&!held.mode)ring.style.setProperty('--hold',Math.min(100,Math.max(0,(t-held.start)*100/held.hold))+'%')}
 };
}
