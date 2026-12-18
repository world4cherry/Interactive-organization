// Distinguish the first real material contact from steady pressure and
// motion along the paper. Estimate the rim speed for a pivoting pencil.
export function contactSound({audio,view,before,id,dx,dy,dt,frame}){
 const f=view.effect,prev=before.effect;
 if(f.kind==='carry')return true;
 if(f.parked){audio.rest();return true}
 const driver=view.items.find(p=>p.id===id);
 const v=Math.max(6,dt);
 const da=(f.angle-prev.angle)*Math.PI/180;
 const rim=driver.w*Math.abs(Math.atan2(Math.sin(da),Math.cos(da)));
 const force=Math.min(1,.12+Math.max(Math.hypot(dx,dy),rim)*.5/v);
 const peer=(f.hits??f.peers).find(q=>!prev.peers.includes(q));
 if(peer)audio.trigger({event:'hit',type:'pencil',other:'pencil',id,otherId:peer,force,frame});
 if(f.obstacle==='block'&&f.blocked&&prev.obstacle!=='block'){
  audio.trigger({event:'hit',type:'pencil',other:'case',id,otherId:'block',force,frame});
 }else if(!peer&&!f.blocked){
  audio.motion({before:before.items,after:view.items,contacts:[],id,dx,dy,dt,support:'wood',frame});
 }
 return true;
}
