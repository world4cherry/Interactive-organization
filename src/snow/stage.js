import * as T from 'three';
import {studio} from '../kit.js';
import {loadKit,reindeer} from './assets.js';
import {makeBox,radial} from './box.js';
import {createToy,variantFor} from './models.js';
import {renderThumbnails} from './thumbnails.js';
import {createRail} from './rail.js';
import {TRACK,PREFABS,PARK} from './spec.js';
import {paintNight,snowflakes} from './landscape.js';
const tau=Math.PI*2;
const mix=(a,b,k)=>a+(b-a)*k;
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const vector=new T.Vector3();
function glints(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
 const c=canvas.getContext('2d');
 c.translate(64,64);
 const halo=c.createRadialGradient(0,0,0,0,0,64);
 halo.addColorStop(0,'#ffd664');halo.addColorStop(1,'#ffc12b00');
 c.fillStyle=halo;c.fillRect(-64,-64,128,128);
 c.fillStyle='#fffcda';c.strokeStyle='#ffb133';c.lineWidth=3;c.beginPath();c.moveTo(0,-53);
 for(let i=0;i<4;i++){c.quadraticCurveTo(4,-4,53,0);c.rotate(Math.PI*.5)}
 c.stroke();c.fill();
 const material=new T.SpriteMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
 return ()=>{
   const o=new T.Sprite(material);o.visible=false;return o;
 };
}
export async function makeStage(canvas,{theme='night',editor=false}={}){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-7,7,7,-7,.1,80);
 scene.environment=studio();scene.environmentIntensity=.27;
 const sky=new T.HemisphereLight(0xc9deff,0xffccb9,1.24);
 const sun=new T.DirectionalLight(0xffe6c7,1.84);
 sun.position.set(6,10,5);sun.castShadow=true;
 const sz=innerWidth<640?1024:1536;
 sun.shadow.mapSize.set(sz,sz);sun.shadow.normalBias=.017;sun.shadow.bias=-.0002;
 Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:35});
 const blue=new T.DirectionalLight(0x87baff,.93);blue.position.set(-4,5,-7);
 scene.add(sky,sun,blue);
 const kit=await loadKit(),rail=createRail();
 const shadow=radial([[0,1],[.53,.85],[.76,.52],[.91,.17],[1,0]]);
 const soft=radial([[0,1],[.42,.71],[.72,.42],[1,0]]);
 const box=makeBox(kit,shadow);
 scene.add(box,rail.root);
 const toys=new Map(),targets=[],glint=glints(),pool=new Map();
 function build(item,kind,variant){
  const {w,h}=item;
  const node=kind==='deer'?reindeer(kit):createToy(kind,variant);
  const root=new T.Group();
  root.add(node);
  const shade=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x1b2049,depthWrite:false,map:soft,transparent:true}));
  const tight=['pine','snowman'].includes(kind);
  shade.position.y=.018;shade.scale.set(w*(tight?1.17:1.64),1,h*(tight?1.13:1.64));root.add(shade);
  const lamp=['station','cottage','pine'].includes(kind)?new T.Mesh(new T.PlaneGeometry(4,3).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xff9f32})):null;
  if(lamp){lamp.position.set(0,.012,h*.44);root.add(lamp)}
  const rect=editor&&item.shape==='box';
  const outline=new T.RingGeometry(editor?.905:.924,1,rect?4:72,1,rect?Math.PI/4:0).rotateX(-Math.PI/2);
  const ring=new T.Mesh(outline,new T.MeshBasicMaterial({transparent:true,opacity:.94,depthWrite:false}));
  const factor=rect?.75:item.shape==='ball'?.56:.68;
  ring.scale.set(w*factor,1,h*factor);ring.position.y=.16;
  root.add(ring);
  const stars=[glint(),glint(),glint()];root.add(...stars);
  return {kind,variant,root,node,shade,ring,lamp,stars};
 }
 // Retire copies by kind, never by id. This keeps undo, template changes
 // and repeated palette drops bounded by the peak simultaneous set.
 function take(item){
  const kind=item.kind??item.id,variant=variantFor(kind,item.id),key=kind+':'+variant;
  if(!pool.has(key))pool.set(key,[]);
  const rec=pool.get(key).pop()??build(item,kind,variant);
  return Object.assign(rec,{key,item,played:-2,lift:0,bounce:-1});
 }
 function reconcile(items){
  if(toys.size===items.length&&items.every(p=>toys.get(p.id)?.kind===(p.kind??p.id)))return;
  const active=new Map(items.map(p=>[p.id,p.kind??p.id]));
  for(const [id,rec] of toys)if(active.get(id)!==rec.kind){
    scene.remove(rec.root);toys.delete(id);
    pool.get(rec.key).push(rec);
  }
  targets.length=0;
  for(const p of items){
    if(!toys.has(p.id)){
      const rec=take(p);
      toys.set(p.id,rec);scene.add(rec.root);
      rec.node.traverse(n=>{if(n.isMesh)n.userData.owner=p.id});
    }
    targets.push(toys.get(p.id).node);
  }
 }
 let icons;
 function thumbnails(){
   if(!icons){
     const models={};
     for(const item of Object.values(PREFABS)){
       const rec=take({...item,id:item.kind});
       rec.node.userData.animate?.(0,0,true);
       const model=rec.node.clone();
       model.position.y=0;model.rotation.z=0;
       if(item.kind==='deer')model.rotation.y=.69;
       models[item.kind]=model;
       pool.get(rec.key).push(rec);
     }
     icons=renderThumbnails(renderer,scene.environment,models);
   }
   return icons;
 }
 const backdrop=canvas.parentElement.querySelector('#night');
 const ray=new T.Raycaster(),flakes=snowflakes(canvas.parentElement.querySelector('#snow'));
 let yaw=.14,elevation=42,target=42,width,height,scale,center,orbit=0;
 function setTheme(name){
   if(theme===name)return;
   theme=name;
   applyTheme();
   paintNight(backdrop,width,height,theme);
 }
 function applyTheme(){
   const polar=theme==='aurora';
   sky.color.set(polar?0xb1f6ed:0xc9deff);
   sun.color.set(polar?0xffe3db:0xffe6c7);
   blue.color.set(polar?0x72ecff:0x87baff);
   box.userData.setTheme(theme);
 }
 function frame(){
   const a=elevation*Math.PI/180,theta=yaw+orbit;
   const mobile=width<630,wide=height<510&&width>height;
   const top=editor?32:wide?28:mobile?112:69, bottom=editor?34:wide?67:mobile?141:121;
   const avail=Math.max(120,height-top-bottom);
   const sy=13.64*Math.sin(a)+2.18*Math.cos(a);
   scale=Math.min(Math.max(1,width-(mobile?9:46))/13.97,avail/sy);
   // Let the plinth occupy the full height on wide and short screens.
   center=top+avail*.5+(mobile?-.02*avail:0);
   const left=width/2/scale;
   Object.assign(camera,{left:-left,right:left,top:center/scale,bottom:(center-height)/scale});
   camera.position.set(Math.sin(theta)*Math.cos(a)*26,Math.sin(a)*26,Math.cos(theta)*Math.cos(a)*26);
   camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 function resize(){
   const rect=canvas.getBoundingClientRect();
   width=Math.max(1,rect.width);height=Math.max(1,rect.height);
   renderer.setPixelRatio(Math.min(devicePixelRatio,width<620?2.5:1.75,Math.sqrt(2900000/(width*height))));
   renderer.setSize(width,height,false);paintNight(backdrop,width,height,theme);
   flakes.resize(width,height);frame();
 }
 function xy(x,y,z=0,rect=canvas.getBoundingClientRect()){
   const v=vector.set(x,z,y).project(camera);
   return [rect.left+(v.x+1)*width/2,rect.top+(1-v.y)*height/2];
 }
 function point(x,y,z=0){
   const rect=canvas.getBoundingClientRect();
   const a=vector.set((x-rect.left)/width*2-1,1-(y-rect.top)/height*2,0).unproject(camera),v=ray.ray.direction;
   camera.getWorldDirection(v);
   const k=(z-a.y)/v.y;
   return {x:a.x+v.x*k,y:a.z+v.z*k};
 }
 function pick(x,y,touch){
   scene.updateMatrixWorld(true);
   const rect=canvas.getBoundingClientRect();
   ray.setFromCamera({x:2*(x-rect.left)/width-1,y:1-2*(y-rect.top)/height},camera);
   const hit=ray.intersectObjects(targets,true)[0];
   if(hit)return {id:hit.object.userData.owner,z:hit.point.y};
   let nearest=null,dist=Infinity;
   for(const {item:p,root} of toys.values()){
     const v=root.position;
     const z=p.depth*.44,[sx,sy]=xy(v.x,v.z,z,rect);
     const d=Math.hypot(sx-x,sy-y)-Math.min(p.w,p.h)*.38*scale;
     if(d<dist&&d<(touch?11:3)){nearest={id:p.id,z};dist=d}
   }
   return nearest;
 }
 function isRail(x,y){
   const p=point(x,y,.4);
   return Math.abs(Math.hypot(p.x,p.y)-TRACK)<.72;
 }
 function orbitBy(dx,dy){yaw-=dx*.009;target=clamp(target+dy*.18,31,77);elevation=target;frame()}
 function changeView(){target=target>56?42:70;yaw=.14;return target}
 function drop(id){if(toys.has(id))toys.get(id).bounce=0}
 function ring(id,time){if(toys.has(id))toys.get(id).played=time}
 function render({time,dt,items,hand,selected,blocked=[],invalid=[],reduce,running,angle=PARK,speed=0,hint=false,travel=0}){
   reconcile(items);
   if(typeof blocked[0]==='string')blocked=items.filter(p=>blocked.includes(p.id));
   orbit=running&&!reduce?.22*Math.sin(tau*travel):0;
   elevation=mix(elevation,target,reduce?1:Math.min(1,dt*10));frame();
   const cx=TRACK*Math.cos(angle),cz=TRACK*Math.sin(angle);
   const night=running&&!reduce?Math.min(1,Math.sin(Math.PI*travel)*4):0;
   sun.intensity=1.84-night*1.06;
   sky.intensity=1.24-night*.43;
   for(const p of items){
     const rec=toys.get(p.id),{root,node,shade,ring,lamp}=rec;
     const held=hand?.id===p.id,carry=held&&hand.view.effect.kind==='carry';
     const valid=(!held||hand.view.valid)&&!invalid.includes(p.id);
     const flagged=blocked.some(q=>q.id===p.id);
     const pulse=flagged&&hint&&!reduce?.5+.5*Math.sin(time*7):0;
     let rise=carry?.56:0;
     if(carry&&!valid){
       const obstruction=hand.view.effect.obstacle;
       rise=obstruction==='train'?1.55:1;
       for(const b of items){
         if(p.id!==b.id&&Math.hypot(p.x-b.x,p.y-b.y)<(Math.hypot(b.w,b.h)+Math.hypot(p.w,p.h))/2)
           rise=Math.max(rise,b.depth+.18);
       }
     }
     rec.lift=carry&&!valid?rise:mix(rec.lift,rise,reduce?1:Math.min(1,dt*22));
     if(rec.bounce>=0){rec.bounce+=dt;if(rec.bounce>=.34)rec.bounce=-1}
     const bounce=reduce||rec.bounce<0?0:Math.sin(Math.PI*rec.bounce/.34)**2*.09;
     root.position.set(p.x,0,p.y);
     root.rotation.y=-p.angle*Math.PI/180;
     node.position.y=rec.lift+bounce+pulse*.07+(held&&!carry?.04:0);
     node.rotation.z=.04*pulse*Math.sin(time*13);
     shade.material.opacity=.37-.22*Math.min(1,rec.lift);
     ring.renderOrder=valid?1:9;ring.material.depthTest=valid;
     ring.visible=!running&&(!valid||held||selected===p.id||(flagged&&hint));
     ring.material.color.set(!valid?0xe32741:editor&&selected===p.id?0x00a992:flagged?0xf59924:0x14b99a);
     ring.material.opacity=(editor||held)?.99:.69+.28*pulse;
     const age=time-rec.played;
     const accent=running&&!reduce&&age<1.15?Math.sin(age*Math.PI/1.15):0;
     const intensity=running?Math.max(accent,Math.exp(-.14*((p.x-cx)**2+(p.y-cz)**2))):0;
     for(const [j,s] of rec.stars.entries()){
       const t=age-j*.14;
       s.visible=running&&!reduce&&t>=0&&t<.91;
       if(!s.visible)continue;
       s.position.set((j-1)*.38,p.depth+.12+t*.69,(j%2)*.28);
       s.scale.setScalar(Math.sin(t/.91*Math.PI)*(j===1?.72:.43));
     }
     if(lamp){
       lamp.material.color.set(theme==='aurora'?0xff7034:0xff9f32);
       lamp.material.opacity=(.29+night*.39+intensity*.22)*(carry?.15:1);
     }
     node.userData.animate?.(time,intensity,reduce,theme==='aurora');
   }
   rail.update({time,dt,angle,speed,blocked,reduce,running});
   renderer.render(scene,camera);
   flakes.draw(reduce?0:time);
 }
 applyTheme();resize();
 if(editor){
   const observer=new ResizeObserver(()=>{
     const rect=canvas.getBoundingClientRect();
     if(rect.width&&rect.height&&(width!==rect.width||height!==rect.height))resize();
   });
   observer.observe(canvas);
 }
 return {xy,pick,point,render,drop,ring,resize,isRail,orbitBy,changeView,setTheme,thumbnails,get elevation(){return target}};
}
