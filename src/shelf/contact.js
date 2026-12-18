// A suspended book never rubs on the shelf. Sound starts on actual
// contact and tracks penetration rather than crossings of a slot boundary.
export function contactFeedback({audio,frame,before,view,id,held,now,drag}){
 const e=view.effect,old=before.effect;
 if(e?.kind!=='carry'&&e?.kind!=='insert')return false;
 if(!e.contact){
  if(old?.contact||old?.kind!==e.kind)audio.rest();
  drag.lastFriction=-Infinity;
  return true;
 }
 const delta=Math.abs((e.progress??0)-(old?.progress??0));
 const sound={frame,id,type:held.type,other:'book'};
 if(!old?.contact){
  audio.trigger({...sound,event:'hit',force:.18});
  drag.lastFriction=now;
 }else if(delta>.001&&now-(drag.lastFriction??-Infinity)>=72){
  audio.trigger({...sound,event:'slide',force:Math.min(.64,.19+delta*.85)});
  drag.lastFriction=now;
 }
 return true;
}
