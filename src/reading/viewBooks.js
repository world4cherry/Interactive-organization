import {bindings} from '../shelf/bindings.js';
import {centreX,centreY,clamp} from '../shelf/projection.js';
import {bookBox,radians} from './physicsShape.js';

const pi=Math.PI,gold='#ffd786',white='#fff6dd';
// Each case has its own embossed jacket. The motif on the book block
// repeats on both covers, so an overturned copy stays recognisable.
function jacket(K,b){
 const {T}=K;
 const cloth={daisy:'#168777',fruit:'#da624a',planet:'#df8e22',boat:'#3578b7',moon:'#7451ae',cat:'#bd3a44',rainbow:'#e58031'};
 const c=document.createElement('canvas');
 c.width=810;c.height=330;
 const g=c.getContext('2d');
 g.scale(3,3);g.translate(135,55);
 g.fillStyle=cloth[b.model];g.fillRect(-135,-55,270,110);
 function oval(x,y,w,h,color,r=0){
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,r,0,2*pi);g.fill();
 }
 function stroke(points,width,color){
  g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.moveTo(...points[0]);
  for(const p of points.slice(1))g.lineTo(...p);
  g.stroke();
 }
 function polygon(points,c){
  g.fillStyle=c;g.beginPath();for(const p of points)g.lineTo(...p);g.closePath();g.fill();
 }
 function star(x,y,s){
  polygon([[x,y-s],[x+2,y-2],[x+s,y],[x+2,y+2],[x,y+s],[x-2,y+2],[x-s,y],[x-2,y-2]],gold);
 }
 function arc(r,a,z,color,w){
  g.lineWidth=w;g.strokeStyle=color;g.beginPath();g.arc(0,0,r,a,z);g.stroke();
 }
 g.lineWidth=1.25;g.strokeStyle=gold;
 g.beginPath();g.roundRect(-127,-47,254,94,7);g.stroke();
 arc(39,0,pi*2,gold,1.3);
 arc(37,0,pi*2,'#fff8e575',.6);
 for(const s of [-1,1]){
  stroke([[s*62,0],[s*103,0]],1,gold);
  star(s*80,0,8);
  for(const d of [-1,1]){
   star(s*113,d*32,5);
   for(let i=0;i<3;i++)oval(s*(63+13*i),d*(10+i),6.8,2.65,gold,d*s*.55);
  }
 }
 g.shadowColor='#54201399';g.shadowBlur=4;g.shadowOffsetY=4;
 switch(b.model){
  case 'daisy':
   for(let i=0;i<7;i++){const a=i*2*pi/7;oval(17*Math.cos(a),17*Math.sin(a),14,8,white,a)}
   oval(0,0,10,10,'#ffb62d');break;
  case 'fruit':
   oval(0,5,24,22,'#ffc344');
   oval(8,-21,15,6,'#6bd591',-.46);oval(-12,0,6,2,white,-.64);break;
  case 'planet':
   oval(0,0,21,21,'#f36972');
   g.rotate(-.49);stroke([[-30,0],[30,0]],6,white);
   star(-13,-22,6);star(12,22,6);break;
  case 'boat':
   polygon([[-3,-27],[-3,4],[-25,4]],white);
   polygon([[3,-23],[24,4],[3,4]],'#ffd05c');
   polygon([[-28,10],[28,10],[16,20],[-16,20]],'#ff896f');
   stroke([[-16,25],[0,23],[16,25]],2,white);break;
  case 'moon':
   oval(-3,0,25,25,'#ffda71');
   g.shadowColor='transparent';oval(8,-8,23,23,cloth.moon);
   star(10,-5,10);star(21,12,5);break;
  case 'cat':
   polygon([[-24,4],[-23,-25],[-5,-12],[5,-12],[23,-25],[24,4]],white);
   oval(0,4,27,21,white);g.shadowColor='transparent';
   for(const s of [-1,1]){oval(s*10,2,3,4,'#633b28');oval(s*16,9,4,2,'#ee9b77')}
   oval(0,7,2.7,2,'#864139');break;
  case 'rainbow':
   g.translate(0,6);
   ['#ff7b7b','#ffe677','#7dd898','#80bdff'].forEach((col,i)=>arc(26-i*5,pi,2*pi,col,5.5));
   oval(-21,3,13,7,white);oval(21,3,13,7,white);
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return new T.MeshStandardMaterial({map,roughness:.57});
}

export function readingBooks(K,world){
 const {T,mesh}=K,library=bindings(K,world);
 const all=new Map();
 function model(b){
  if(all.has(b.id))return all.get(b.id);
  const model=library.volume(b);
  const stamp=jacket(K,b);
  stamp.emissive.set('#ffde9b');
  const sheet=new T.PlaneGeometry(b.depth-24,121);
  for(const side of [-1,1]){
   const p=mesh(model.body,sheet,stamp,side*(b.w/2-.25),19,b.depth/2);
   p.rotation.y=side*Math.PI/2;p.castShadow=false;
  }
  const glimmer=mesh(world,new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xfff5b5}));
  glimmer.castShadow=glimmer.receiveShadow=false;
  const draw=(item,glow,light)=>{
   const box=bookBox(item),angle=(item.angle||0)*radians;
   // The legacy binding rotates about a lower corner. Override only the
   // transform here: the physics pose specifies the rotated box centre.
   const turn=clamp(Math.abs(Math.sin(angle)));
   model.draw({...item,turn,free:true},item.z||0,0,angle-turn*Math.PI/2,glow,0);
   model.body.position.set(-box.s*box.v,0,box.z-box.c*box.v);
   stamp.emissiveIntensity=glow*.68;
   const x=box.x-centreX,y=centreY-item.y;
   glimmer.visible=light>.04;
   if(glimmer.visible){
    glimmer.position.set(x,y-item.h/2-11,box.z);
    glimmer.scale.set(8*light,4*light,20*light);
   }
  };
  const m={body:model.body,draw};
  all.set(b.id,m);
  return m;
 }
 return {model,ends:[library.bookend(-1),library.bookend(1)]};
}
