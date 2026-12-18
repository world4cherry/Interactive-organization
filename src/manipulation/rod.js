// A flat rod uses local u from the left end to the right end, and
// v across its width. Positive angles turn towards positive table y.
const rad=Math.PI/180;
const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const degrees=a=>a>=-180&&a<180?a:((a+180)%360+360)%360-180;
function axis(a){
 const theta=(a.angle??0)*rad;
 return {x:Math.cos(theta),y:Math.sin(theta)};
}

export function anchor(a,u,v=0){
 const dir=axis(a),along=(u-.5)*a.w,across=v*a.h/2;
 return {x:a.x+dir.x*along-dir.y*across,y:a.y+dir.y*along+dir.x*across};
}

export function rodGrip(a,point,hit,{end,slop,ratio,turnStart}){
 const dir=axis(a);
 const dx=(point?.x??a.x)-a.x,dy=(point?.y??a.y)-a.y;
 const u=clip(Number.isFinite(hit?.u)?hit.u:.5+(dx*dir.x+dy*dir.y)/a.w,0,1);
 const v=clip(Number.isFinite(hit?.v)?hit.v:(dy*dir.x-dx*dir.y)*2/a.h,-1,1);
 const side=u<=end?-1:u>=1-end?1:0;
 const pivot=side?anchor(a,side<0?1:0):null;
 const beyondSlop=(x,y)=>Math.hypot(x,y)+1e-7>=slop;
 // Classify accumulated travel in the pickup basis, never in the moving
 // basis. The caller locks this choice for the rest of the gesture.
 function decide(x,y){
  if(!beyondSlop(x,y))return 'pending';
  if(!side)return 'push';
  const along=Math.abs(x*dir.x+y*dir.y),tangent=Math.abs(y*dir.x-x*dir.y);
  if(tangent>=along*ratio&&tangent+1e-7>=turnStart)return 'turn';
  if(along>tangent*ratio||Math.hypot(x,y)>=Math.max(slop,turnStart)*1.25)return 'push';
  return 'pending';
 }
 return {hit:{u,v},side,pivot,beyondSlop,decide};
}

// Measure the angular change of two successive pointer rays. A chord
// crossing the pivot has no reliable direction. Rebase there rather than
// performing a sudden half revolution.
export function angleStep(pivot,from,to,deadZone){
 const x=from.x-pivot.x,y=from.y-pivot.y;
 const dx=to.x-from.x,dy=to.y-from.y;
 const t=clip(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
 if(Math.hypot(x+t*dx,y+t*dy)<deadZone)return 0;
 return Math.atan2(x*dy-y*dx,x*(x+dx)+y*(y+dy));
}

// Each path is parameterised by an upper bound on travel of any point of
// the object. This permits the same collision sweep for a line or an arc.
export function slidePath(a,from,to){
 const x=to.x-from.x,y=to.y-from.y,length=Math.hypot(x,y);
 const nx=x/(length||1),ny=y/(length||1);
 return {length,at:d=>({...a,x:a.x+nx*d,y:a.y+ny*d})};
}

export function turnPath(a,pivot,delta){
 const radius=Math.hypot(a.w,a.h/2);
 const x=a.x-pivot.x,y=a.y-pivot.y;
 return {length:radius*Math.abs(delta),at(d){
  if(!d)return a;
  const theta=Math.sign(delta)*d/radius,c=Math.cos(theta),s=Math.sin(theta);
  return {...a,x:pivot.x+c*x-s*y,y:pivot.y+s*x+c*y,angle:degrees((a.angle??0)+theta/rad)};
 }};
}
