import {kit,studio} from '../kit.js';
import {centreX,centreY,edgeDistance,nearestOnBook,paddedGrip,clamp} from '../shelf/projection.js';
import {readingBooks} from './viewBooks.js';
import {readingRoom} from './viewRoom.js';
import {readingView,cameraTrack,smooth,outerBooks,mix} from './viewCamera.js';
import {movingBooks} from './viewMotion.js';
import {bookBox} from './physicsShape.js';

function landingMark(K,world){
 const {T,group,mesh}=K,g=group(world);
 const mat=new T.MeshBasicMaterial({color:'#fffbbe',transparent:true,opacity:.94,depthWrite:false});
 const tint=mat.clone();tint.opacity=.19;
 const tile=(x,y,w,h,m)=>{
  const shape=mesh(g,new T.PlaneGeometry(w,h),m,x,y,0);
  shape.castShadow=shape.receiveShadow=false;
 };
 tile(0,0,1,1,tint);
 for(const s of [-1,1]){
  tile(s*.5,0,.024,1,mat);tile(0,s*.5,1,.022,mat);
 }
 return (pose,hand)=>{
  g.visible=!!pose;
  if(!pose)return;
  const seat={...pose,...(hand.target||{})};
  const ok=hand.valid!==false&&!!hand.target,pending=hand.pending;
  mat.color.set(ok?'#fffaaf':pending?'#ffe8aa':'#c13e28');
  tint.color.set(ok?'#82ffb1':pending?'#ffbf6a':'#fe5f44');
  g.position.set(seat.x-centreX,centreY-seat.y,(ok?seat.z:(seat.y>498?-72:0))+1.6);
  g.scale.set(bookBox(seat).halfX*2+8,seat.h+6,1);
 };
}

export function readingStage(canvas,{localGrip=false}={}){
 const K=kit(),{T}=K;
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const world=new T.Scene();
 world.background=new T.Color('#fce3bf');
 world.environment=studio();
 world.environmentIntensity=.34;
 const camera=new T.OrthographicCamera(-1,1,1,-1,5,5200);
 const sun=new T.DirectionalLight('#ffedce',2.32);
 sun.position.set(-608,-368,985);
 sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-995,right:995,top:850,bottom:-950,near:1,far:2400});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.mapSize.set(1536,1536);
 sun.shadow.normalBias=.66;sun.shadow.bias=-.00028;
 const fill=new T.DirectionalLight('#fff6ee',.63);
 fill.position.set(.65,-1,.7);
 const readingLight=new T.PointLight('#fff0a9',0,215,2);
 world.add(sun,fill,readingLight,new T.HemisphereLight('#fff6ef','#ffd7ad',.83));

 const {cat}=readingRoom(K,world);
 const {model,ends}=readingBooks(K,world);
 const mark=landingMark(K,world),track=cameraTrack(),motion=movingBooks();
 const caster=new T.Raycaster(),uv=new T.Vector2();
 let rect,view,cam={wide:false,blend:0,moving:false},cinema=null,shadows='';
 let pieces=[],handles=[];
 renderer.shadowMap.autoUpdate=false;
 function project(){
  view=readingView(rect,cam.blend,cinema);view.apply(camera);
 }
 function getCamera(){
  return {...cam,elevation:view.elevation,yaw:view.yaw,scale:view.scale};
 }
 function layout(){
  rect=canvas.getBoundingClientRect();
  const {width:w,height:h}=rect;
  const pixelRatio=Math.min(devicePixelRatio,2.4,Math.sqrt(2600000/Math.max(1,w*h)));
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w,h,false);
  project();
 }
 layout();

 function hit(items,x,y,pad=10){
  const roots=new Map(items.map(b=>[model(b).body,b]));
  const grips=handles.filter(h=>h.book).map(h=>({
   ...h,target:{...h.book,gesture:{kind:'press',side:h.side}}
  }));
  for(const h of grips)roots.set(h.node,h.target);
  uv.set(...view.ndc(x,y));caster.setFromCamera(uv,camera);
  for(const hit of caster.intersectObjects(Array.from(roots.keys()),true)){
   if(hit.object.material.transparent)continue;
   let obj=hit.object;
   while(obj&&!roots.has(obj))obj=obj.parent;
   if(obj){
    const b=roots.get(obj);
    if(!localGrip||b.gesture)return b;
    const pose=pieces.find(q=>q.id===b.id)??b;
    const box=bookBox(pose),dx=hit.point.x+centreX-box.x,dz=hit.point.z-box.z;
    const v=clamp(.5+(box.s*dx+box.c*dz)/pose.depth);
    const u=Math.max(-1,Math.min(1,(box.c*dx-box.s*dz)/box.u));
    return {...b,gesture:{kind:'grip',hit:{u,v}}};
   }
  }
  if(!pad)return null;
  let best=null,gap=Infinity,nearest;
  for(const p of items){
   const near=nearestOnBook(view,p,model(p).body,x,y);
   if(near.distance<=pad&&near.distance<gap){gap=near.distance;best=p;nearest=near}
  }
  for(const h of grips){
   const cx=h.node.position.x+centreX+h.side*12;
   const d=edgeDistance(view,{x:cx,y:centreY-h.node.position.y,w:24,h:176,depth:234},x,y);
   if(d<gap&&d<=pad){best=h.target;gap=d}
  }
  if(!localGrip||!best||best.gesture)return best;
  const hit=paddedGrip(view,best,model(best).body,nearest);
  return {...best,gesture:{kind:'grip',hit}};
 }
 function center(id){
  const b=pieces.find(p=>p.id===id);
  if(!b)return null;
  const box=bookBox(b),ideal=view.xy(b.x,b.y,box.z);
  // Prefer the optical centre. If another row covers it, try other points
  // on the actual rotated solid before reporting a fully hidden book.
  const visible=pt=>{
   const match=hit(pieces,...pt,0);
   return match?.id===id&&match.gesture?.kind!=='press';
  };
  if(localGrip){
   const face=view.xy(b.x,b.y+b.h*.5,box.z);
   if(visible(face))return face;
  }
  if(visible(ideal))return ideal;
  for(const dz of [.4,-.4,.83,-.83,.96,-.96]){
   for(const side of [0,.68,-.68])for(const y of [0,-.84,.84]){
    const x=box.u*side,z=box.v*dz;
    const pt=view.xy(b.x+box.c*x+box.s*z,b.y+y*b.h/2,box.z+box.c*z-box.s*x);
    if(visible(pt))return pt;
   }
  }
  return null;
 }
 function render(now,items,fx={}){
  const t=now*.001,id=fx.held,play=fx.progress!=null;
  const hand=!fx.physics&&fx.gesture?.kind==='carry'?fx.gesture:null;
  const p=clamp(fx.progress??(fx.saved?1:0)),entry=clamp(fx.entry??1);
  sun.intensity=2.32*(fx.reduced?1:.82+.18*smooth(entry));
  const wide=fx.wide??items.some(a=>a.zone==='desk');
  const next=track(now,wide,!!id,fx.reduced);
  const shot=play&&!fx.reduced?p:null;
  const changed=next.blend!==cam.blend||shot!==cinema;
  cam=next;cinema=shot;
  if(changed)project();

  const sweep=-490+980*clamp((p-.19)/.64);
  const lit=play&&!fx.reduced?smooth((p-.18)/.1)*smooth((.84-p)/.1):0;
  readingLight.position.set(sweep,-130,206);readingLight.intensity=lit*21200;
  pieces=motion(now,items,fx);
  const carry=hand&&pieces.find(b=>b.id===hand.id);
  mark(carry,hand);
  for(const b of pieces){
   const suggest=fx.hint===b.id&&!id,held=id===b.id;
   const dist=b.x-centreX-sweep;
   const wave=suggest&&!fx.reduced?Math.sin(t*6.4):0;
   const glow=held?.125:suggest?.16+wave*.07:fx.selected===b.id?.085:0;
   const gleam=lit*Math.exp(-((dist/80)**2))*.15;
   const twinkle=lit*Math.exp(-(((dist+55)/71)**2));
   const age=now-(fx.drop?.at??-1000);
   const drop=!fx.reduced&&b.id===fx.drop?.id?Math.sin(Math.PI*clamp(age/265))*.1:0;
   const aligned=fx.neat?.includes(b.id)?fx.pulse:0;
   model(b).draw(b,glow+gleam+drop+.1*aligned,Math.max(twinkle,.7*aligned));
  }
  handles=outerBooks(items,hand?.id);
  const near=smooth((p-.02)/.38);
  handles.forEach((h,i)=>{
   const node=h.node=ends[i];
   const press=fx.gesture?.kind==='press'&&fx.gesture.side===h.side;
   const x=press?fx.gesture.x:mix(h.initial,h.edge,near);
   node.position.set(x-centreX,centreY-mix(218,h.book?.y??218,near),0);
  });
  const target=pieces.find(q=>q.id===(fx.held||fx.hint));
  const cheer=play?Math.sin(Math.PI*clamp((p-.54)/.4)):(fx.cheer??0);
  cat.pose(t,cheer,clamp(((target?.x??450)-450)/350,-1,1),.1,!!fx.reduced);
  cat.head.rotation.x+=.53-.19*cam.blend;
  const signature=pieces.map(a=>[a.x,a.y,a.z,a.angle].join(',')).join('/')+';'+near;
  renderer.shadowMap.needsUpdate=shadows!==signature||play||!!fx.gesture;
  shadows=signature;
  renderer.render(world,camera);
 }
 const intent=target=>target.gesture;
 return {layout,xy:(x,y,z=0)=>view.xy(x,y,z),point:(x,y,z=0)=>view.point(x,y,z),hit,intent,render,center,getCamera};
}
