import {kit,studio} from '../kit.js';
import {shelfView,centreX,centreY,edgeDistance,paddedDistance,clamp} from './projection.js';
import {bindings} from './bindings.js';
import {readingNook} from './room.js';
import {bookendAt} from './arrange.js';
import {arrangeView} from './arrangeView.js';
import {leanController,radians} from './lean.js';

const smooth=t=>{const k=clamp(t);return k*k*(3-2*k)};
export function shelfStage(canvas){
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
 Object.assign(sun.shadow.camera,{left:-900,right:900,top:805,bottom:-690,near:1,far:2400});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.mapSize.set(1536,1536);
 sun.shadow.normalBias=.66;sun.shadow.bias=-.00028;
 const fill=new T.DirectionalLight('#fff6ee',.63);
 fill.position.set(.65,-1,.7);
 const readingLight=new T.PointLight('#fff0a9',0,215,2);
 world.add(sun,fill,readingLight,new T.HemisphereLight('#fff6ef','#ffd7ad',.83));

 const {cat}=readingNook(K,world);
 const library=bindings(K,world),models=new Map();
 const ends=[library.bookend(-1),library.bookend(1)];
 const arrange=arrangeView(),lean=leanController();
 let parked=null;
 function parkedXY(){
  if(!parked)return null;
  const {body}=models.get(parked.id);
  const pt=body.position.clone().set(0,0,parked.depth/2).applyMatrix4(body.matrixWorld);
  return view.xy(pt.x+centreX,centreY-pt.y,pt.z);
 }
 const caster=new T.Raycaster(),uv=new T.Vector2();
 let rect,view,zoom=1,elevation=40,yaw=0;
 let shadows='';
 renderer.shadowMap.autoUpdate=false;
 function project(){
  view=shelfView(rect,elevation,zoom,yaw);
  view.apply(camera);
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
  const roots=new Map();
  for(const p of items){
   const m=models.get(p.id);
   if(m)roots.set(m.body,p);
  }
  uv.set(...view.ndc(x,y));caster.setFromCamera(uv,camera);
  for(const hit of caster.intersectObjects(Array.from(roots.keys()),true)){
   let obj=hit.object;
   while(obj&&!roots.has(obj))obj=obj.parent;
   if(obj)return roots.get(obj);
  }
  // The green bookends are handles for the original group-push solver.
  const row=items.filter(p=>!p.parked).sort((a,b)=>a.x-b.x);
  const handles=ends.map((node,i)=>{
   const side=i?1:-1,book=i?row.at(-1):row[0];
   return {node,book,side};
  });
  function handle({book,side}){return {...book,gesture:{kind:'press',side}}}
  for(const h of handles){
   if(caster.intersectObject(h.node,true).some(hit=>!hit.object.material.transparent))return handle(h);
  }
  let best=null,gap=Infinity;
  for(const p of items){
   const body=models.get(p.id)?.body;
   const dist=body?paddedDistance(view,p,body,x,y):edgeDistance(view,p,x,y);
   if(dist<=pad&&dist<gap){gap=dist;best=p}
  }
  for(const h of handles){
   const side=h.side;
   const cx=h.node.position.x+centreX+side*12;
   const d=edgeDistance(view,{x:cx,y:218,w:24,h:176,depth:234},x,y);
   if(d<gap&&d<=pad){best=handle(h);gap=d}
  }
  return best;
 }
 function render(now,items,fx={}){
  const t=now*.001,id=fx.held,play=fx.progress!=null;
  const p=clamp(fx.progress??(fx.saved?1:0)),entry=clamp(fx.entry??1);
  const drift=play&&!fx.reduced?Math.sin(p*Math.PI)**2:0;
  // Keep the opening pose stable: a pointer can arrive on the first frame.
  // Dawn brightens the shelf without changing the input projection.
  sun.intensity=2.32*(fx.reduced?1:.82+.18*smooth(entry));
  const nextZoom=1+.024*drift;
  const nextAngle=40-5.5*drift;
  const nextYaw=-13.5*Math.sin(2*Math.PI*p)*drift;
  if(zoom!==nextZoom||elevation!==nextAngle||yaw!==nextYaw){
   zoom=nextZoom;elevation=nextAngle;yaw=nextYaw;project();
  }
  const sweep=-490+980*clamp((p-.19)/.64);
  const lit=play&&!fx.reduced?smooth((p-.18)/.1)*smooth((.84-p)/.1):0;
  readingLight.position.set(sweep,-130,206);
  readingLight.intensity=lit*21200;
  const motion=arrange(now,items,fx);
  const angles=lean.sample(now,items,fx);
  parked=items.find(a=>a.parked&&a.id!==id)??null;
  for(const a of items){
   if(!models.has(a.id))models.set(a.id,library.volume(a));
   const m=models.get(a.id),held=id===a.id;
   const suggest=fx.hint===a.id&&!id;
   const wave=suggest&&!fx.reduced?Math.sin(t*6.4):0;
   const drop=fx.drop?.id===a.id&&!fx.reduced?clamp((now-fx.drop.at)/295):1;
   const settle=Math.sin(drop*2*Math.PI)*(1-drop)**2;
   const dist=a.x-centreX-sweep;
   const gleam=lit*Math.exp(-((dist/80)**2))*.12;
   const twinkle=lit*Math.exp(-(((dist+60)/68)**2));
   const glow=held?.14:suggest?.18+wave*.06:0;
   const pose=motion.poses.get(a.id);
   // A hint nudges the binding towards the player without tipping it into
   // the adjacent spine. The lean angle is owned by the contact model.
   const shift=pose.free?0:-5*settle-3*wave;
   m.draw(pose,pose.lift,shift,angles[a.id]*radians,gleam+glow,twinkle);
  }
  const standing=items.filter(b=>!b.parked);
  const left=standing.reduce((a,b)=>a.x-a.w*.5<=b.x-b.w*.5?a:b);
  const right=standing.reduce((a,b)=>a.x+a.w*.5>=b.x+b.w*.5?a:b);
  const near=smooth((p-.02)/.38);
  for(const [i,a] of [left,right].entries()){
   const sign=i?1:-1;
   const edge=a.x+sign*a.w/2;
   const initial=motion.endX(bookendAt(a,sign).x,sign);
   ends[i].position.set(initial+(edge-initial)*near-centreX,centreY-(218+(a.y-218)*near),0);
  }
  const target=items.find(q=>q.id===(fx.held||fx.hint));
  const cheer=play?Math.sin(Math.PI*clamp((p-.54)/.4)):0;
  cat.pose(t,cheer,clamp(((target?.x??450)-450)/350,-1,1),.1,!!fx.reduced);
  cat.head.rotation.x+=.53;
  // The slow blink and gaze do not require a fresh depth pass. Redraw
  // the shadow map on changes to the rack and while a book is animated.
  const signature=items.map(a=>[a.x,a.y,angles[a.id]].join(',')).join('/')+';'+near+';'+(fx.hint??'')+';'+motion.active;
  renderer.shadowMap.needsUpdate=shadows!==signature||!!fx.hint||motion.active||play||now-(fx.drop?.at??-1000)<380;
  shadows=signature;
  renderer.render(world,camera);
 }
 const intent=target=>target.gesture;
 return {layout,parkedXY,setLean:lean.setLean,readLean:lean.readLean,xy:(x,y,z=0)=>view.xy(x,y,z),point:(x,y,z=0)=>view.point(x,y,z),hit,intent,render};
}
