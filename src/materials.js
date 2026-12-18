import {batchSolid,toyShapes} from './toyShapes.js';
export {makeCushion} from './textile.js';

const tau=Math.PI*2;
const menus=[
 {body:'#e5650b',surface:'#ffad20',flesh:'#ffcc27',rind:'#ff9e00',tint:'#ffe18c'},
 {body:'#c53754',surface:'#fd6570',flesh:'#ff9f87',rind:'#e94439',tint:'#ffaab2'},
 {body:'#049999',surface:'#1acbbc',flesh:'#c9ee33',rind:'#85b627',tint:'#9dffff'}
];
function garnish(K,contents,menu,index){
 const {T,group,mesh,tube}=K,{ball}=toyShapes(K,.76);
 const wheel=group(contents,-13,15,4);
 wheel.rotation.set(.13,-.19,index*.62);
 const disk=(r,h,z,c)=>{
  const o=mesh(wheel,new T.CylinderGeometry(r,r,h,40),c,0,0,z,.38);
  o.rotation.x=Math.PI/2;
 };
 disk(23,6,0,menu.rind);disk(21.5,1,3,'#fff5ca');
 const geo=new T.CylinderGeometry(19,19,1.2,8,1,false,.036,tau/9-.072);
 for(let j=0;j<9;j++){
  const slice=mesh(wheel,geo,j%2?menu.flesh:menu.rind,0,0,4,.37);
  slice.rotation.order='ZXY';slice.rotation.x=Math.PI/2;slice.rotation.z=j*tau/9;
 }
 ball(wheel,0,0,4,3.6,3.6,1.5,'#fff3b5');
 for(let i=0;i<3;i++){
  const a=i*2.08+.51;
  ball(wheel,Math.sin(a)*11,Math.cos(a)*11,5,1.1,2.4,.4,'#fff4c6').rotation.z=-a;
 }
 for(let i=0;i<2;i++){
  const leaf=group(contents,2,-15,9);
  leaf.rotation.z=i?2:3.9;leaf.rotation.y=i?.13:-.18;
  ball(leaf,0,11,0,8.1,14.7,3.3,i?'#4cac32':'#7dc433');
  tube(leaf,[[0,0,2],[0,10,3.6],[0,22,2]],.76,'#cadd67');
 }
 if(index%3===1){
  for(const [x,y] of [[28,1],[21,15]]){
   ball(contents,x,y,5,8.5,8.5,8,'#c10c35',.23);
   ball(contents,x-2,y+3,12,2,2,1,'#ffcab0');
   tube(contents,[[x,y,12],[x+2,y+7,18],[26,28,19]],.93,'#5b8425');
  }
 }
 // Individual air beads, reflecting two softboxes.
 for(let i=0;i<17;i++){
  const a=i*2.37,r=39+2.6*Math.sin(i*4),x=r*Math.sin(a),y=r*Math.cos(a),s=1.08+.63*(1+Math.sin(i*7.7));
  ball(contents,x,y,.08,s,s,s*.74,menu.tint,.15);
  if(i%2===0)ball(contents,x-.35*s,y+.26*s,.68*s,s*.33,s*.33,s*.15,'#fff9e7',.13);
 }
 batchSolid(T,contents);
}
function glass(K,holder){
 const {T,mesh,group,tube}=K;
 // Alpha shell with open top. The liquid is its own closed volume. Keep the
 // translucent glass out of the opaque shadow pass to preserve surface colour.
 const shell=new T.MeshStandardMaterial({color:'#a5dee9',roughness:.105,metalness:.07,
  envMapIntensity:1.24,transparent:true,opacity:.27,depthWrite:false,side:T.DoubleSide});
 const clear=shell.clone();clear.opacity=.64;clear.color.set('#b1e7fa');
 const shine=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.90,depthWrite:false});
 const veil=shine.clone();veil.opacity=.48;
 function alpha(o,order=4){
  o.castShadow=o.receiveShadow=false;o.renderOrder=order;
  return o;
 }
 function ring(z,r,thick,material,start=0,sweep=tau,order=4){
  const o=mesh(holder,new T.TorusGeometry(r,thick,9,64,sweep),material,0,0,z);
  o.rotation.z=start;return alpha(o,order);
 }
 const profile=[[0,1],[42,1],[45,1.4],[47,3],[48.4,6],[49,10],[54.6,62],[54.7,66],[54,67.8],[52,68.4],[50,67.3],[50,63],[44.2,13],[43,10],[39.5,9],[0,9]];
 const lathe=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),72);
 const cup=alpha(mesh(holder,lathe,shell),3);
 cup.rotation.x=Math.PI/2;
 ring(5,46,3,clear);
 ring(8.8,45,1.3,veil,3.74,1.82,5);
 ring(66,52.1,3.15,clear);
 ring(68.35,51.9,1.06,shine,.08,tau-.10,5);
 ring(67.9,53,1.52,shine,1.87,.96,6);
 ring(68.7,51.5,.87,shine,4.66,.89,6);
 ring(67.3,49.4,.68,veil,3.24,1.27,6);
 // Curved reflections wrap around the front wall.
 for(const [a,r,h,base] of [[-2.55,2.5,36,20],[-2.37,.92,20,29],[-.83,1.39,38,13]]){
  const pts=[];
  for(let j=0;j<5;j++){
   const z=base+h*j/4,angle=a+.015*Math.sin(j*.7),rad=48.5+z*.101;
   pts.push([rad*Math.cos(angle),rad*Math.sin(angle),z]);
  }
  alpha(tube(holder,pts,r,veil),6);
 }
 // Loop handle is sculpted across the side, with a heavy rolled-glass edge.
 const points=[[47,17,46],[67,23,47],[81,18,44],[87,5,40],[83,-11,32],[68,-21,25],[46,-15,21]];
 alpha(tube(holder,points,7.6,clear),2);
 alpha(tube(holder,points.map(([x,y,z])=>[x,y,z+6.9]),1.45,shine),5);
 alpha(tube(holder,points.slice(1,6).map(([x,y,z])=>[x+4.6,y,z+5.2]),.75,veil),5);
}

// Cocktail glass. The glass and handle are one rigid frame. Acceleration
// excites a damped slosh mode carried by the meniscus, garnish and floating ice.
export function makeCup(K,parent,item,index=0){
 const {T,group,mesh,box}=K;
 const root=group(parent);
 const menu=menus[index%3],scale=Math.min(item.w/151,item.h/111);
 const holder=group(root,-19.5*scale,0,0);
 holder.scale.setScalar(scale);
 glass(K,holder);
 const volume=new T.CylinderGeometry(47.6,43,41,64);
 const juice=mesh(holder,volume,menu.body,0,0,29.5,.28);
 juice.rotation.x=Math.PI/2;
 const liquid=group(holder,0,0,50.5);
 const surface=mesh(liquid,new T.CylinderGeometry(47.8,47.5,2.5,64),menu.surface,0,0,0,.20);
 surface.rotation.x=Math.PI/2;
 mesh(liquid,new T.TorusGeometry(47.2,1.5,8,64),menu.tint,0,0,1.6,.19);
 const food=group(liquid,0,0,1.6);
 garnish(K,food,menu,index);
 const iceMat=new T.MeshStandardMaterial({color:'#e3fdff',roughness:.15,transparent:true,opacity:.60,depthWrite:false});
 const specular=new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.73,depthWrite:false});
 const ice=[[17,-22,.25],[-26,-11,-.49],index%3===1?[2,30,.31]:[20,19,.75]].map(([x,y,a],i)=>{
  const cube=group(liquid,x,y,1);
  const edge=i===2&&index===1?14:21;
  const b=box(cube,0,0,0,edge,edge,edge*.84,4.7,iceMat);
  b.castShadow=false;b.receiveShadow=false;b.renderOrder=2;
  const glitter=box(cube,-edge*.28,edge*.22,edge*.41,2.4,edge*.35,1.7,.8,specular);
  glitter.castShadow=glitter.receiveShadow=false;glitter.renderOrder=3;
  return {cube,x,y,a};
 });
 const vp=volume.attributes.position,rest=vp.array.slice();
 vp.setUsage(T.DynamicDrawUsage);
 let t0=-1,xTilt=0,yTilt=0,vx=0,vy=0,prevX=0,prevY=0,prevLand=0,prevPress=0,dirty=false;
 function update({dx=0,dy=0,land=0,press=0,nx=0,ny=0,t=0,grab=0}={}){
  const dt=t0<0?.016:Math.min(.09,Math.max(0,t-t0));t0=t;
  const hit=Math.max(0,press-prevPress);
  const bump=Math.max(0,land-prevLand);
  vx+=1.6*(dx-prevX)-.61*nx*hit+.63*bump;
  vy+=1.6*(dy-prevY)-.61*ny*hit-.87*bump;
  prevX=dx;prevY=dy;prevLand=land;prevPress=press;
  const n=Math.max(1,Math.ceil(dt*100)),step=dt/n;
  for(let i=0;i<n;i++){
   vx+=(-310*xTilt-10*vx)*step;vy+=(-310*yTilt-10*vy)*step;
   xTilt+=vx*step;yTilt+=vy*step;
  }
  const moving=Math.abs(xTilt)+Math.abs(yTilt)+Math.abs(vx)+Math.abs(vy)>.0008;
  if(!moving){
   xTilt=yTilt=vx=vy=0;
   if(!dirty)return;
  }
  dirty=moving;
  const length=Math.max(1,Math.hypot(xTilt,yTilt)/.09),rx=xTilt/length,ry=yTilt/length;
  liquid.rotation.set(-ry,rx,0);
  // Keep the beverage's side wall and the tilted top joined at the lip.
  for(let k=0;k<rest.length;k+=3)if(rest[k+1]>0)
    vp.array[k+1]=rest[k+1]-rx*rest[k]+ry*rest[k+2];
  vp.needsUpdate=true;
  for(const {cube,x,y,a} of ice){
   cube.rotation.set(.23+ry*2,.14-rx*2,a+rx+ry);
   cube.position.set(x-24*rx,y-24*ry,1+Math.sin(a+rx*16)*1.6);
  }
  food.position.set(-21*rx,-21*ry,1.6);
 }
 update();
 // Initial rotations and settled rotations coincide, even before a first drag.
 for(const {cube,a} of ice){cube.rotation.set(.23,.14,a);cube.position.z=1+Math.sin(a)*1.6}
 return {root,update};
}

