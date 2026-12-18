import {boxGap,clearance,depth,linearHit} from '../geometry/convex.js';

const degrees=Math.PI/180;
let cache;

// The lathe profiles in pencil.js use a 27.9-unit outside radius. The
// barrel's dodecagonal sharpening pulls its two outermost flanks 4.7 units
// back. Each positive-area outline is convex. Keeping the tapers and ridges
// separate avoids filling empty space between the pencil and the paper.
function localPencil(w,h){
  if(cache?.w===w&&cache.h===h)return cache.parts;
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)throw Error('铅笔尺寸无效');
  const sy=h/55.8,sx=Math.min(sy,w/210);
  const l=-w/2,r=w/2,parts=[];
  function profile(points){
    parts.push([...points.map(([x,y])=>[x,-y*sy]),
      ...points.reverse().map(([x,y])=>[x,y*sy])]);
  }
  const end=(origin,points)=>profile(points.map(([x,y])=>[origin+x*sx,y]));
  profile([[l+85*sx,25.1],[l+93*sx,25.6],[r-98.7*sx,25.6],
    [r-88.7*sx,25.5],[r-84.7*sx,24.25]]);
  end(r,[[-92,24.6],[-84,24.8],[-79,24.2],[-28,10.5],[-26,9.4]]);
  end(r,[[-29,10.5],[-2,2.6],[0,1.1]]);
  end(l,[[0,15],[1,20],[3.5,23],[7,24.2],[46,24.2]]);
  end(l,[[38,23.9],[39.4,26.2],[41.5,26.7],[87,26.7],[90,25.2]]);
  for(const x of [43,50,78,85])end(l,[[x-2,26.5],[x-1,27.9],[x+1,27.9],[x+2,26.5]]);
  end(l,[[62,26.95],[65.5,26.95]]);
  for(const x of [104,112])end(l,[[x,25.9],[x+3,25.9]]);
  cache={w,h,parts};
  return parts;
}

function transform({x,y,angle=0}){
  if(![x,y,angle].every(Number.isFinite))throw Error('铅笔姿态无效');
  const a=(angle%360)*degrees,c=Math.cos(a),s=Math.sin(a);
  return ([u,v])=>({x:x+u*c-v*s,y:y+u*s+v*c});
}

export function footprint(p){
  const world=transform(p);
  return localPencil(p.w,p.h).map(part=>part.map(world));
}

// The visible rim is the upper envelope of the symmetric lathe profiles
// and its mirror. Split at segment intersections so debug rendering shows
// the very same silhouette as the collision pieces, without internal seams.
function silhouette(parts){
  const edges=[],cuts=new Set();
  for(const part of parts)for(let i=1;i<part.length/2;i++){
    const [l,a]=part[i-1],[r,b]=part[i],m=(b-a)/(r-l),c=a-m*l;
    cuts.add(l);cuts.add(r);
    for(const e of edges){
      const x=(e.c-c)/(m-e.m);
      if(x>Math.max(l,e.l)&&x<Math.min(r,e.r))cuts.add(x);
    }
    edges.push({l,r,m,c});
  }
  const xs=[...cuts].sort((a,b)=>a-b),rim=[];
  let last;
  for(let i=1;i<xs.length;i++){
    const l=xs[i-1],r=xs[i],mid=(l+r)/2;
    let best;
    for(const e of edges)if(e.l<=mid&&e.r>=mid&&(!best||e.m*mid+e.c<best.m*mid+best.c))best=e;
    if(best===last)rim.pop();
    else if(!last||Math.abs(rim.at(-1)[1]-best.m*l-best.c)>1e-8)rim.push([l,best.m*l+best.c]);
    rim.push([r,best.m*r+best.c]);last=best;
  }
  return [...rim,...rim.reverse().map(([x,y])=>[x,-y])];
}

export function outline(p){
  const parts=localPencil(p.w,p.h);
  cache.rim??=silhouette(parts);
  return cache.rim.map(transform(p));
}

export function inspect(p,layout){
  const parts=footprint(p),{blocked}=clearance(parts,layout);
  const overlap=depth(parts,layout.paper);
  return {valid:!blocked,blocked,overlap,pressed:overlap>1e-5};
}

function straight(a,b,at,travel){
  // A changing angle or a detour can return to the exact same pose.
  // Only take the affine shortcut when the travel budget is exhausted
  // by the centre's chord, and the parameter itself is linear.
  if(a.angle!==b.angle||travel>Math.hypot(b.x-a.x,b.y-a.y)+1e-8)return false;
  for(const t of [.25,.5,.75]){
    const q=at(t);
    if(q.angle!==a.angle||Math.abs(q.x-a.x-(b.x-a.x)*t)>1e-8||
        Math.abs(q.y-a.y-(b.y-a.y)*t)>1e-8)return false;
  }
  return true;
}

// Constant-rate pivots have a much tighter bound than generic motion. A
// point on a circular arc deviates from its chord by at most length*angle/8.
// This avoids thousands of samples on a turn just grazing the table edge.
function arcClear(a,mid,b,span,angle,block){
  const bend=span*Math.abs(angle)/8;
  if(!angle||span>40||Math.abs(angle)>.5||Math.min(a.gap,b.gap)<bend+1e-9)return false;
  const l=a.pose,r=b.pose,m=mid.pose,k=Math.tan(angle/4)/2;
  const phase=((m.angle??0)-(l.angle??0))*degrees-angle/2;
  if(Math.abs(Math.atan2(Math.sin(phase),Math.cos(phase)))>1e-10||
     Math.abs(m.x-(l.x+r.x)/2-(r.y-l.y)*k)>1e-10||
     Math.abs(m.y-(l.y+r.y)/2+(r.x-l.x)*k)>1e-10)return false;
  if(!block)return true;
  const u=a.box,v=b.box;
  return boxGap({left:Math.min(u.left,v.left),right:Math.max(u.right,v.right),
    top:Math.min(u.top,v.top),bottom:Math.max(u.bottom,v.bottom)},block)>bend;
}

// travel bounds the furthest point's motion, per unit t. For a pivot use
// the distance to that point times the swept angle in radians. The signed
// gap from either endpoint lets us skip clear intervals without sampling
// every grid unit. Always resolve the earlier half before the later half.
export function sweep(poseAt,travel,layout){
  if(!Number.isFinite(travel)||travel<0)throw Error('扫掠行程无效');
  const first=poseAt(0),start=footprint(first),initial=clearance(start,layout);
  if(initial.blocked)return {pose:first,t:0,blocked:initial.blocked,normal:initial.normal};
  const last=poseAt(1);
  const free={pose:last,t:1,blocked:null};
  if(straight(first,last,poseAt,travel)){
    const hit=linearHit(start,last.x-first.x,last.y-first.y,layout);
    return hit.blocked?{pose:poseAt(hit.t),...hit}:free;
  }
  const sample=t=>{
    const pose=t===1?last:poseAt(t);
    return {pose,t,...clearance(footprint(pose),layout)};
  };
  function visit(a,b,level){
    const left=a.pose,right=b.pose;
    const distance=Math.hypot(right.x-left.x,right.y-left.y);
    const delta=((right.angle??0)-(left.angle??0))*degrees;
    const rotation=Math.atan2(Math.sin(delta),Math.cos(delta));
    const span=Math.max(travel*(b.t-a.t),distance+.5*Math.hypot(left.w,left.h)*Math.abs(rotation));
    if(!b.blocked&&(a.gap+b.gap>span+1e-8||span<=1e-5))return null;
    if(span<1e-6||level>=42)
      return b.blocked?{pose:a.pose,t:a.t,blocked:b.blocked,normal:b.normal}:null;
    const mid=sample((a.t+b.t)/2);
    if(!mid.blocked&&!b.blocked&&arcClear(a,mid,b,span,rotation,layout.block))return null;
    // Avoid repeatedly subdividing an eased slide exactly along a face.
    // Only accept a collinear, monotonically advancing sub-interval after
    // testing its whole chord, never just its two ends.
    if(level>=6&&!b.blocked&&!mid.blocked&&a.gap<1e-5&&b.gap<1e-5&&
        left.angle===right.angle&&mid.pose.angle===left.angle){
      const x=right.x-left.x,y=right.y-left.y;
      const u=mid.pose.x-left.x,v=mid.pose.y-left.y;
      const dot=x*u+y*v;
      if(!distance&&!u&&!v)return null;
      if(distance&&dot>=0&&dot<=distance*distance&&Math.abs(x*v-y*u)<=1e-10*distance&&
          !linearHit(footprint(left),x,y,layout).blocked)return null;
    }
    return visit(a,mid,level+1)??visit(mid,b,level+1);
  }
  return visit({pose:first,t:0,...initial},sample(1),0)??free;
}
