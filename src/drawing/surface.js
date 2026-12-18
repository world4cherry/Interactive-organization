import {supportDistance as distance,onSurface,supportExit} from '../geometry/support.js';
import {inspect,outline} from './footprint.js';
import {pairGap} from './pairs.js';
import {contactEpsilon as eps} from '../geometry/pairs.js';

// Same outer profile as the tabletop in room.js, not the inset decorative line.
export const worktop=Object.freeze({x:450,y:255,w:900,h:510,r:39});

export const supported=(p,surface=worktop)=>onSurface(p,surface);
export const exitFraction=(at,length,surface=worktop,turn=false)=>supportExit(at,length,surface,turn);

function search(p,s,others,layout,full){
  const rim=full?outline({...p,x:0,y:0}):[{x:0,y:0}];
  const left=s.x-s.w/2-Math.min(...rim.map(v=>v.x));
  const right=s.x+s.w/2-Math.max(...rim.map(v=>v.x));
  const top=s.y-s.h/2-Math.min(...rim.map(v=>v.y));
  const bottom=s.y+s.h/2-Math.max(...rim.map(v=>v.y));
  if(left>right||top>bottom)return null;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const x=clamp(p.x,left,right),y=clamp(p.y,top,bottom);
  const score=(x,y)=>(x-p.x)**2+(y-p.y)**2;
  const fits=(x,y)=>rim.every(v=>distance(x+v.x,y+v.y,s)<=eps);
  function valid(x,y){
    if(!fits(x,y))return false;
    const candidate={...p,x,y};
    return inspect(candidate,layout).valid&&others.every(b=>pairGap(candidate,b).gap>=-eps);
  }
  if(valid(x,y))return {...p,x,y};
  // Near a rounded corner the nearest centre often lies between grid
  // lines. At any x, intersect every rim vertex's permitted y interval.
  // This is a convex set, so its nearest point is a one-dimensional search.
  if(!fits(x,y)){
    const r=Math.min(s.r??0,s.w/2,s.h/2);
    function nearest(u){
      let lo=top,hi=bottom;
      for(const v of rim){
        const dx=Math.max(0,Math.abs(u+v.x-s.x)-s.w/2+r);
        if(!dx)continue;
        const extent=s.h/2-r+Math.sqrt(Math.max(0,r*r-dx*dx));
        lo=Math.max(lo,s.y-extent-v.y);hi=Math.min(hi,s.y+extent-v.y);
      }
      const y=clamp(p.y,lo,hi);
      return {x:u,y,d:lo<=hi?score(u,y):Infinity};
    }
    let l=left,h=right;
    for(let i=0;i<48;i++){
      const a=nearest((l*2+h)/3),b=nearest((l+h*2)/3);
      if(a.d<b.d)h=b.x;else l=a.x;
    }
    const q=nearest((l+h)/2);
    if(valid(q.x,q.y))return {...p,x:q.x,y:q.y};
  }
  // Start at the nearest admissible centre, visit grid points in order
  // of distance to the drop, then refine the winning neighbourhood.
  const step=Math.max(5,Math.min(16,p.h/2)),points=[];
  function samples(v,lo,hi){
    const values=new Set([v,lo,hi]);
    for(let n=v-step;n>lo;n-=step)values.add(n);
    for(let n=v+step;n<hi;n+=step)values.add(n);
    return values;
  }
  const xs=samples(x,left,right),ys=samples(y,top,bottom);
  for(const u of xs)for(const v of ys)points.push({x:u,y:v,d:score(u,v)});
  let best=points.sort((a,b)=>a.d-b.d).find(q=>valid(q.x,q.y));
  if(!best)return null;
  for(let h=step/2;h>.01;h/=2){
    const base=best;
    for(const u of [-h,0,h])for(const v of [-h,0,h]){
      const x=clamp(base.x+u,left,right),y=clamp(base.y+v,top,bottom);
      const d=score(x,y);
      if(d<best.d&&valid(x,y))best={x,y,d};
    }
  }
  return {...p,x:best.x,y:best.y};
}

export function retrieve(items,id,layout){
  const item=items.find(b=>b.id===id);
  if(item?.parked!==true||![item.x,item.y,item.angle??0,item.w,item.h].every(Number.isFinite))return null;
  const s=layout.surface??worktop,p={...item};
  delete p.parked;
  const others=items.filter(q=>!q.parked);
  const pose=search(p,s,others,layout,true)??search(p,s,others,layout,false);
  return pose?items.map(q=>q===item?pose:{...q}):null;
}
