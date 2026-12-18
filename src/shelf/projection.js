export const centreX=450,centreY=290;
export const clamp=(a,min=0,max=1)=>Math.max(min,Math.min(a,max));

// The shelf's logical y axis points towards the player. An orthographic
// projection keeps the pickup offset independent of the point touched on a book.
export function shelfView(rect,elevation=40,zoom=1,yaw=0){
 const {left=0,top=0}=rect;
 const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
 const angle=elevation*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
 const pan=yaw*Math.PI/180,u=Math.cos(pan),v=Math.sin(pan);
 const safeTop=64,safeBottom=90,space=Math.max(height-safeTop-safeBottom,120);
 const rear=(centreY-118)*s+350*c;
 // Include the table below the rack so setting down a book never moves
 // the camera, and the entire parked spine clears the footer.
 const front=(704-centreY)*s+72*c;
 // Use the space between the top controls for the cat's ears. The books
 // stay fully inside the safe area, including on short landscape displays.
 const topMargin=Math.min(28,height*.037);
 const mascot=510;
 const scale=Math.max(.02,Math.min((width-8)/927,space/(rear+front+14),
  (height-topMargin-safeBottom)/(mascot+front+9)))*zoom;
 const cx=width/2,cy=Math.max(topMargin+mascot*scale,safeTop+space/2+(rear-front)*scale/2);
 function xy(x,y,z=0){
  const a=x-centreX,b=y-centreY;
  return [left+cx+(a*u-b*v)*scale,top+cy+((a*v+b*u)*s-z*c)*scale];
 }
 function point(x,y,z=0){
  const a=(x-left-cx)/scale,b=((y-top-cy)/scale+z*c)/s;
  return {x:centreX+a*u+b*v,y:centreY-a*v+b*u};
 }
 function apply(camera){
  camera.up.set(-s*v,s*u,c);
  camera.position.set(2200*c*v,-2200*c*u,2200*s);
  camera.lookAt(0,0,0);
  camera.left=-cx/scale;
  camera.right=(width-cx)/scale;
  camera.top=cy/scale;
  camera.bottom=(cy-height)/scale;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
 }
 return {xy,point,apply,scale,ndc:(x,y)=>[(x-left)*2/width-1,1-(y-top)*2/height]};
}

export function edgeDistance(view,b,x,y){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const x of [b.x-b.w/2,b.x+b.w/2]){
  for(const y of [b.y-b.h/2,b.y+b.h/2]){
   const [a,q]=view.xy(x,y);
   left=Math.min(left,a);right=Math.max(right,a);
   top=Math.min(top,view.xy(x,y,b.depth)[1]);bottom=Math.max(bottom,q);
  }
 }
 return Math.hypot(Math.max(0,left-x,x-right),Math.max(0,top-y,y-bottom));
}

// Convex hull of a transformed book, used only to add screen-pixel touch
// padding to the true mesh raycast (including the horizontal parked pose).
export function nearestOnBook(view,book,body,x,y){
 const pts=[];
 const p=body.position.clone();
 for(const u of [-book.w/2,book.w/2])for(const v of [-book.h/2,book.h/2]){
  for(const z of [0,book.depth]){
   p.set(u,v,z).applyMatrix4(body.matrixWorld);
   pts.push(view.xy(p.x+centreX,centreY-p.y,p.z));
  }
 }
 pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 function half(points){
  const out=[];
  for(const q of points){
   while(out.length>1&&turn(out.at(-2),out.at(-1),q)<=0)out.pop();
   out.push(q);
  }
  out.pop();
  return out;
 }
 const hull=[...half(pts),...half(pts.reverse())];
 let inside=true,distance=Infinity,sx=x,sy=y;
 for(let i=0;i<hull.length;i++){
  const a=hull[i],b=hull[(i+1)%hull.length];
  if(turn(a,b,[x,y])<0)inside=false;
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1));
  const px=a[0]+dx*t,py=a[1]+dy*t,d=Math.hypot(px-x,py-y);
  if(d<distance){distance=d;sx=px;sy=py}
 }
 return inside?{x,y,distance:0}:{x:sx,y:sy,distance};
}

export function paddedDistance(view,book,body,x,y){
 return nearestOnBook(view,book,body,x,y).distance;
}

// A padded hit lies on the projected outline. Intersect its viewing line
// with the book's local box; the largest world height is the visible face.
// Interpolating the outline vertices alone loses the front corner when a
// whole side projects onto a single line (e.g. a horizontal spine).
export function paddedGrip(view,book,body,near){
 const inverse=body.matrixWorld.clone().invert();
 function local(z){
  const p=view.point(near.x,near.y,z);
  return body.position.clone().set(p.x-centreX,centreY-p.y,z).applyMatrix4(inverse);
 }
 const origin=local(0),direction=local(1).sub(origin);
 let height=Infinity;
 for(const [axis,lo,hi] of [['x',-book.w/2,book.w/2],['y',-book.h/2,book.h/2],['z',0,book.depth]]){
  const d=direction[axis];
  if(Math.abs(d)>1e-8)height=Math.min(height,((d>0?hi:lo)-origin[axis])/d);
 }
 const p=origin.addScaledVector(direction,height);
 return {u:clamp(p.x/(book.w/2),-1,1),v:clamp(p.z/book.depth)};
}
