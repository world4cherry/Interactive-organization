import {bookBox} from './physicsShape.js';
import {bounds,canLift} from './surfaces.js';

// The camera stays orthographic and fixed during a drag. x,y are the
// session's grab-relative centre on the starting plane. Reproject only
// the change in height, never replace that centre with the raw pointer.
export function deskAim(items,src,{cursor,x,y,pulled,peak}){
 const fromDesk=src.zone==='desk';
 const world=cursor?.plane??{x,y};
 const floor=bounds.desk.floor;
 const pullingBack=fromDesk&&y<src.y-src.h*.25;
 const point=z=>cursor.stage.point(cursor.cx,cursor.cy,z);
 const start=cursor&&fromDesk?point(src.z+src.w/2):null;
 function centreAt(z){
  if(!cursor)return {x,y};
  if(!start)return point(z+src.w/2);
  const p=point(z+src.w/2);
  return {x:x+(p.x-start.x),y:y+(p.y-start.y)};
 }
 // A held book no longer covers its original support. Check the visible
 // planes from the top down before interpreting the pointer as shelf input.
 if(cursor){
  const rest=items.filter(a=>a.zone==='desk'&&a.id!==src.id);
  const tops=rest.filter(a=>canLift(rest,a.id)).sort((a,b)=>bookBox(b).top-bookBox(a).top);
  for(const a of tops){
   const top=bookBox(a).top;
   if(pullingBack&&world.y<bounds.shelf.bottom&&Math.abs(top-src.z)<.01)continue;
   const pt=fromDesk?centreAt(top):point(top);
   if(Math.abs(pt.x-a.x)<a.depth*.35&&Math.abs(pt.y-a.y)<a.h*.38)
    return fromDesk?pt:a;
  }
 }
 const aim=centreAt(floor);
 if(fromDesk){
  // A high stack can project onto the shelf. A sideways nudge on that
  // stack is not a transfer. Deliberately pulling back clears its edge.
  if(!pullingBack||aim.y>=bounds.desk.top)return aim;
 }else if(world.y>500||(pulled&&y>peak-21))return aim;
 return null;
}
