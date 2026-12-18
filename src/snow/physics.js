import R from '@dimforge/rapier3d-compat';
import {degrees} from '../manipulation/rod.js';

const rad=Math.PI/180;
const ZERO={x:0,y:0,z:0},identity={...ZERO,w:1};
// In the game +y faces the player. Rapier uses a Y-up world like the art.
const yaw=t=>({x:0,y:-Math.sin(t/2),z:0,w:Math.cos(t/2)});
const centre=p=>({x:p.x,y:p.depth/2,z:p.y});
const rotation=p=>round(p)?identity:yaw(p.angle*rad);
const round=p=>p.shape==='ball';
const enclosing=p=>round(p)?p.w/2:Math.hypot(p.w,p.h)/2;
const skin=.0006; // subpixel guard for f32 time-of-impact queries
const tolerance=.00005;

let loading;
export async function loadPhysics(){
  await (loading??=R.init());
}

// Both the circular brass rim and the moving train need all corners clear.
// The nearest point is the origin clamped into the model's local axes.
export function radialSpan(p){
  if(round(p)){
    const d=Math.hypot(p.x,p.y);
    return {min:Math.max(0,d-p.w/2),max:d+p.w/2};
  }
  const c=Math.cos(p.angle*rad),s=Math.sin(p.angle*rad);
  const u=Math.abs(p.x*c+p.y*s),v=Math.abs(p.y*c-p.x*s);
  return {
    min:Math.hypot(Math.max(0,u-p.w/2),Math.max(0,v-p.h/2)),
    max:Math.hypot(u+p.w/2,v+p.h/2)
  };
}

export function onTrack(p,{track,half}){
  const span=radialSpan(p);
  return span.max>track-half+1e-6&&span.min<track+half-1e-6;
}

// One stationary compound collider follows the parked train's curved outline.
// Each narrow sector is bounded by a tangent on the inside and a pair of
// outer radial points. This keeps the model independent of the mesh detail.
function parkedTrain({track,half,from,to}){
  const n=Math.ceil((to-from)/.05),a=(to-from)/n/2;
  const inner=(track-half)*Math.cos(a),outer=track+half;
  const r=(outer+inner)/2,parts=[],positions=[],rotations=[];
  for(let i=0;i<n;i++){
    const t=from+(2*i+1)*a;
    parts.push(new R.Cuboid((outer-inner)/2,.56,outer*Math.sin(a)));
    positions.push({x:r*Math.cos(t),y:.56,z:r*Math.sin(t)});
    rotations.push(yaw(t));
  }
  return new R.Compound(parts,positions,rotations);
}

function wallDistance(p,ux,uy,radius){
  // Pure translation keeps each offset fixed. A box reaches the rail when
  // its first corner does. A cylinder uses the inset circle of centres.
  function along(x,y,r){
    const d=x*ux+y*uy;
    return Math.max(0,Math.sqrt(Math.max(0,d*d+r*r-x*x-y*y))-d);
  }
  if(round(p))return along(p.x,p.y,radius-p.w/2);
  const c=Math.cos(p.angle*rad),s=Math.sin(p.angle*rad);
  let d=Infinity;
  for(const u of [-p.w/2,p.w/2])for(const v of [-p.h/2,p.h/2])
    d=Math.min(d,along(p.x+u*c-v*s,p.y+u*s+v*c,radius));
  return d;
}

export function createPhysics(toys,board){
  const train=parkedTrain(board);
  const colliders=new Map(toys.map(p=>[p.id,round(p)
    ?new R.Cylinder(p.depth/2,p.w/2)
    :new R.Cuboid(p.w/2,p.depth/2,p.h/2)]));
  const near=(a,b,d=0)=>Math.hypot(b.x-a.x,b.y-a.y)<=enclosing(a)+enclosing(b)+d;
  function obstacle(p,items){
    const r=radialSpan(p);
    if(r.max>board.radius+tolerance)return 'rim';
    const shape=colliders.get(p.id),at=centre(p),q=rotation(p);
    if(r.max>=board.track-board.half-.005&&r.min<=board.track+board.half+.005&&
       shape.contactShape(at,q,train,ZERO,identity,0)?.distance < -tolerance)return 'train';
    for(const b of items){
      if(b.id===p.id||!near(p,b))continue;
      // Use the same argument order in both directions. At tangent poses
      // two GJK queries in opposite order may differ by a few f32 ulps.
      const other=colliders.get(b.id);
      const hit=p.id<b.id?shape.contactShape(at,q,other,centre(b),rotation(b),0)
        :other.contactShape(centre(b),rotation(b),shape,at,q,0);
      if(hit?.distance < -tolerance)return b.id;
    }
    return null;
  }

  // Position-driven pieces have no residual velocity. The point of first
  // contact comes from Rapier, not the endpoint of the pointer event.
  function firstHit(items,moving,ux,uy,reach){
    const v={x:ux,y:0,z:uy};
    let distance=reach,hit=null;
    for(const i of moving){
      const p=items[i],edge=wallDistance(p,ux,uy,board.radius);
      if(edge<distance){distance=edge;hit='rim'}
      const shape=colliders.get(p.id),at=centre(p),q=rotation(p);
      function test(target,position,orientation,value){
        const h=shape.castShape(at,q,v,target,position,orientation,ZERO,0,distance,false);
        if(h&&h.time_of_impact<distance){
          distance=h.time_of_impact;
          hit=value;
        }
      }
      test(train,ZERO,identity,'train');
      for(let j=0;j<items.length;j++){
        const b=items[j];
        if(!moving.has(j)&&near(p,b,distance))
          test(colliders.get(b.id),centre(b),rotation(b),j);
      }
    }
    return {distance:hit===null?distance:Math.max(0,distance-skin),hit};
  }

  function push(source,index,dx,dy){
    const items=source.slice(),moving=new Set([index]),peers=[],pushed=new Set();
    const p=items[index];
    // Let the held piece glide along the circular rim instead of sticking
    // to it. Project its desired position back into the legal disc.
    const target={...p,x:p.x+dx,y:p.y+dy};
    const atEdge=radialSpan(target).max>board.radius;
    if(atEdge){
      for(let i=0;i<6;i++){
        const extra=radialSpan(target).max-board.radius;
        if(extra<=0)break;
        const k=1-(extra+skin)/Math.hypot(target.x,target.y);
        target.x*=k;target.y*=k;
      }
      dx=target.x-p.x;dy=target.y-p.y;
    }
    let distance=Math.hypot(dx,dy),stop=atEdge?'rim':null;
    const ux=dx/(distance||1),uy=dy/(distance||1);
    // A contact expands the moving group. One extra wooden piece consumes
    // a little more finger travel. Rebuild the group on every input segment
    // so reversing the stroke can detach immediately.
    let cost=1;
    while(distance>1e-7){
      const {hit,distance:d}=firstHit(items,moving,ux,uy,distance/cost);
      if(d>0){
        const next=items.slice();
        for(const i of moving){
          const a=items[i];
          next[i]={...a,x:a.x+ux*d,y:a.y+uy*d};
        }
        // Validate the exact endpoint too. A marginal f32 contact or a
        // compound seam must never make a later release jump back.
        for(const i of moving){
          const other=obstacle(next[i],next);
          if(other)return {items,peers,pushed:[...pushed],obstacle:other};
        }
        for(const i of moving){
          items[i]=next[i];
          if(i!==index)pushed.add(items[i].id);
        }
        distance-=d*cost;
      }
      if(hit===null)break;
      if(typeof hit==='string'){stop=hit;break}
      peers.push(items[hit].id);
      moving.add(hit);
      cost+=.08+.055*items[hit].w*items[hit].h;
    }
    return {items,peers,pushed:[...pushed],obstacle:stop};
  }

  function turn(items,index,delta){
    const p=items[index];
    const at=a=>({...p,angle:degrees(p.angle+a)});
    // castShape sweeps translation. For rotation check the full arc and
    // refine its first obstruction rather than tunnelling to a free end.
    const n=round(p)?1:Math.ceil(Math.abs(delta));
    const next=items.slice();
    let stop=null;
    for(let k=1;k<=n;k++){
      const end=delta*k/n;
      const q=at(end);
      stop=obstacle(q,items);
      if(!stop){next[index]=q;continue}
      let lo=delta*(k-1)/n,hi=end;
      for(let j=0;j<12;j++){
        const mid=(lo+hi)/2;
        if(obstacle(at(mid),items))hi=mid;
        else lo=mid;
      }
      if(Math.abs(lo)>1e-5)next[index]=at(lo);
      break;
    }
    return {items:next,obstacle:stop,peers:colliders.has(stop)?[stop]:[],pushed:[]};
  }
  return {push,turn,obstacle};
}
