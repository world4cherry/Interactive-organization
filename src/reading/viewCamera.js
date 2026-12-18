import {bookBox,radians as rad} from './physicsShape.js';
import {centreX,centreY,clamp} from '../shelf/projection.js';
export {rad};
export const smooth=x=>{const a=clamp(x);return a*a*(3-2*a)};
export const mix=(a,b,t)=>a+(b-a)*t;

export function extents(b){
 const {halfX,halfZ,left,right,top}=bookBox(b);
 return {width:halfX*2,height:halfZ*2,left,right,top};
}

export function outerBooks(items,carry){
 const rack=items.filter(a=>a.zone!=='desk'&&a.id!==carry);
 return [-1,1].map(side=>{
  let book=null,edge=side<0?Infinity:-Infinity;
  for(const item of rack){
   const dims=extents(item),x=side<0?dims.left:dims.right;
   if(!book||(x-edge)*side>0){edge=x;book=item}
  }
  const home=side<0?46:854;
  if(!book)edge=home;
  const initial=!book?home:side<0?Math.min(edge-6,home):Math.max(edge+6,home);
  return {side,book,edge,initial};
 });
}

// Freeze all pose terms at pointer-down, including intermediate frames.
export function cameraTrack(){
 let time=null,blend=0,wide=false,from=0,elapsed=0;
 return function step(t,wanted,held,reduced=false){
  const dt=time==null?0:Math.max(0,t-time);
  if(time==null&&wanted){blend=from=1;wide=true}
  time=t;
  if(!held){
   if(wanted!==wide){from=blend;wide=wanted;elapsed=0}
   else elapsed+=dt;
   blend=reduced?Number(wide):mix(from,Number(wide),smooth(elapsed/470));
  }
  return {wide,blend,moving:!held&&Math.abs(Number(wide)-blend)>.00001};
 };
}

// Same axis basis as the original rack. In overview mode a higher eye
// separates the two desk rows; the front edge and footer stay visible.
export function readingView(rect,blend=0,progress=null){
 const {left=0,top=0}=rect;
 const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
 const ms=progress==null?0:Math.sin(Math.PI*progress)**2;
 const yaw=progress==null?0:-11*Math.sin(2*Math.PI*progress)*ms;
 const elevation=mix(40,54,blend)-ms*4;
 const s=Math.sin(elevation*rad),c=Math.cos(elevation*rad);
 const u=Math.cos(yaw*rad),v=Math.sin(yaw*rad);
 const mobile=height<525;
 const marginTop=mobile?50:67,marginBottom=mobile?68:91;
 const back=172*s+350*c;
 const front=(mix(712,1000,blend)-centreY)*s+72*c;
 const cat=210*s+480*c;
 const safeTop=Math.min(28,height*.035);
 const widthBudget=Math.max(mix(912,966,blend),2*(430*u+Math.abs(v)*mix(422,695,blend)+13));
 const scale=Math.max(.04,Math.min((width-9)/widthBudget,
   (height-marginTop-marginBottom)/(back+front+18),
   (height-safeTop-marginBottom)/(cat+front+10)))*(1+.018*ms);
 const cx=width*.5;
 const cy=Math.max(safeTop+cat*scale,marginTop+(height-marginTop-marginBottom)*.5+(back-front)*scale*.5);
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
  camera.position.set(2600*c*v,-2600*c*u,2600*s);
  camera.lookAt(0,0,0);
  camera.left=-cx/scale;camera.right=(width-cx)/scale;
  camera.top=cy/scale;camera.bottom=(cy-height)/scale;
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 }
 return {xy,point,apply,scale,yaw,elevation,ndc:(x,y)=>[(x-left)*2/width-1,1-(y-top)*2/height]};
}
