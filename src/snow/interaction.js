import {NAMES} from './spec.js';

// Start with a visible hit. Lock both the drag plane and the intent until release.
export function bindToys({canvas,stage,session,scene,select,selection,refresh,sound,hint,depart,undo}){
 let grip=null;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function stop(){
   if(!grip)return;
   clearTimeout(grip.timer);
   const {pid}=grip;grip=null;
   if(canvas.hasPointerCapture(pid))canvas.releasePointerCapture(pid);
   canvas.style.cursor='';sound.rest();
 }
 function cancel(){if(grip){stop();session.cancel();refresh()}}
 function beginTurn(g,p){
   const a=g.item,q=g.start;
   const u=q.x-a.x,v=q.y-a.y,dx=p.x-q.x,dy=p.y-q.y;
   // Restrict a direct turn to the outer flanks. A tall silhouette should
   // not make a straight drag turn into a spin when seen from above.
   return Math.hypot(u,v)>.40*Math.min(a.w,a.h)&&
      Math.abs(u*dy-v*dx)>2.2*Math.abs(u*dx+v*dy);
 }
 function hold(g){
   if(grip!==g||g.started)return;
   if(session.lift()){g.carry=true;sound.effect('pick');refresh()}
 }
 function move(e){
   const g=grip;
   if(e.pointerId!==g?.pid)return;
   const x=e.clientX,y=e.clientY,dist=Math.hypot(x-g.sx,y-g.sy);
   if(!g.started&&dist<g.slop)return;
   clearTimeout(g.timer);
   if(g.blank){
     stage.orbitBy(x-g.ex,y-g.ey);g.ex=x;g.ey=y;g.started=true;return;
   }
   const p=stage.point(x,y,g.z);
   if(!g.started&&!g.carry&&beginTurn(g,p)){
     session.cancel();session.begin(g.item.id,g.start.x,g.start.y,{mode:'turn'});
   }
   g.started=true;
   if(g.last&&distance(g.last,p)<.0001)return;
   const before=session.hand?.view.effect;
   g.last=p;
   const view=session.move(p.x,p.y);
   if(!view)return;
   const {blocked,peers}=view.effect;
   if(!g.carry&&((blocked&&!before.blocked)||(peers?.length&&!before.peers?.length)))sound.effect('hit');
   refresh();
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button||grip)return;
   e.preventDefault();
   const x=e.clientX,y=e.clientY,touch=e.pointerType!=='mouse';
   const g={pid:e.pointerId,sx:x,sy:y,ex:x,ey:y,slop:touch?5:3,started:false};
   canvas.setPointerCapture(g.pid);grip=g;
   const hit=session.phase==='edit'&&stage.pick(x,y,touch);
   if(!hit){g.blank=true;return}
   const item=session.items.find(p=>p.id===hit.id);
   const start=stage.point(x,y,hit.z);
   if(!session.begin(item.id,start.x,start.y)){stop();return}
   Object.assign(g,{item,start,z:hit.z});
   g.timer=setTimeout(()=>hold(g),235);
   select(item.id);canvas.style.cursor='grabbing';
 });
 canvas.addEventListener('pointermove',e=>{
   if(grip){move(e);return}
   if(e.pointerType==='mouse'&&session.phase==='edit')
     canvas.style.cursor=stage.pick(e.clientX,e.clientY,false)?'grab':'default';
 });
 canvas.addEventListener('pointerup',e=>{
   const g=grip;if(g?.pid!==e.pointerId)return;
   if(e.clientX<0||e.clientX>canvas.clientWidth||e.clientY<0||e.clientY>canvas.clientHeight){cancel();return}
   move(e);stop();
   if(g.blank){
     if(!g.started&&session.phase==='edit'){
       if(stage.isRail(g.sx,g.sy))depart();else select(null);
     }
     return;
   }
   const valid=session.hand.view.valid;
   const changed=session.end(g.started);
   if(changed){stage.drop(g.item.id);sound.effect('drop')}
   else if(!g.started)sound.voice(g.item.kind??g.item.id);
   refresh();
   if(!valid)hint('这里放不下，试试旁边的空地');
   else if(!g.started)hint(NAMES[g.item.kind??g.item.id]+' · 拖动平推，按住拿起',1700);
 });
 for(const key of ['pointercancel','lostpointercapture'])canvas.addEventListener(key,e=>{if(e.pointerId===grip?.pid)cancel()});
 window.addEventListener('blur',cancel);
 function rotate(step){
   if(grip||session.phase!=='edit')return;
   const id=selection();
   if(!id){hint('先选中一件摆件');return}
   const next=scene.rotate(session.items,id,step);
   if(!next||!session.apply(next)){hint('旁边被挡住了，挪开一点再转');return}
   sound.effect('drop');refresh();
 }
 window.addEventListener('keydown',e=>{
   if(document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey)return;
   if(e.key==='Escape'){cancel();select(null);return}
   if(grip||session.phase!=='edit')return;
   const id=selection(),key=e.key.toLowerCase();
   if(/^[1-9]$/.test(key)){
     const p=session.items[Number(key)-1];
     if(p)select(p.id);
     return;
   }
   if(key==='['||key===']'){
     const i=session.items.findIndex(p=>p.id===id),n=session.items.length;
     return select(session.items[((i<0&&key==='['?0:i)+(key==='['?-1:1)+n)%n].id);
   }
   if(key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();depart();return}
   if(key==='z')return undo();
   if('qe'.includes(key))return rotate(key==='q'?-15:15);
   const dir={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[key];
   if(!dir)return;
   e.preventDefault();
   const p=session.items.find(q=>q.id===id);
   if(!p){hint('按 [ 或 ] 选择摆件');return}
   const d=e.shiftKey?.35:.13;
   if(session.begin(id,p.x,p.y)){
     session.move(p.x+dir[0]*d,p.y+dir[1]*d);session.end();refresh();
   }
 });
 return {cancel,rotate};
}
