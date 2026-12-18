import {projectDesk} from '../camera.js';
import {depth} from '../geometry/convex.js';
import {footprint} from './footprint.js';
import {anchor} from '../manipulation/rod.js';

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>(t=clamp(t),t*t*(3-2*t));
const pulse=t=>t<=0||t>=1?0:Math.sin(Math.PI*t)**2;
const keys=['tl','t','tr','l','c','r','bl','b','br'];
const corners=['tl','tr','br','bl'];

// Use the same convex profiles as the rules. Surface cells describe which
// parts of the illustration can move, never whether a work can be saved.
export function composition(items,paper){
 const {x,y,w,h}=paper;
 const cells=keys.map((key,i)=>{
  const u=i%3-1,v=Math.floor(i/3)-1;
  return {key,x:x+u*w*.375,y:y+v*h*.375,w:u?w*.25:w*.5,h:v?h*.25:h*.5};
 });
 const held=new Set(),coveredIds=[],ferrules=[];
 const b={left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
 let mx=0,my=0,n=0;
 for(const p of items){
  if(p.parked)continue;
  // The brass fitting sits 62 profile units from the eraser end. Temporal
  // order follows the actual positions, never the order of pencil ids.
  ferrules.push({id:p.id,...anchor(p,62*p.h/(55.8*p.w)),z:p.h+2});
  const shapes=footprint(p);
  for(const shape of shapes)for(const v of shape){
   b.left=Math.min(b.left,v.x);b.right=Math.max(b.right,v.x);
   b.top=Math.min(b.top,v.y);b.bottom=Math.max(b.bottom,v.y);
  }
  mx+=p.x;my+=p.y;n++;
  if(depth(shapes,paper)<=1e-5)continue;
  coveredIds.push(p.id);
  for(const c of cells)if(!held.has(c.key)&&depth(shapes,c)>1e-5)held.add(c.key);
 }
 const focus={x:mix((b.left+b.right)/2,n?mx/n:x,.24),y:mix((b.top+b.bottom)/2,n?my/n:y,.24)};
 ferrules.sort((a,b)=>a.x-b.x+.18*(a.y-b.y));
 return {bounds:b,target:focus,coveredIds,ferrules,
  heldCells:keys.filter(k=>held.has(k)),heldCorners:corners.filter(k=>held.has(k))};
}

// Orthographic framing leaves the top corners for the HUD and the centre
// for Apricot. In watch mode use the free margins around the actual drawing.
function frame(rect,elevation,art,blend){
 const {width:w,height:h}=rect;
 const short=h<510&&w>h,portrait=w<h&&w<700;
 const top=short?48:70,bottom=short?48:portrait?120:80;
 const angle=elevation*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
 const back=255*s,front=255*s+42*c,ears=403*s+68*c;
 const margin=portrait?7:short?15:Math.min(w*.056,88);
 const base=Math.max(.05,Math.min((w-margin*2)/900,(h-top-bottom)/(back+front),(h-bottom-10)/(ears+front)));
 const cy0=(Math.max(top+back*base,10+ears*base)+h-bottom-front*base)/2;
 const {bounds:b,target}=art;
 const near=Math.max(120,(b.bottom-255)*s)+24,skip=short?38:60;
 const size=Math.min(base*1.46,(w-margin*2)/(b.right-b.left+48),(h-10-skip)/(ears+near));
 const cx1=clamp(w/2+(450-target.x)*size,margin+(450-b.left)*size,w-margin-(b.right-450)*size);
 const cy1=clamp(h/2+(287-target.y)*s*size,10+ears*size,h-skip-near*size);
 const scale=mix(base,size,blend),cx=mix(w/2,cx1,blend),cy=mix(cy0,cy1,blend);
 return {scale,cx,cy,zoom:scale/base,
  focus:{x:450+(w/2-cx)/scale,y:255+(cy0-cy)/(scale*s)}};
}

// Apply the same affine transform to rendering, picking, anchors and hints.
// projectDesk remains responsible for all three camera bases, including 90°.
export function gameView(rect,elevation,{cx,cy,scale}){
 const {left=0,top=0,width:w,height:h}=rect;
 const basis=projectDesk({width:930,height:2500},{elevation});
 const [mx,my]=basis.xy(450,255),factor=scale/basis.scale;
 return {...basis,scale,
  xy(x,y,z=0){
   const [u,v]=basis.xy(x,y,z);
   return [left+cx+(u-mx)*factor,top+cy+(v-my)*factor];
  },
  point(x,y,z=0){return basis.point(mx+(x-left-cx)/factor,my+(y-top-cy)/factor,z)},
  ndc:(x,y)=>[2*(x-left)/w-1,1-2*(y-top)/h],
  apply(camera){
   basis.apply(camera);
   camera.left=-cx/scale;camera.right=(w-cx)/scale;
   camera.top=cy/scale;camera.bottom=(cy-h)/scale;
   camera.updateProjectionMatrix();
  }
 };
}

export function createCinema(){
 let signature,art,previous,finish=-Infinity;
 const released={};
 return function evaluate(rect,elevation,t,items,layout,story={},reduced=false){
  const {paper}=layout,phase=story.phase??'edit';
  const progress=phase==='watch'&&Number.isFinite(story.progress)?clamp(story.progress):null;
  const key=[paper.x,paper.y,paper.w,paper.h,...items.flatMap(p=>[p.id,p.x,p.y,p.angle,p.w,p.h,!!p.parked])].join('/');
  if(key!==signature){art=composition(items,paper);signature=key}
  const ready=!!story.ready&&!art.coveredIds.length&&!items.some(p=>p.parked);
  const entry=phase==='edit'&&!reduced?clamp(story.entry??1):1;
  const live=!reduced&&phase==='edit'&&previous?.phase==='edit'&&entry>0;
  if(!live)finish=-Infinity;
  else if(ready&&!previous.ready)finish=t;
  if(!ready)finish=-Infinity;
  const watching=progress!==null&&!reduced;
  const blend=watching?smooth(progress/.4)*smooth((1-progress)/.3):0;
  const wave=watching?progress:t-finish<680?clamp((t-finish)/680):0;
  const glow=(watching||t-finish<680)&&art.heldCells.length<9?pulse(wave):0;
  const highlights=ready&&watching?art.ferrules.map((p,i,list)=>{
   const midpoint=.24+.52*(i+.5)/list.length;
   return {...p,strength:pulse((progress-midpoint)/.186+.5)};
  }).filter(p=>p.strength>.001):[];
  let animating=watching&&progress<1||t-finish<680||entry<1;
  const values={};
  for(const [i,k] of corners.entries()){
   const held=art.heldCorners.includes(k);
   if(!live||held)released[k]=-Infinity;
   else if(previous.heldCorners.includes(k))released[k]=t;
   const age=t-released[k];
   const lift=watching?pulse((progress-.065*i)/.55):age<460?pulse(age/460):0;
   if(age<460)animating=true;
   values[k]=held?0:1-.92*lift;
  }
  previous={...art,...frame(rect,elevation,art,blend),phase,progress,reduced,ready,entry,highlights,
   corners:values,glow,wave,animating:animating||(!reduced&&phase==='edit'&&!!story.hint),
   sealed:ready&&(phase==='saved'||phase==='home'&&!!story.saved)};
  return previous;
 };
}
