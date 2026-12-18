import {edge,flat} from '../reading/handling.js';
import {placement} from '../reading/surfaces.js';
import {insert,findSeam} from './seams.js';

const clip=n=>Math.max(0,Math.min(1,n));
const nearest=(value,points,tolerance)=>points.reduce((v,q)=>
 Math.abs(q-value)<=tolerance&&Math.abs(q-value)<Math.abs(v-value)?q:v,Infinity);
export function align(base,b,desired,params){
 const others=base.filter(a=>a.id!==b.id&&a.zone===desired.zone);
 const pose={...desired};
 const keys=desired.zone==='desk'?['x','y']:['y'];
 for(const key of keys){
  const points=others.map(a=>a[key]);
  if(desired.zone==='shelf')points.push(218);
  const value=nearest(pose[key],points,params.alignSnap);
  if(Number.isFinite(value))pose[key]=value;
 }
 return pose;
}

// A flat volume may keep its pose in an open bay, or turn upright when
// aimed between spines. Respect the actual top of a horizontal stack.
function horizontal(base,src,x,p,params){
 let pose=edge(src,'shelf',src.angle<0?-90:90,x,218);
 const covers=base.filter(b=>b.id!==src.id&&b.zone==='shelf'&&flat(b));
 const under=covers.filter(a=>Math.abs(x-a.x)<a.depth*.36).sort((a,b)=>b.z-a.z)[0];
 if(under)pose={...pose,x:under.x,y:under.y};
 let result=placement(base,src.id,align(base,src,pose,params));
 // A slightly wider cover can overhang the free side even when its other
 // edge would hit an upright book. Keep the lower pile in place.
 if(!result.valid&&under){
  // Search only as far as the wider cover overhangs its support.
  // The player's neatness criterion must never reject a safe landing.
  const overhang=Math.max(0,(src.depth-under.depth)/2);
  for(let step=1;step<=Math.ceil(overhang)&&!result.valid;step++){
   const d=Math.min(step,overhang);
   for(const side of [-1,1]){
    result=placement(base,src.id,{...pose,x:under.x+side*d},{snap:false});
    if(result.valid)break;
   }
  }
 }
 if(!result.valid)return null;
 const target=result.target;
 return {offer:{...result,valid:p===1,items:p===1?result.items:base,
    effect:{progress:p,flat:true,pending:p<1},reason:p<1?'再往架里送一点':undefined},
   shown:{...pose,x:target.x,y:460+(target.y-460)*p,z:target.z+14+(1-p)*60}};
}

export function carryStrategy(params,hit){
 let airborneTurn=0;
 return {
  desk(base,b,aim){
   const pose=edge(b,'desk',90,aim.x,aim.y);
   const snapped=align(base,b,pose,params);
   return placement(base,b.id,snapped).valid?snapped:pose;
  },
  shelf({base,src,x,y,world,peak,fromDesk,cursor}){
   const cx=fromDesk?world.x:x;
   const dx=x-src.x;
   // A horizontal sweep from the held tip picks up the book by one end.
   // Translate a centre grip normally, however far it travels.
   if(!fromDesk&&!flat(src)&&hit.v>=params.top){
    if(!airborneTurn&&Math.abs(dx)>params.turnTravel&&y>src.y+22)airborneTurn=Math.sign(dx);
    if(Math.abs(dx)<params.turnTravel*.35)airborneTurn=0;
   }
   const p=clip(fromDesk?(450-world.y)/115:(peak-y-12)/params.insertTravel);
   const seam=findSeam(base,src,cx,params);
   const end=hit.v<params.end||hit.v>1-params.end;
   const longEndLift=fromDesk&&end&&world.y<145&&!seam.overFlat;
   const narrow=seam.open&&!seam.overFlat&&(seam.hi-seam.lo<src.depth-1);
   if((airborneTurn||flat(src)&&!longEndLift)&&(!narrow||airborneTurn)){
    const landing=horizontal(base,src,cx,p,params);
    if(landing)return landing;
   }
   const offer=insert(base,src,cx,p,false,params);
   if(offer.target){
    // Continued inward pressure seats the spine flush. A shorter stroke
    // deliberately leaves a little to finish pushing after insertion.
    const depth=fromDesk?clip((world.y-255)/80):clip((params.insertTravel+49-(peak-y))/37);
    const target=align(base,src,{...offer.target,y:218+36*depth},params);
    if(offer.valid)offer.items=offer.items.map(a=>a.id===src.id?target:a);
    offer.target=target;
   }
   const dest=offer.target??{x:cx,y:254};
   const reached=offer.valid?1:offer.effect.blocked?0:p*.68;
   const angle=airborneTurn&&!offer.valid?airborneTurn*90:0;
   offer.effect.pending=!offer.valid&&!offer.effect.blocked;
   const shown={zone:'shelf',x:cx+(dest.x-cx)*reached,y:460+(dest.y-460)*reached,
    z:offer.valid?12:Math.max(30,Math.min(175,(460-world.y)*.6)),angle};
   if(!cursor&&!fromDesk)Object.assign(shown,{x:src.x,y:src.y+42,z:src.z+54,angle:src.angle});
   return {offer,shown};
  }
 };
}
