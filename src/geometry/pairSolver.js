import {boxDistance,compound,contactEpsilon as eps,separation,translation,clearChords} from './pairs.js';

const rad=Math.PI/180;
function angle(a,b){
  const d=((b.angle??0)-(a.angle??0))*rad;
  return Math.atan2(Math.sin(d),Math.cos(d));
}

// footprint(pose) supplies positive-area convex polygons in world space,
// in a stable piece/vertex order during rotation. A pose represents a rigid
// shape. Create a new pose if fields other than x,y,angle,w,h change it.
export function createPairSolver(footprint){
  let visits=0;
  const cache=new WeakMap();
  function shape(p){
    const prior=cache.get(p);
    if(prior&&prior.x===p.x&&prior.y===p.y&&prior.angle===p.angle&&prior.w===p.w&&prior.h===p.h)
      return prior.body;
    const body=compound(footprint(p));
    cache.set(p,{x:p.x,y:p.y,w:p.w,h:p.h,angle:p.angle,body});
    return body;
  }

  function pairGap(a,b){
    return separation(shape(a),shape(b));
  }

  // travel bounds the travel of every point per unit t. A simultaneous
  // translation of the other shape is handled in relative coordinates by
  // adding its speed to that bound and subtracting its motion inside at(t).
  function pairSweep(at,travel,b){
    if(!Number.isFinite(travel)||travel<0)throw Error('扫掠行程无效');
    const p=at(0),a=shape(p),fixed=shape(b);
    const boxGap=boxDistance(a,fixed);
    if(boxGap>travel+eps)return null;
    const initial=boxGap<=eps?separation(a,fixed):{gap:boxGap};
    if(initial.gap < -eps)return {t:0,normal:initial.normal};
    const q=at(1),dx=q.x-p.x,dy=q.y-p.y;
    if(p.angle===q.angle&&travel<=Math.hypot(dx,dy)+eps){
      const mid=at(.5);
      if(mid.angle===p.angle&&Math.abs(mid.x-p.x-dx/2)<eps&&Math.abs(mid.y-p.y-dy/2)<eps)
        return translation(a,fixed,dx,dy);
    }
    function sample(t,pose,body=compound(footprint(pose))){
      const distance=boxDistance(body,fixed);
      const info=distance>eps?{gap:distance}:separation(body,fixed);
      return {t,pose,body,...info};
    }
    const start={pose:p,t:0,body:a,...initial};
    // At an existing contact, a very short inward probe avoids bisecting
    // the entire arc on every frame. Retreats and slides still use the full
    // sweep: a second part of the shape may strike later in the gesture.
    if(initial.gap<=0&&travel>eps){
      const t=Math.min(1,16*eps/travel),next=sample(t,at(t));
      if(next.gap < -eps)return {t:0,normal:next.normal};
    }
    function visit(l,r){
      visits++;
      const span=travel*(r.t-l.t);
      if(r.gap>=-eps&&l.gap+r.gap>span)return null;
      if(span<=eps*.5||r.t-l.t<1e-14)
        return r.gap < -eps?{t:l.t,normal:r.normal}:null;
      const t=(l.t+r.t)/2,mid=sample(t,at(t));
      if(mid.gap>=-eps&&r.gap>=-eps&&span<64){
        const theta=angle(l.pose,r.pose);
        // A constant-rate arc deviates from the chord by at most s*theta/8.
        // A concurrent linear translation contributes no chord deviation.
        const uniform=Math.abs(angle(l.pose,mid.pose)-theta*.5)<1e-10;
        if(uniform&&(theta||Math.hypot(mid.pose.x-(l.pose.x+r.pose.x)*.5,
            mid.pose.y-(l.pose.y+r.pose.y)*.5)<1e-10)&&
            clearChords(l.body,r.body,fixed,span*Math.abs(theta)/8,Math.abs(theta)))return null;
      }
      return visit(l,mid)??visit(mid,r);
    }
    const hit=visit(start,sample(1,q));
    if(hit){
      // Locate the uncompressed contact, rather than accumulating the
      // acceptance epsilon on each frame of a sustained push.
      let high=hit.t,low=high,step=eps/travel;
      while(low>0&&sample(low,at(low)).gap<0){
        low=Math.max(0,low-step);step*=2;
      }
      while((high-low)*travel>eps*.25&&high-low>Number.EPSILON){
        const mid=(high+low)/2;
        if(sample(mid,at(mid)).gap<0)high=mid;
        else low=mid;
      }
      hit.t=low*travel<=eps?0:low;
    }
    return hit;
  }
  return {pairGap,pairSweep,get visits(){return visits}};
}
