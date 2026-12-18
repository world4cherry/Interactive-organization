// All distances are in world units. A positive gap separates the shapes,
// a negative gap is penetration. Normals point toward the free side.
const epsilon=1e-8;

function limits(polygons){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const poly of polygons)for(const p of poly){
    left=Math.min(left,p.x);right=Math.max(right,p.x);
    top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
  }
  return {left,right,top,bottom};
}

// SAT for convex pieces with positive signed area (clockwise in screen
// coordinates). Each half-plane of the Minkowski difference comes from
// either a rectangle edge or a polygon edge. Use unit normals throughout.
function axes(poly,rect,visit){
  const {x,y}=rect,rx=rect.w/2,ry=rect.h/2;
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  let a=poly.at(-1);
  for(const b of poly){
    minX=Math.min(minX,b.x);maxX=Math.max(maxX,b.x);
    minY=Math.min(minY,b.y);maxY=Math.max(maxY,b.y);
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.sqrt(dx*dx+dy*dy);
    if(len>epsilon){
      const nx=-dy/len,ny=dx/len;
      visit((a.x-x)*nx+(a.y-y)*ny-rx*Math.abs(nx)-ry*Math.abs(ny),nx,ny);
    }
    a=b;
  }
  visit(x-rx-maxX,-1,0);visit(minX-x-rx,1,0);
  visit(y-ry-maxY,0,-1);visit(minY-y-ry,0,1);
}

function walls(box,bounds,visit){
  if(!bounds)return; // A support surface may have no raised walls.
  visit(box.left-bounds.left,1,0);
  visit(bounds.right-box.right,-1,0);
  visit(box.top-bounds.top,0,1);
  visit(bounds.bottom-box.bottom,0,-1);
}

export function boxGap(box,rect){
  return Math.max(box.left-rect.x-rect.w/2,rect.x-rect.w/2-box.right,
    box.top-rect.y-rect.h/2,rect.y-rect.h/2-box.bottom);
}

function rectangleGap(polygons,rect){
  let distance=Infinity,x=0,y=0;
  for(const piece of polygons){
    let gap=-Infinity,nx=0,ny=0;
    axes(piece,rect,(d,u,v)=>{
      if(d>gap){gap=d;nx=u;ny=v}
    });
    if(gap<distance){distance=gap;x=nx;y=ny}
  }
  return {gap:distance,normal:{x,y}};
}

export function depth(polygons,rect){
  if(!rect)return 0;
  const amount=-rectangleGap(polygons,rect).gap;
  return amount>epsilon?amount:0;
}

// The returned gap lower-bounds the motion needed before an impact. The
// enclosing box suffices for fast rejection, never for declaring overlap.
export function clearance(polygons,{bounds,block}){
  const box=limits(polygons);
  let gap=Infinity,kind='wall',normal;
  walls(box,bounds,(d,x,y)=>{if(d<gap){gap=d;normal={x,y}}});
  if(block){
    const lower=boxGap(box,block);
    if(lower>epsilon)gap=Math.min(gap,lower);
    else {
      const obstacle=rectangleGap(polygons,block);
      if(obstacle.gap<gap){gap=obstacle.gap;kind='block';normal=obstacle.normal}
    }
  }
  return {gap,box,blocked:gap < -epsilon?kind:null,normal:gap < -epsilon?normal:null};
}

// Translation is solved continuously, including passages that start and
// end outside an obstacle. Intersect the open time intervals for which the
// shape penetrates each half-plane. A tangent or a retreat never blocks.
export function linearHit(polygons,dx,dy,{bounds,block}){
  let t=1,blocked=null,normal=null;
  walls(limits(polygons),bounds,(gap,nx,ny)=>{
    const v=dx*nx+dy*ny;
    if(v<0&&gap+v < -epsilon){
      const hit=Math.max(0,-gap/v);
      if(hit<t){t=hit;blocked='wall';normal={x:nx,y:ny}}
    }
  });
  if(block)for(const piece of polygons){
    let enter=-Infinity,exit=t,axis;
    axes(piece,block,(gap,nx,ny)=>{
      if(Math.abs(gap)<epsilon)gap=0;
      const v=dx*nx+dy*ny;
      if(Math.abs(v)<epsilon){if(gap>=-epsilon)exit=0}
      else if(v<0){
        const entry=-gap/v;
        if(entry>enter){enter=entry;axis={x:nx,y:ny}}
      }
      else exit=Math.min(exit,-gap/v);
    });
    if(Math.max(0,enter)<exit-1e-13){t=Math.max(0,enter);blocked='block';normal=axis}
  }
  return {t,blocked,normal};
}
