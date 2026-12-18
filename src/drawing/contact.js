import {footprint} from './footprint.js';
import {contactEpsilon as eps} from '../geometry/pairs.js';

const rad=Math.PI/180;
// Swept rotations report the normal on the penetrating side of a tiny
// bisection interval. Retain both ends of a long face across that error.
const faceEps=32*eps;

// A convex piece contributes a point or a face at its extreme in the
// force direction. Work relative to the receiver, in normal and tangent
// coordinates. In screen XY, the tangent coordinate is the clockwise arm.
function supports(pencil,b,fx,fy,side){
  return footprint(pencil).map(poly=>{
    let depth=-Infinity,lo=Infinity,hi=-Infinity;
    for(const p of poly){
      const x=p.x-b.x,y=p.y-b.y;
      const d=side*(x*fx+y*fy),t=x*fy-y*fx;
      if(d>depth+faceEps){lo=hi=t;depth=d}
      else if(d>=depth-faceEps){
        lo=Math.min(lo,t);hi=Math.max(hi,t);depth=Math.max(depth,d);
      }
    }
    return {depth:side*depth,lo,hi};
  });
}

// A ring can be the first (or only) point of contact between parallel
// shafts. Use the shared length of their full-width bodies to recognise
// broadside loading rather than the very short length of that one ridge.
function broadside(a,b){
  const theta=(b.angle??0)*rad,delta=((a.angle??0)-(b.angle??0))*rad;
  if(Math.abs(Math.sin(delta))>1e-4)return false;
  const x=Math.cos(theta),y=Math.sin(theta);
  // A narrow ferrule ridge may provide an oblique normal even when
  // both long axes are parallel. Classify by overlap, not that normal.
  const centre=(a.x-b.x)*x+(a.y-b.y)*y,direction=Math.cos(delta);
  const rear=p=>-p.w/2+7*p.h/55.8;
  const front=p=>p.w/2-79*p.h/55.8;
  const l=centre+direction*rear(a),r=centre+direction*front(a);
  const length=Math.min(front(b),Math.max(l,r))-Math.max(rear(b),Math.min(l,r));
  return length>=Math.min(a.h,b.h);
}

export function pencilContact(a,b,normal){
  const n=Math.hypot(normal.x,normal.y);
  if(!Number.isFinite(n)||!n)throw Error('接触法线无效');
  const fx=-normal.x/n||0,fy=-normal.y/n||0;
  const driver=supports(a,b,fx,fy,1),receiver=supports(b,b,fx,fy,-1);
  let best=Infinity,d,t;
  for(const p of driver)for(const q of receiver){
    const lo=Math.max(p.lo,q.lo),hi=Math.min(p.hi,q.hi);
    const gap=p.depth-q.depth,side=Math.max(0,lo-hi);
    const score=gap*gap+side*side;
    // Midpoint of the shared face. Ties between disjoint contact patches
    // choose one real patch, never a point suspended over a groove.
    const arm=Math.max(q.lo,Math.min(q.hi,(lo+hi)/2));
    if(score<best-eps*eps||Math.abs(score-best)<=eps*eps&&Math.abs(arm)<Math.abs(t)){
      best=score;d=q.depth;t=arm;
    }
  }
  return {point:{x:b.x+d*fx+t*fy,y:b.y+d*fy-t*fx},
    force:{x:fx,y:fy},lever:Math.max(-1,Math.min(1,2*t/b.w)),flat:broadside(a,b)};
}
