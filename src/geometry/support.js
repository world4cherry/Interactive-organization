import {contactEpsilon as eps} from './pairs.js';

// Signed distance and first centre exit for a convex, rounded rectangular surface.
export function supportDistance(x,y,s){
  const r=Math.max(0,Math.min(s.r??0,s.w/2,s.h/2));
  const dx=Math.abs(x-s.x)-s.w/2+r,dy=Math.abs(y-s.y)-s.h/2+r;
  return Math.hypot(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy))-r;
}

export function onSurface(p,surface){
  return supportDistance(p.x,p.y,surface)<=eps;
}

// The centre is the only support point. A straight chord between two
// supported points is safe because the rounded rectangle is convex.
// A pivot can exit and return in one event, even with both endpoints safe.
export function supportExit(at,length,surface,turn=false){
  if(!Number.isFinite(length)||length<0)throw Error('桌面扫掠行程无效');
  function sample(t){
    const {x,y}=at(t);
    return {t,x,y,d:supportDistance(x,y,surface)};
  }
  const start=sample(0);
  if(start.d>eps)return 0;
  const end=sample(1);
  function boundary(lo,hi){
    for(let i=0;i<48;i++){
      const mid=(lo+hi)/2;
      if(sample(mid).d>0)hi=mid;else lo=mid;
    }
    return lo*length<=eps?0:lo;
  }
  if(!turn)return end.d<=eps?null:boundary(0,1);
  function visit(a,b,depth){
    const span=length*(b.t-a.t);
    if(Math.min(a.d,b.d)+span<=eps)return null;
    if(span<eps*.25||depth>=48)return b.d>eps?a.t:null;
    const m=sample((a.t+b.t)/2);
    // Split long strokes before measuring the arc's maximum deviation
    // from its chord. This works across angle wrapping and in either sense.
    if(depth>=2&&b.d<=eps&&m.d<=eps){
      const bend=Math.hypot(m.x-(a.x+b.x)/2,m.y-(a.y+b.y)/2);
      if(Math.max(a.d,b.d)+bend<=eps)return null;
    }
    return visit(a,m,depth+1)??visit(m,b,depth+1);
  }
  const t=visit(start,end,0);
  if(t===null||t===0)return t;
  // The support epsilon permits shallow numerical noise. Return the
  // physical boundary, not a pose embedded in the tolerance band.
  let lo=t,step=eps/length;
  while(lo>0&&sample(lo).d>0){lo=Math.max(0,lo-step);step*=2}
  return boundary(lo,t);
}
