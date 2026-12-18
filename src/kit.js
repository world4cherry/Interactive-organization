import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
export function kit(){
 const geos=new Map(), mats=new Map();
 function cache(map,key,fn){if(!map.has(key))map.set(key,fn());return map.get(key)}
 function mat(color,rough=.4,metal=0){
  if(color?.isMaterial)return color;
  return cache(mats,[color,rough,metal].join(),()=>new T.MeshStandardMaterial({color,roughness:rough,metalness:metal}));
 }
 function group(parent,x=0,y=0,z=0){const n=new T.Group();n.position.set(x,y,z);parent?.add(n);return n}
 function mesh(parent,geo,color,x=0,y=0,z=0,rough=.4,metal=0){
  const o=new T.Mesh(geo,mat(color,rough,metal));o.position.set(x,y,z);
  o.castShadow=o.receiveShadow=true;
  parent?.add(o);return o;
 }
 function plate(w,h,d,r,b=1){
  const x=w/2-b,y=h/2-b;
  r=Math.min(x-.005,y-.005,Math.max(.01,r-b));
  const shape=new T.Shape();
  shape.moveTo(-x+r,-y);shape.lineTo(x-r,-y);shape.absarc(x-r,-y+r,r,-Math.PI/2,0,false);
  shape.lineTo(x,y-r);shape.absarc(x-r,y-r,r,0,Math.PI/2,false);
  shape.lineTo(-x+r,y);shape.absarc(-x+r,y-r,r,Math.PI/2,Math.PI,false);
  shape.lineTo(-x,-y+r);shape.absarc(-x+r,-y+r,r,Math.PI,Math.PI*1.5,false);
  return new T.ExtrudeGeometry(shape,{depth:d-2*b,bevelEnabled:true,steps:1,bevelSegments:4,bevelSize:b,bevelThickness:b,curveSegments:5}).translate(0,0,b-d*.5);
 }
 function box(parent,x,y,z,w,h,d,r,color,rough=.4,metal=0){
  const geo=cache(geos,'b'+[w,h,d,r],()=>!r?new T.BoxGeometry(w,h,d):r>d*.5&&r>=3?plate(w,h,d,r,Math.min(.47*d,r*.59)):new RoundedBoxGeometry(w,h,d,r<3?1:r<9?2:4,r));
  return mesh(parent,geo,color,x,y,z,rough,metal);
 }
 function ball(parent,x,y,z,rx,ry,rz,color,rough=.4,metal=0){
  const seg=Math.max(rx,ry,rz)>27?48:Math.max(rx,ry,rz)>8?26:16;
  const geo=cache(geos,'s'+seg,()=>new T.SphereGeometry(1,seg,seg*2/3));
  const o=mesh(parent,geo,color,x,y,z,rough,metal);o.scale.set(rx,ry,rz);return o;
 }
 function cyl(parent,x,y,z,r1,r2,h,color,rough=.4,metal=0,n=40){
  return mesh(parent,cache(geos,'c'+[r1,r2,h,n],()=>new T.CylinderGeometry(r1,r2,h,n)),color,x,y,z,rough,metal);
 }
 function tube(parent,pts,r,color,rough=.4,metal=0){
  const curve=new T.CatmullRomCurve3(pts.map(p=>p.isVector3?p:new T.Vector3(...p)));
  return mesh(parent,new T.TubeGeometry(curve,Math.max(8,pts.length*3),r,9,false),color,0,0,0,rough,metal);
 }
 function shade(parent,x,y,z,w,h,r,blur=12,opacity=.35){
  const m=cache(mats,'ao'+[w,h,r,blur,opacity],()=>{
   const c=document.createElement('canvas'),s=Math.min(1.5,512/Math.max(w,h));
   const g=c.getContext('2d'),extent=blur*2;
   c.width=Math.ceil((w+extent*2)*s);c.height=Math.ceil((h+extent*2)*s);
   g.fillStyle='#512210';g.filter='blur('+Math.max(1,blur*s*.7)+'px)';
   g.beginPath();g.roundRect(extent*s,extent*s,w*s,h*s,r*s);g.fill();
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
   return new T.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false,toneMapped:false});
  });
  const o=mesh(parent,cache(geos,'plane',()=>new T.PlaneGeometry()),m,x,y,z);
  o.castShadow=o.receiveShadow=false;
  o.scale.set(w+blur*4,h+blur*4,1);return o;
 }
 return {T,group,mesh,mat,box,ball,cyl,tube,shade,plate};
}

// A softbox, cool overhead and amber bounce cards for glossy surfaces.
export function studio(){
 const w=256,h=128,data=new Uint16Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const v=(j/h-.5)*Math.PI,u=(i/w-.5)*2*Math.PI,x=Math.cos(v)*Math.cos(u),y=Math.sin(v),z=Math.cos(v)*Math.sin(u);
  const key=Math.pow(Math.max(0,-.54*x+.49*y+.68*z),28)*5.9;
  const rim=Math.pow(Math.max(0,.64*x+.76*y+.11*z),38)*4.2;
  const strip=Math.pow(Math.max(0,-.4*x+.916*z),10)*(Math.abs(y+.24)<.057?2.8:0);
  const sky=.28+.17*z+.06*y;
  [sky+key+rim+strip+.06,sky+key*.92+rim*.83+strip,sky+key*.8+rim*.62+strip*.85+.04*z,1].forEach((n,k)=>data[4*(j*w+i)+k]=T.DataUtils.toHalfFloat(n));
 }
 const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
 tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true;return tex;
}
export function timber(K){
 const {T}=K;
 const c=document.createElement('canvas');c.width=c.height=1536;
 const g=c.getContext('2d');
 let seed=192;function rand(){seed=(Math.imul(seed,16807)>>>0)%2147483647;return seed/2147483647}
 g.fillStyle='#edb674';g.fillRect(0,0,1536,1536);
 for(let plank=0;plank<5;plank++){
  g.save();g.translate(0,plank*307.2);
  g.beginPath();g.rect(0,0,1536,308);g.clip();
  g.fillStyle=['#edb977','#f3c487','#efb97b','#f2bf80','#ecb77a'][plank];g.fillRect(0,0,1536,310);
  const d=rand()*13,fr=rand()*5;
  for(let i=-40;i<900;i++){
   const yy=i*.396,xStart=rand()*2100-600;
   g.lineWidth=.35+rand()**4*5;g.strokeStyle=rand()<.6?'rgba(151,67,17,'+(.025+rand()*.088)+')':'rgba(255,239,172,'+(.07+rand()*.18)+')';
   g.beginPath();
   for(let x=xStart,stop=xStart+rand()*920;x<stop;x+=7){
    const z=yy+5*Math.sin(x*.006+d+yy*.033)+2.5*Math.sin(x*.012+yy*.047+fr)+.65*Math.cos(x*.034+yy*.01)+.5*rand();
    g.lineTo(x,z);
   }
   g.stroke();
  }
  g.fillStyle='#a95b3244';g.fillRect(0,0,1536,2.2);g.fillStyle='#ffefc176';g.fillRect(0,2.5,1536,1.7);
  g.restore();
 }
 const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(3.2,3.2);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshStandardMaterial({map,roughness:.76});
}
