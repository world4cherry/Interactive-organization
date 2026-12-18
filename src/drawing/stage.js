import {kit} from '../kit.js';
import {projectDesk,deskHeight} from '../camera.js';
import {pencilMaker} from '../pencil.js';
import {batchSolid} from '../toyShapes.js';
import {outline} from './footprint.js';
import {anchor} from '../manipulation/rod.js';
import {worktop} from './surface.js';
import {buildRoom} from './room.js';
import {createCinema,gameView} from './cinema.js';

const rad=Math.PI/180;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const world=p=>[p.x-450,255-p.y];
const zPaper=1.25;

// projectDesk owns the axes and inverse transform. Fit its virtual viewport
// to the workbench canvas independently of the lab's full-screen toolbars.
export function deskView(rect,elevation){
 const {width:w,height:h,left=0,top=0}=rect;
 const dy=255*Math.sin(elevation*rad);
 const s=Math.min((w-12)/925,Math.max(60,h-64)/(2*dy+122),1.68);
 const spec={width:Math.max(1,s*916+14),height:2500};
 const basis=projectDesk(spec,{elevation});
 const mid=basis.xy(450,255);
 const x=w*.5,y=h*.5+51*s;
 const view=projectDesk({...spec,left:left+x-mid[0],top:top+y-mid[1]},{elevation});
 return {...view,ndc:(px,py)=>[2*(px-left)/w-1,1-2*(py-top)/h],apply(camera){
  view.apply(camera);
  camera.left=-x/view.scale;camera.right=(w-x)/view.scale;
  camera.top=y/view.scale;camera.bottom=(y-h)/view.scale;
  camera.updateProjectionMatrix();
 }};
}
function nearest(poly,x,y){
 let best=Infinity,px=x,py=y,inside=false;
 for(let i=0;i<poly.length;i++){
  const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length],dx=c-a,dy=d-b;
  const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1));
  const u=a+t*dx,v=b+t*dy,gap=Math.hypot(x-u,y-v);
  if(gap<best){best=gap;px=u;py=v}
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
 }
 return inside?{x,y,gap:0}:{x:px,y:py,gap:best};
}

// Keep the original three finishes and the lab's pencil maker intact.
// The two new pencils use the same ferrule, wax and wood. Substitute only
// the blue enamel and pigment without changing any cached material.
const paints={sage:['#53b77c','#237750'],lilac:['#aa7add','#734295']};
function pencilSet(K){
 const create=pencilMaker(K,null);
 const blue=K.mat('#308bfa',.27,.05),core=K.mat('#2151bd',.47);
 return p=>{
  const paint=paints[p.model];
  if(!paint)return create(p);
  const model=create({...p,model:'blue'});
  model.traverse(o=>{
   if(o.material===blue)o.material=K.mat(paint[0],blue.roughness,blue.metalness);
   if(o.material===core)o.material=K.mat(paint[1],core.roughness,core.metalness);
  });
  return model;
 };
}

// The corner's radial normal is also the outward direction of the fall.
// In world coordinates, table y is up. A lifted release may already be
// well outside the edge; it should still start at the actual grip height.
function leaveDesk(T,e,p,t,surface,drop){
 const dx=p.x-e.prev.x,dy=e.prev.y-p.y;
 const x=p.x-surface.x,y=surface.y-p.y,r=surface.r??0;
 const ux=Math.abs(x)-surface.w/2+r,uy=Math.abs(y)-surface.h/2+r;
 const d=Math.hypot(Math.max(ux,0),Math.max(uy,0));
 const nx=Math.sign(x)*(d?Math.max(0,ux)/d:Number(ux>=uy));
 const ny=Math.sign(y)*(d?Math.max(0,uy)/d:Number(uy>ux));
 const gap=Math.max(0,r-d-Math.min(Math.max(ux,uy),0));
 const drift=clamp((dy*nx-dx*ny)/Math.max(1,Math.abs(dx*nx+dy*ny)),-.55,.55);
 const a=p.angle*rad,s=Math.sin(a),c=Math.cos(a);
 const axis=new T.Vector3(-ny*c-nx*s,nx*c-ny*s,0);
 const extension=Math.abs(axis.y)*p.w/2;
 const reach=extension+p.h/2+1;
 const lift=Math.max(0,e.model.position.z-p.h/2-zPaper,drop?.height??0);
 return {at:t,nx,ny,drift,gap,reach,axis,lift,tilt:Math.atan2(18*Math.abs(axis.y),reach)};
}

// Do not fade a shared kit material. Reuse the private copies on a replay.
function fade(e,opacity){
 if(!e.fading&&opacity===1)return;
 if(!e.fading){
  e.fading=[];
  e.model.traverse(o=>{
   if(!o.isMesh)return;
   const soft=o.material.clone();soft.transparent=true;
   e.fading.push({o,original:o.material,soft,shadow:o.castShadow});
  });
 }
 for(const {o,original,soft,shadow} of e.fading){
  soft.opacity=opacity;
  o.material=opacity<1?soft:original;
  o.castShadow=opacity>.35&&shadow;
 }
}

function slideOff(T,e,p,t){
 const {at,nx,ny,drift,gap,reach,axis,lift,tilt}=e.fall;
 const u=clamp((t-at)/320);
 if(u>=1)return false;
 const travel=(Math.max(0,gap)+reach+60)*u*(.88+.12*u);
 const over=travel-gap;
 const free=clamp((over-reach)/60)**2;
 const angle=tilt*clamp(over/reach);
 // Support the inner half on the lip. The leading end descends first.
 // After the trailing end clears, let the whole body settle on the cloth.
 const pivot=clamp(over,0,reach)*Math.tan(angle);
 const z=(p.h/2+zPaper)/Math.cos(angle)-pivot;
 e.root.position.x+=(nx-ny*drift)*travel;
 e.root.position.y+=(ny+nx*drift)*travel;
 e.model.position.z=z+(p.h/2-41-z)*free+lift*(1-u*u)**2;
 e.model.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,angle*(1-free)));
 e.shadow.visible=false;
 fade(e,clamp((1-u)/.29));
 return true;
}

// Keep each rigid object, shadow and rolling phase keyed by stable id.
// Picking also runs in Node with a real camera, without a WebGL context.
export function makePencilLayer(K,scene,settings,obstacle){
 const {T}=K,entries=new Map(),factory=pencilSet(K);
 const caster=new T.Raycaster(),ndc=new T.Vector2(),fixed=[];
 obstacle?.traverse(o=>{if(o.isMesh&&!o.material.transparent)fixed.push(o)});
 obstacle?.updateWorldMatrix(true,true);
 function ensure(p){
  let e=entries.get(p.id);
  if(e)return e;
  const root=K.group(scene),model=factory(p);
  root.add(model);
  batchSolid(T,model);
  model.traverse(o=>{if(o.isMesh)o.userData.pencilId=p.id});
  const shadow=K.shade(root,0,0,1.6,p.w*.96,p.h*.78,10,8,.34);
  // kit.shade shares materials across equal footprints. Only opacity needs
  // to be private, the baked shadow map can stay shared.
  shadow.material=shadow.material.clone();
  e={root,model,shadow,roll:0,prev:null};
  entries.set(p.id,e);
  return e;
 }
 function position(e,p,rise=0,weight=1){
  e.root.position.set(...world(p),deskHeight);
  e.root.rotation.z=-(p.angle||0)*rad;
  e.model.position.z=p.h/2+zPaper+rise;
  e.model.rotation.set(e.roll*weight,0,0);
  const a=(p.angle||0)*rad;
  // The actual light casts onto both surfaces. The extra contact shade is
  // a flat decal and would hang in space if it extended beyond the edge.
  e.shadow.visible=Math.min(p.x,900-p.x)>Math.abs(Math.cos(a))*p.w/2+p.h/2&&
   Math.min(p.y,510-p.y)>Math.abs(Math.sin(a))*p.w/2+p.h/2;
  e.shadow.material.opacity=.34-.22*clamp(rise/70);
 }
 function stopFalls(){
  for(const e of entries.values())if(e.fall){
   e.fall=null;e.root.visible=false;fade(e,1);
  }
 }
 function falling(){
  for(const e of entries.values())if(e.fall)return true;
  return false;
 }
 function update(items,effect,still,drop,t=0,surface=worktop,hint=null){
  const held=effect?.id??(items.length===1?items[0].id:null);
  const landed=drop?.id??(items.length===1?items[0].id:null);
  for(const e of entries.values())e.root.visible=false;
  for(const p of items){
   const e=ensure(p),prev=e.prev;
   e.root.visible=true;
   const hand=held===p.id?effect:null;
   const down=!hand&&landed===p.id?drop:null;
   if(p.parked){
    if(!still&&!e.parked&&prev&&(effect||drop))e.fall=leaveDesk(T,e,p,t,surface,down);
    e.parked=true;
    position(e,p);
    e.root.visible=!!e.fall&&!still&&slideOff(T,e,p,t);
    continue;
   }
   if(e.parked){e.fall=null;e.parked=false;e.roll=0;fade(e,1)}
   const rolling=effect?.kind==='push'||(!hand&&effect?.kind==='turn');
   if(still||(!effect&&!down))e.roll=0;
   else if(rolling&&prev){
    const a=p.angle*rad;
    e.roll+=settings.roll*((p.y-prev.y)*Math.cos(a)-(p.x-prev.x)*Math.sin(a))/(p.h*.5);
   }
   position(e,p,(hand?.z??down?.height??0)+(down?.bounce??0),down?.weight??1);
   if(!still&&!effect&&!drop&&hint===p.id)e.model.rotation.x+=.25*Math.sin(t*.018);
   e.prev=p;
  }
  for(const e of entries.values())if(!e.root.visible){
   if(e.fall){e.fall=null;fade(e,1)}
   e.prev=null;e.roll=0;
  }
 }
 function hit(items,x,y,pad,view,camera){
  items=items.filter(p=>!p.parked);
  if(!items.length)return null;
  const candidates=[];
  for(const p of items){
   const e=ensure(p);
   // A pointerdown can precede the next animation frame after undo/reset.
   if(e.parked||!e.prev||e.prev.x!==p.x||e.prev.y!==p.y||e.prev.angle!==p.angle){
    if(e.parked){e.fall=null;e.parked=false;fade(e,1)}
    e.roll=0;e.prev=p;position(e,p);
   }
   e.model.updateWorldMatrix(true,true);
   candidates.push(e.model);
  }
  caster.setFromCamera(ndc.set(...view.ndc(x,y)),camera);
  const pick=caster.intersectObjects(candidates,true)[0];
  const stop=caster.intersectObjects(fixed,false)[0];
  if(stop&&(!pick||stop.distance<pick.distance))return null;
  let p,a;
  if(pick){
   p=items.find(q=>q.id===pick.object.userData.pencilId);
   a={x:pick.point.x+450,y:255-pick.point.y};
  }else{
   let best=Infinity;
   for(const q of items){
    const z=entries.get(q.id).model.position.z;
    const close=nearest(outline(q).map(v=>view.xy(v.x,v.y,z)),x,y);
    if(close.gap>settings.padding*(pad>5?1:.5)||close.gap>best)continue;
    if(close.gap===best&&q.id>p.id)continue;
    p=q;best=close.gap;a=view.point(close.x,close.y,z);
   }
  }
  if(!p)return null;
  const c=Math.cos(p.angle*rad),s=Math.sin(p.angle*rad),dx=a.x-p.x,dy=a.y-p.y;
  const u=clamp(.5+(c*dx+s*dy)/p.w);
  const v=clamp(2*(-s*dx+c*dy)/p.h,-1,1);
  return {...p,gesture:{kind:'grip',hit:{u,v}}};
 }
 return {update,hit,falling,stopFalls};
}

export function makeStage(canvas,initial,settings,{game=false}={}){
 const K=kit(),{T}=K,scene=new T.Scene();
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
 const room=buildRoom(K,scene,initial,{game});
 const camera=new T.OrthographicCamera(-1,1,1,-1,10,5000);
 const layer=makePencilLayer(K,scene,settings,room.block);
 const compose=game?createCinema():null;
 let view,rect,focus,elevation=69,shot=null,lastRender;
 function reframe(t,items,layout,story,reduced){
  shot=compose(rect,elevation,t,items,layout,story,reduced);
  view=gameView(rect,elevation,shot);view.apply(camera);
 }
 function resize(angle=elevation){
  elevation=angle;
  rect=canvas.getBoundingClientRect();
  if(game)reframe(...(lastRender??[0,[],initial,{},true]));
  else{view=deskView(rect,elevation);view.apply(camera)}
  renderer.setSize(Math.max(1,rect.width),Math.max(1,rect.height),false);
 }
 function xy(x,y,z=0){return view.xy(x,y,z)}
 function hit(items,x,y,pad){
  return layer.hit(items,x,y,pad,view,camera);
 }
 function render(t,items,layout,effect,joy,still,drop,story={}){
  if(!Array.isArray(items))items=[items]; // S2.0 single pencil
  room.paper.scale.set(layout.paper.w/300,layout.paper.h/216,1);
  if(game){
   lastRender=[t,items,layout,effect?{...story,ready:false}:story,still];
   reframe(...lastRender);
   room.perform(shot);
  }
  layer.update(items,effect,still,drop,t,layout.surface,game&&shot.phase==='edit'?story.hint:null);
  const p=items.find(q=>!q.parked&&q.id===(effect?.id??drop?.id??focus))??items.find(q=>!q.parked);
  if(game&&still){
   joy=shot.sealed?1:0;
   room.kitty.head.position.y=65;
   room.kitty.head.rotation.set(.19,0,0);
  }
  if(p){
   focus=p.id;
   room.kitty?.pose(t*.001,joy,clamp((p.x-450)/430,-1,1),clamp((255-p.y)/240,-1,1),still);
  }else room.kitty?.pose(t*.001,joy,0,0,still);
  renderer.render(scene,camera);
 }
 return {resize,xy,point:(...args)=>view.point(...args),hit,render,
  falling:layer.falling,stopFalls:layer.stopFalls,
  cinema:()=>shot?structuredClone(shot):null,animating:()=>!!shot?.animating,
  scale:()=>view.scale,rect:()=>rect,
  spot(p,u=.5,v=0){const a=anchor(p,u,v);return xy(a.x,a.y,p.h*.5+zPaper)}};
}
