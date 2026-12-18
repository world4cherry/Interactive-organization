import {kit,studio,timber} from './kit.js';
import {apricot} from './cat.js';
import {batchSolid,toyShapes} from './toyShapes.js';
import {bookAssets} from './bookAssets.js';
import {pencilMaker} from './pencil.js';
import {makeCup,makeCushion} from './materials.js';
import {deskPad} from './pad.js';
import {decor} from './props.js';
import {cameraSettings,deskHeight,projectDesk,readDepth,silhouette} from './camera.js';
import {serviceTray,marker} from './tray.js';
const clamp=(x,min=-1,max=1)=>Math.min(max,Math.max(min,x));
function caseModel(K,g,a){
 const {T,box,group,ball,mesh}=K;
 const colors=['#f47659','#4bbfb0','#ffbb33','#8575cf'];
 const p=group(g),col=colors[a.index];
 box(p,0,0,13,89,a.h,26,19,col,.43);
 box(p,0,-1,22,87,a.h-3,9,16,'#e9a136',.34,.35);
 box(p,0,0,29,88,a.h-2,16,18,col);
 box(p,0,6,36,78,a.h-22,6,14,col);
 for(const sign of [-1,1]){
  for(let i=0;i<3;i++)box(p,0,sign*(77+i*7),39,57-i*8,2.5,2,1,'#ffe6be');
  ball(p,sign*18,-13,41,3.2,4,2,'#562e28');
  ball(p,sign*23,-18,40,5,2,1,'#ffb498');
 }
 K.tube(p,[[-5,-18,41],[0,-21,41],[5,-18,41]],1.6,'#532b29');
 for(let i=0;i<6;i++)ball(p,Math.sin(i*1.047)*13,25+Math.cos(i*1.047)*13,42,7,11,3,'#fff4d8').rotation.z=-i*1.047;
 ball(p,0,25,46,9,9,4,'#ffa214');
 mesh(p,new T.TorusGeometry(9,3,9,24),'#feca57',18,-104,40,.2,.5);
 return p;
}
export function table(canvas){
 const K=kit(),{T,group,box,mesh,shade}=K,world=new T.Scene();
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 world.environment=studio();world.environmentIntensity=.39;
 const ground=mesh(world,new T.PlaneGeometry(7200,7200),timber(K));ground.castShadow=false;
 const light=new T.DirectionalLight('#fff0de',2.24);
 light.position.set(-475,530,882);light.castShadow=true;Object.assign(light.shadow.camera,{left:-795,right:795,top:795,bottom:-795,near:1,far:2400});light.shadow.camera.updateProjectionMatrix();
 light.shadow.mapSize.set(1536,1536);light.shadow.bias=-.00032;light.shadow.normalBias=.68;
 const fill=new T.DirectionalLight('#fff4e3',.76);fill.position.set(.4,-.5,1);
 world.add(light,fill,new T.HemisphereLight('#fff6f8','#fed7ad',.7));
 const camera=new T.OrthographicCamera(-1,1,1,-1,10,5000);

 const pad=group(world);deskPad(K,pad);
 const props=decor(K);
 const prop=(name,x,y,angle,size)=>{const p=props[name];world.add(p);p.position.set(x,y,0);p.scale.setScalar(size);p.rotation.z=angle};
 prop('plant',-572,216,.18,1.03);prop('notepad',575,162,-.31,1.03);prop('clip1',-306,314,-.45,.89);prop('clip2',271,285,.58,.86);
 prop('ruler',-511,-322,.68,1.07);prop('eraser',-365,-314,-.28,.92);
 prop('mug',532,-299,-.34,.92);
 const kitty=apricot(K,world);kitty.root.scale.setScalar(.83);kitty.root.position.set(18,241,13);
 let config=cameraSettings(),view;
 function layout(){
  const rect=canvas.parentElement.getBoundingClientRect(),w=rect.width,h=rect.height;
  view=projectDesk(rect,config);view.apply(camera);view.placeCat(kitty.root);
  const retreat=(69-view.elevation)/39;
  for(const name of ['plant','mug']){
   const o=props[name];o.visible=view.elevation>=38||Math.abs(config.yaw)<15;
   const x=name==='plant'?-572:532;
   o.position.x=x+Math.sign(x)*Math.max(0,retreat)*58;
  }
  const dpr=Math.min(devicePixelRatio,2.25,Math.sqrt(2400000/Math.max(1,w*h)));
  if(Math.abs(renderer.getPixelRatio()-dpr)>.001)renderer.setPixelRatio(dpr);
  if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr))renderer.setSize(w,h,false);
 }
 function setCamera(settings){config=cameraSettings(settings,config);layout();return {...config}}
 layout();
 const xy=(x,y,z=0)=>view.xy(x,y,z),point=(x,y,z=0)=>view.point(x,y,z);
 const caster=new T.Raycaster(),uv=new T.Vector2();
 function hit(ps,x,y,pad=0){
  let best=Infinity,choice;
  const roots=[],byObject=new Map();
  for(const p of ps){
   const m=model(p);
   if(!m.wrap.visible)continue;
   roots.push(m.root);byObject.set(m.root,p);
  }
  // Intersect the displayed geometry before testing padded areas.
  uv.set(...view.ndc(x,y));caster.setFromCamera(uv,camera);
  for(const hit of caster.intersectObjects(roots,true)){
   let obj=hit.object;
   while(obj&&!byObject.has(obj))obj=obj.parent;
   if(obj)return byObject.get(obj);
  }
  for(const p of ps){
   const gap=silhouette(view,p,x,y);
   const [a,b]=xy(p.x,p.y,readDepth(p));
   const dist=gap+Math.hypot(x-a,y-b)*1e-4-(p.z||0)*1e-6;
   if(gap<=pad&&dist<best){choice=p;best=dist}
  }
  return choice;
 }
 const assets=bookAssets(K,toyShapes(K)),pool=new Map(),pencils=pencilMaker(K,null);
 const base=group(world,0,0,deskHeight);
 const guideX=box(base,0,0,1,2.3,453,1,0,new T.MeshBasicMaterial({color:'#fff3b8'}));
 const guideY=box(base,0,0,1,838,2.3,1,0,guideX.material);
 const rail=group(base);
 box(rail,0,-16,.56,842,297,1.1,23,'#45aa95',.74);
 for(const side of [-1,1]){
  box(rail,side*430,-15,12,16,300,23,7,'#b75d32');box(rail,side*430,-15,23,16,298,9,5,'#f2ad5d');
  for(const y of [115,-145])K.ball(rail,side*430,y,29,4,4,2,'#ffe187',.28,.36);
  box(rail,0,-15+side*149,3,863,8,6,3,'#f1ba69');
 }
 for(let i=-20;i<=20;i++)box(rail,20*i,-187,1,2,i%5?8:16,1,0,'#d6f8df');
 batchSolid(T,rail);
 function model(p){
  const key=[p.id,p.w,p.h].join('-');
  if(!pool.has(key)){
   const wrap=group(base),type=p.type;
   const cloth=type==='cloth',cup=type==='cup';
   const flat=type==='tray'||type==='book';
   const shadow=shade(wrap,0,0,1.35,p.w*(cup?.68:flat?1:.90),p.h*(flat?1:.86),cup?65:cloth?39:12,12,.32);
   shadow.material=shadow.material.clone();
   const holder=group(wrap);
   let o;
   if(type==='tray')o={root:serviceTray(K,holder,p)};
   else if(cup)o=makeCup(K,holder,p,p.index);
   else if(cloth)o=makeCushion(K,holder,p,p.index);
   else{
    const root=type==='book'?assets.book(holder,p):type==='case'?caseModel(K,holder,p):pencils(p);
    if(type==='pencil')holder.add(root);
    batchSolid(T,root);o={root}
   }
   if(cup)shadow.position.x=-.13*p.w;
   const showTarget=marker(K,wrap,p);
   pool.set(key,{...o,wrap,holder,shadow,showTarget,raise:0,drop:null,load:0,x:p.x,y:p.y,grab:0,press:0,nx:0,ny:0,dx:0,dy:0,gx:0,gy:0});
  }
  return pool.get(key);
 }
 let last=-1,focusX=0,focusY=0,pickup=null;
 // Track one absolute bottom for a carried subtree. The candidate support
 // can change under the cursor without making the held group bob or split.
 function carryRise(ps,hand,carried,dt){
  if(hand?.mode!=='lift'){pickup=null;return 0}
  const z=ps.find(p=>p.id===hand.id)?.z||0;
  const target=hand.view.hover??(z+(hand.view.raise||0));
  if(pickup?.hand!==hand)pickup={hand,bottom:hand.source?.z??z};
  pickup.bottom+=(target-pickup.bottom)*(1-Math.exp(-dt/35));
  let minimum=z;
  for(const p of ps)if(carried.has(p.id)){
   for(const b of ps)if(!carried.has(b.id)&&Math.abs(b.x-p.x)<(p.w+b.w)/2&&Math.abs(b.y-p.y)<(p.h+b.h)/2){
    minimum=Math.max(minimum,(b.z||0)+(b.depth||0)-(p.z||0)+z);
   }
  }
  pickup.bottom=Math.max(minimum,pickup.bottom);
  return pickup.bottom-z;
 }
 function render(now,ps,hand,settings,landing,speed=1){
  const dt=Math.min(70,Math.max(1,now-last))*speed;last=now;
  const k=1-Math.exp(-dt/36);
  guideX.visible=guideY.visible=false;
  const guides=hand?.view.guides||[];
  for(const g of guides){
   if(g.axis==='x'){guideX.visible=true;guideX.position.x=g.value-450}
   else{guideY.visible=true;guideY.position.y=255-g.value}
  }
  rail.visible=!!ps[0].rail;
  for(const m of pool.values())m.wrap.visible=false;
  const held=hand?.id,rel=Math.min(1,Math.max(0,(now-landing.at)*landing.speed/(landing.settle??settings.settle)));
  const fall=Math.min(1,rel/.65);
  const impulse=Math.sin(Math.PI*Math.min(1,rel*1.6))*(1-rel);
  const lifting=hand?.mode==='lift',carried=new Set(lifting?(hand.view.carried??[held]):[]);
  const rise=carryRise(ps,hand,carried,dt);
  const loads=new Map();
  for(const p of ps)if(p.type==='cloth'){
   const m=model(p);
   const top=ps.find(b=>b.support===p.id&&(!carried.has(b.id)||carried.has(p.id)));
   m.load+=((top?1:0)-m.load)*(1-Math.exp(-dt/(settings.settle*.27)));
   if(top){m.loadX=2*(top.x-p.x)/p.w;m.loadY=2*(p.y-top.y)/p.h}
   loads.set(p.id,m.load*settings.soft*.01);
  }
  for(const p of ps){
   const m=model(p);m.wrap.visible=true;
   const target=p.id===held,active=target?1:0;
   const swapped=target&&hand.mode==='swap'&&!hand.view.valid;
   const x=swapped?hand.point.x-hand.ox:p.x,y=swapped?hand.point.y-hand.oy:p.y;
   const status=hand?.view.contacts.find(v=>v.a===p.id||v.b===p.id);
   const isSoft=p.type==='cloth',pencil=p.type==='pencil';
   const moving=carried.has(p.id);
   if(target){
    m.gx=clamp(hand.ox*2/p.w);m.gy=clamp(-hand.oy*2/p.h);
    focusX=clamp((x-450)/320);focusY=clamp((240-y)/230);
   }
   if(status){const dir=status.a===p.id?1:-1;m.nx=status.nx*dir;m.ny=-status.ny*dir}
   const rate=1-Math.exp(-dt/(status?54:settings.settle*.38));
   m.press+=((status?Math.min(1,status.pressure+.34):0)-m.press)*rate;
   if(m.press<.001)m.press=0;
   const land=p.id===landing.id?impulse:0;
   m.grab+=((moving&&target?1:0)-m.grab)*(target?k:1-Math.exp(-dt/(settings.settle*.22)));
   if(m.grab<.001)m.grab=0;
   m.dx+=(clamp((x-m.x)/dt)-m.dx)*k;m.dy+=(clamp((m.y-y)/dt)-m.dy)*k;
   m.x=x;m.y=y;
   if(moving){
    m.drop=null;m.heldBy=held;
    m.raise=rise;
   }else{
    if(m.heldBy){
     m.drop=landing.id===m.heldBy?{from:m.raise,at:landing.at,follower:p.id!==m.heldBy}:null;m.heldBy=null;
    }
    if(m.drop&&m.drop.at!==landing.at)m.drop=null;
    m.raise=m.drop?m.drop.from*(1-fall*fall)*(1-fall**3):0;
    if(rel===1)m.drop=null;
   }
   m.showTarget(lifting&&target,hand?.view.valid);
   const sink=(loads.get(p.support)||0)*.18*(p.depth||0);
   m.wrap.position.set(x-450,255-y,(p.z||0)-sink);
   m.holder.position.z=m.raise+land*(pencil?3:.4)+(p.rail?1.2:0);
   const shadowGap=(moving&&!target)||m.drop?.follower?0:m.raise;
   m.shadow.material.opacity=.34-.20*clamp(shadowGap/64,0,1);
   m.shadow.position.z=(p.z?1.1:1.35)+m.raise-shadowGap;
   if(pencil){
    // Roll about the centre of the shaft, preserving its height above the mat.
    m.root.position.z=p.h*.5;
    m.root.rotation.x=(y-ps.find(v=>v.type==='pencil').h-270)/(p.h*.5)+land*.21;
   }
   m.update?.({load:m.load,loadX:m.loadX,loadY:m.loadY,grab:m.grab,press:m.press,nx:m.nx,ny:m.ny,gx:m.gx,gy:m.gy,dx:m.dx,dy:m.dy,soft:settings.soft*.01,t:now*.001,land});
  }
  kitty.pose(now*.001,impulse,focusX,focusY,false);
  kitty.head.rotation.x+=(69-view.elevation)*Math.PI/180*.74;
  renderer.render(world,camera)
 }
 return {layout,xy,point,hit,render,readDepth,setCamera,getCamera:()=>({...config}),scale:()=>view.scale}
}
