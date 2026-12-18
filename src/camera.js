// Orthographic desk. Logical x points right, y towards the reader; z is
// counted from the working surface. Keep projection and input on one basis.
export const neutralCamera=Object.freeze({elevation:69,yaw:0,zoom:100});
export const deskHeight=18.1;
const degrees=Math.PI/180;
export function cameraSettings(patch={},prior=neutralCamera){
 const v=(k,lo,hi)=>Math.min(hi,Math.max(lo,Number.isFinite(patch[k])?patch[k]:prior[k]));
 return {elevation:v('elevation',30,90),yaw:v('yaw',-40,40),zoom:v('zoom',75,145)};
}

export function projectDesk(rect,settings={}){
 const {elevation,yaw,zoom}=cameraSettings(settings);
 const w=Math.max(1,rect.width),h=Math.max(1,rect.height);
 const left=rect.left||0,top=rect.top||0;
 const angle=yaw*degrees,height=elevation*degrees;
 const c=Math.cos(angle),s=Math.sin(angle),e=Math.sin(height),v=Math.cos(height);
 const back=450*Math.abs(s)+255*c,right=450*c+255*Math.abs(s);
 const landscape=h<=490&&w>h,narrow=w<610;
 const usable=landscape?w-86:w;
 // Keep the mascot at the far edge, facing the camera. Move it clear of
 // the rotated table's rim and the projected rear corners.
 const catDistance=(248+99*Math.abs(s))/c;
 const marginTop=landscape?5:narrow?(h<700?105:135):20;
 const marginBottom=landscape?38:narrow?130:147;
 const halfHeight=back*e;
 const headRoom=Math.max(catDistance*e+176,halfHeight+95*v+12);
 const heightAvailable=Math.max(60,h-marginTop-marginBottom);
 const fit=Math.max(.04,Math.min((usable-14)/(2*right+16),heightAvailable/(headRoom+halfHeight+12),1.68));
 const scale=fit*zoom*.01;
 const cx=usable*.5;
 const cy=marginTop+heightAvailable*.5+(headRoom-halfHeight-12)*.5*fit;
 const xy=(x,y,z=0)=>[left+cx+scale*((x-450)*c-(y-255)*s),
  top+cy+scale*(((x-450)*s+(y-255)*c)*e-z*v)];
 function point(clientX,clientY,z=0){
  const a=(clientX-left-cx)/scale,b=((clientY-top-cy)/scale+z*v)/e;
  return {x:450+a*c+b*s,y:255-a*s+b*c};
 }
 function apply(camera){
  // At 90 degrees the usual fixed up vector would lose azimuth. The
  // rotating basis remains orthonormal, including the exact overhead pose.
  camera.up.set(-s*e,c*e,v);
  camera.position.set(1750*s*v,-1750*c*v,deskHeight+1750*e);
  camera.lookAt(0,0,deskHeight);
  camera.left=-cx/scale;camera.right=(w-cx)/scale;
  camera.top=cy/scale;camera.bottom=(cy-h)/scale;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
 }
 const placeCat=(node)=>{
  node.position.set(6*c-catDistance*s,6*s+catDistance*c,13);
  node.rotation.z=angle;
 };
 return {xy,point,apply,scale,placeCat,angle,height,elevation,
  ndc:(x,y)=>[2*(x-left)/w-1,1-2*(y-top)/h]};
}

export function readDepth(p){
 const d=p.depth??(p.type==='cup'?.456*p.w:p.type==='cloth'?.31*p.w:p.type==='pencil'?p.h:p.type==='tray'?14:50);
 return (p.z||0)+d*(p.type==='cup'?.72:p.type==='cloth'?.75:p.type==='pencil'?.5:p.type==='tray'?1:.80);
}

// Pixel-space distance to an oriented solid's projected silhouette. This
// fallback adds touch padding without inflating the 3D raycast targets.
export function silhouette(view,p,x,y){
 const [a,b]=view.xy(p.x,p.y,p.z||0);
 const c=Math.cos(view.angle),s=Math.sin(view.angle),e=Math.sin(view.height);
 const z=(p.depth??0)*Math.cos(view.height)*view.scale;
 const w=p.w*view.scale/2,h=p.h*view.scale/2;
 const corners=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([u,v])=>[a+c*u-s*v,b+e*(s*u+c*v)]);
 let gap=Infinity;
 function edge([x1,y1],[x2,y2]){
  const dx=x2-x1,dy=y2-y1;
  const t=Math.min(1,Math.max(0,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy||1)));
  gap=Math.min(gap,Math.hypot(x1+t*dx-x,y1+t*dy-y));
 }
 const q=view.point(x,y,p.z||0);
 if(Math.abs(q.x-p.x)<=p.w/2&&Math.abs(q.y-p.y)<=p.h/2)return 0;
 const r=view.point(x,y,(p.z||0)+(p.depth||0));
 if(Math.abs(r.x-p.x)<=p.w/2&&Math.abs(r.y-p.y)<=p.h/2)return 0;
 for(let i=0;i<4;i++){
  const v=corners[i],u=corners[(i+1)%4],upA=[v[0],v[1]-z],upB=[u[0],u[1]-z];
  edge(v,u);edge(upA,upB);edge(v,upA);
  if(x>=Math.min(v[0],u[0])&&x<=Math.max(v[0],u[0])&&Math.abs(u[0]-v[0])>1e-5){
   const h=v[1]+(u[1]-v[1])*(x-v[0])/(u[0]-v[0]);
   if(y>=h-z&&y<=h)return 0;
  }
 }
 return gap;
}

