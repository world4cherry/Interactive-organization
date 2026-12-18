// Positive-area convex pieces, unit inward edge normals. For a pair (A,B)
// the reported normal is always the direction in which A can leave B.
export const contactEpsilon=1e-6;

function box(){
  return {left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
}
function enclose(a,b){
  a.left=Math.min(a.left,b.left);a.right=Math.max(a.right,b.right);
  a.top=Math.min(a.top,b.top);a.bottom=Math.max(a.bottom,b.bottom);
  return a;
}
function piece(points){
  const axes=[],part={...box(),axes,points};
  let a=points.at(-1);
  for(const b of points){
    part.left=Math.min(part.left,b.x);part.right=Math.max(part.right,b.x);
    part.top=Math.min(part.top,b.y);part.bottom=Math.max(part.bottom,b.y);
    const dx=b.x-a.x,dy=b.y-a.y,n=Math.sqrt(dx*dx+dy*dy);
    if(n>contactEpsilon){
      const x=-dy/n,y=dx/n;
      axes.push({x,y,min:x*b.x+y*b.y});
    }
    a=b;
  }
  return part;
}
export function compound(polygons){
  const pieces=polygons.map(piece);
  return pieces.reduce(enclose,{...box(),pieces});
}
export function boxDistance(a,b){
  return Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
}
function high(points,x,y){
  let max=-Infinity;
  for(const p of points)max=Math.max(max,p.x*x+p.y*y);
  return max;
}

function closest(a,b,limit){
  let gap=-Infinity,x=0,y=0;
  for(let i=0;i<2;i++){
    const first=i?b:a,other=i?a:b;
    for(const n of first.axes){
      const d=n.min-high(other.points,n.x,n.y);
      if(d>=limit)return null;
      if(d>gap){gap=d;x=i?-n.x:n.x;y=i?-n.y:n.y}
    }
  }
  return {gap,normal:{x,y}};
}

export function separation(a,b){
  let best;
  for(const p of a.pieces)for(const q of b.pieces){
    if(best&&boxDistance(p,q)>=best.gap)continue;
    const result=closest(p,q,best?.gap??Infinity);
    if(result)best=result;
  }
  return best;
}

// A translation adds a linear term to every separation. Clip the open
// intersection interval on every edge axis, keeping the last entering
// normal. A single separating axis for the whole stroke rejects a pair.
function interval(a,b,dx,dy,limit){
  let start=-Infinity,end=limit,x=0,y=0;
  for(let i=0;i<2;i++){
    const first=i?b:a,other=i?a:b;
    for(const n of first.axes){
      let d=n.min-high(other.points,n.x,n.y);
      const u=i?-n.x:n.x,v=i?-n.y:n.y,speed=u*dx+v*dy;
      if(d>=0&&d+speed>=-contactEpsilon)return null;
      if(Math.abs(d)<=contactEpsilon){
        if(d+speed>=-contactEpsilon)return null;
        d=0;
      }
      if(speed<0){
        const t=-d/speed;
        if(t>start){start=t;x=u;y=v}
      }else if(speed>0)end=Math.min(end,-d/speed);
      if(Math.max(start,0)>=end-1e-13)return null;
    }
  }
  return {t:Math.max(0,start),normal:{x,y}};
}
function misses(a,b,dx,dy){
  return a.left+Math.min(0,dx)>=b.right-contactEpsilon||
    a.top+Math.min(0,dy)>=b.bottom-contactEpsilon||
    a.right+Math.max(0,dx)<=b.left+contactEpsilon||
    a.bottom+Math.max(0,dy)<=b.top+contactEpsilon;
}
export function translation(a,b,dx,dy){
  if(misses(a,b,dx,dy))return null;
  let first=null;
  for(const p of a.pieces)for(const q of b.pieces){
    if(misses(p,q,dx,dy))continue;
    const hit=interval(p,q,dx,dy,first?.t??1);
    if(hit)first=hit;
  }
  return first;
}

// For a rigid turn the chord error at time t is bounded by
// 4*bend*t*(1-t). A tangent moving away can be safe even if its initial
// gap is zero. Minimise the resulting quadratic over the whole segment.
function separated(start,finish,bend){
  const a=start+contactEpsilon,b=finish+contactEpsilon;
  if(a<0||b<0)return false;
  if(!bend||Math.abs(a-b)>=4*bend)return true;
  const t=.5+(a-b)/(8*bend);
  return a*(1-t)+b*t>=4*bend*t*(1-t);
}
// Near a long face, the separating axis can turn with the moving polygon.
// On a fixed world axis even tiny rotations then need thousands of splits.
// Test the same moving edge at both endpoints. For a point of q, its signed
// distance is (edgePoint - point) · normal. On the unit interval its second
// derivative is bounded by 3*span*angle + radius*angle² (translation plus
// uniform turn). The maximum chord error is one eighth of that bound.
function clearRotatingFace(p,r,q,bend,angle){
  if(!angle||p.axes.length!==r.axes.length)return false;
  const radius=Math.hypot(Math.max(p.right-q.left,q.right-p.left),
    Math.max(p.bottom-q.top,q.bottom-p.top));
  // The starting radius can grow by at most span during this segment.
  const error=(3+angle)*bend+radius*angle*angle/8;
  for(let i=0;i<p.axes.length;i++){
    const n=p.axes[i],m=r.axes[i];
    const a=n.min-high(q.points,n.x,n.y);
    if(a < -contactEpsilon)continue;
    const b=m.min-high(q.points,m.x,m.y);
    if(separated(a,b,error))return true;
  }
  return false;
}
export function clearChords(start,finish,b,bend,angle=0){
  const margin=bend-contactEpsilon;
  for(let i=0;i<start.pieces.length;i++){
    const p=start.pieces[i],r=finish.pieces[i],bounds=enclose({...p},r);
    for(const q of b.pieces){
      if(boxDistance(bounds,q)>=margin)continue;
      const {gap,normal:{x,y}}=closest(p,q,Infinity);
      const end=-high(r.points,-x,-y)-high(q.points,x,y);
      if(separated(gap,end,bend))continue;
      const last=closest(r,q,Infinity);
      const {x:u,y:v}=last.normal;
      if(!separated(-high(p.points,-u,-v)-high(q.points,u,v),last.gap,bend)&&
         !clearRotatingFace(p,r,q,bend,angle))return false;
    }
  }
  return true;
}
