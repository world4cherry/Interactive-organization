import * as T from 'three';
import {RADIUS} from './spec.js';

const TAU=2*Math.PI;
function mesh(parent,geo,material,y=0){
 const o=new T.Mesh(geo,material);o.position.y=y;parent.add(o);return o;
}
export function radial(stops){
 const el=document.createElement('canvas');el.width=el.height=128;
 const c=el.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
 for(const [n,a] of stops)g.addColorStop(n,'rgba(255,255,255,'+a+')');
 c.fillStyle=g;c.fillRect(0,0,128,128);
 return new T.CanvasTexture(el);
}
function grain(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;
 const c=canvas.getContext('2d');
 const g=c.createLinearGradient(0,0,0,128);
 g.addColorStop(0,'#532021');g.addColorStop(.5,'#983b27');g.addColorStop(.88,'#9e4329');g.addColorStop(1,'#5a211c');
 c.fillStyle=g;c.fillRect(0,0,1024,128);
 for(let i=0;i<108;i++){
  c.beginPath();c.strokeStyle=i%4?'#3f120923':'#ffb26329';
  for(let x=0;x<=1024;x+=6)c.lineTo(x,i*1.25+.6*Math.cos(i+x*.15)+3*Math.sin(x*.04+i*.3)+2*Math.cos(.015*x+i/8));
  c.stroke();
 }
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.repeat.x=3;return t;
}
function powder(polar=false){
 const c=document.createElement('canvas');c.width=c.height=1024;
 const g=c.getContext('2d');
 const ice=g.createRadialGradient(528,534,0,512,512,512);
 const palette=polar?
  [[0,'#e9ffff'],[.55,'#b6ecf2'],[.63,'#8ccccf'],[.69,'#70abb5'],[.74,'#85cbd9'],[.8,'#c0ecf9'],[.94,'#d5ffff'],[.996,'#95d4e2']]:
  [[0,'#f3fbff'],[.55,'#e0efff'],[.63,'#ccdef5'],[.69,'#91a9ca'],[.74,'#bfd6f1'],[.8,'#deefff'],[.94,'#e1edff'],[.996,'#bbd3f2']];
 for(const [n,s] of palette)ice.addColorStop(n,s);
 g.fillStyle=ice;g.fillRect(0,0,1024,1024);
 if(polar){
   // Frosted compass rose and a dotted border, like engraved glass.
   g.save();g.translate(512,512);
   g.lineWidth=3;g.strokeStyle='#ffffff9f';
   for(const radius of [124,134,276,283]){
     g.beginPath();g.arc(0,0,radius,0,TAU);g.stroke();
   }
   for(let i=0;i<16;i++){
     const h=i%2?87:i%4?152:201,d=i%2?16:28;
     g.fillStyle='#ffffffa3';g.beginPath();g.moveTo(0,0);g.lineTo(-d,47);
     g.lineTo(0,h);g.fill();
     g.fillStyle='#47babc48';g.beginPath();g.moveTo(0,0);g.lineTo(d,47);
     g.lineTo(0,h);g.fill();
     g.beginPath();g.arc(0,248,i%2?3:6,0,TAU);g.fill();
     g.rotate(TAU/16);
   }
   g.restore();
 }
 // Faint reflected light from the three lamps at the rear.
 for(const a of [-2.45,-1.92,-.66]){
   const x=512+Math.cos(a)*507,y=512+Math.sin(a)*507;
   const spot=g.createRadialGradient(x,y,0,x,y,115);
   spot.addColorStop(0,'#ffcc7b');spot.addColorStop(.65,'#ffdf9948');spot.addColorStop(1,'#ffdf9900');
   g.fillStyle=spot;g.fillRect(0,0,1024,1024);
 }
 // A ring of snow crystals pressed into the ice.
 for(let i=0;i<32;i++){
   const a=i*TAU/32;
   g.save();g.translate(512+Math.cos(a)*457,512+Math.sin(a)*457);g.rotate(a);
   g.strokeStyle=i%2?'#92b9db8c':'#fffefaef';g.lineWidth=2.8;g.lineCap='round';
   for(let j=0;j<6;j++){
     g.rotate(TAU/6);g.beginPath();g.moveTo(0,0);g.lineTo(0,15);g.moveTo(-4,12);g.lineTo(0,8);g.lineTo(4,12);g.stroke();
   }
   g.restore();
 }
 const pixels=g.getImageData(0,0,1024,1024);
 let seed=16731;
 for(let i=0;i<pixels.data.length;i+=4){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   const n=(seed/4294967296-.5)*10;
   for(let j=0;j<3;j++)pixels.data[i+j]+=n;
 }
 g.putImageData(pixels,0,0);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function makeBox(kit,shadow){
 const root=new T.Group(),wood=new T.MeshStandardMaterial({map:grain(),roughness:.5});
 const navy=new T.MeshStandardMaterial({color:0x18505a,roughness:.32,metalness:.17});
 const gold=new T.MeshStandardMaterial({color:0xf1b55f,roughness:.34,metalness:.55});
 const snow=new T.MeshStandardMaterial({color:0xdeebff,roughness:.94});
 function layer(r,top,bottom,mat,r2=r){
  const o=mesh(root,new T.CylinderGeometry(r,r2,top-bottom,128),mat,(top+bottom)*.5);
  o.receiveShadow=mat===snow;return o;
 }
 function bead(r,y,d,m){
   return mesh(root,new T.TorusGeometry(r,d,10,144).rotateX(-Math.PI/2),m,y);
 }
 layer(6.38,-.7,-1.13,wood,6.22);
 layer(6.61,-.86,-1,wood);bead(6.55,-.91,.09,wood);
 layer(6.63,-.31,-.84,navy);
 layer(6.76,-.085,-.355,wood);
 layer(6.68,-.01,-.138,gold);
 const surface=new T.MeshStandardMaterial({map:powder(),roughness:.94});
 const table=mesh(root,new T.CircleGeometry(RADIUS+.012,144).rotateX(-Math.PI/2),surface);
 table.receiveShadow=true;
 for(const [r,y,d] of [[6.60,.011,.065],[6.7,-.087,.053],[6.75,-.327,.045],[6.64,-.395,.024],[6.64,-.772,.024],[6.64,-.83,.048],[6.42,-1.054,.055]])bead(r,y,d,gold);
 // The inlaid snowflakes are instances of a single GLB mesh.
 const flake=kit('flake',.32);flake.updateMatrixWorld(true);
 let part;flake.traverse(n=>{if(n.isMesh)part=n});
 const badge=part.geometry.clone().applyMatrix4(part.matrixWorld);badge.center();
 const motifs=new T.InstancedMesh(badge,gold,36),dot=new T.InstancedMesh(new T.SphereGeometry(.042,8,6),gold,72);
 const obj=new T.Object3D();
 for(let i=0;i<36;i++){
   const a=TAU*i/36;
   obj.position.set(6.646*Math.sin(a),-.584,6.646*Math.cos(a));obj.rotation.y=a;obj.updateMatrix();
   motifs.setMatrixAt(i,obj.matrix);
   for(let j=0;j<2;j++){
     const t=a+TAU*(j+1)/108;
     obj.position.set(6.642*Math.sin(t),-.584,6.642*Math.cos(t));obj.updateMatrix();dot.setMatrixAt(2*i+j,obj.matrix);
   }
 }
 root.add(motifs,dot);
 // Small ornaments sit on their own ledge beyond the brass boundary.
 const glow=radial([[0,.9],[.15,.47],[.49,.11],[1,0]]);
 for(const [a,height,kind] of [[-2.28,1.63,'pine'],[-2.13,1.09,'pine'],[-2.45,1.50,'light'],[-1.92,1.29,'light'],[-1.18,1.35,'pine'],[-1.02,1.76,'pine'],[-.86,1.14,'pine'],[-.66,1.45,'light']]){
   const radius=kind==='pine'?7.16:6.87;
   const pedestal=new T.Group();pedestal.position.set(Math.cos(a)*radius,-.19,Math.sin(a)*radius);root.add(pedestal);
   const r=kind==='pine'?.61:.34;
   mesh(pedestal,new T.CylinderGeometry(r,r*.6,.32,24),wood,-.17);
   mesh(pedestal,new T.CylinderGeometry(r*1.025,r,.075,24),gold,-.062);
   mesh(pedestal,new T.SphereGeometry(r,22,10),snow).scale.y=.19;
   const model=kit(kind,height);model.rotation.y=a;pedestal.add(model);
   if(kind==='light'){
    const lamp=new T.Sprite(new T.SpriteMaterial({color:0xffce6a,map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
    lamp.position.set(.02,height*.763,.16);lamp.scale.setScalar(1.7);pedestal.add(lamp);
    const bulb=mesh(pedestal,new T.SphereGeometry(.125,14,8),new T.MeshBasicMaterial({color:0xffeca0}),height*.74);bulb.scale.y=1.5;
   }
 }
 const ground=mesh(root,new T.PlaneGeometry(19,19).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x040b22,transparent:true,depthWrite:false,map:shadow,opacity:.89}),-1.19);
 ground.renderOrder=-1;
 // Flecks embedded into the snow give quiet areas a slight crystalline sheen.
 const sparkle=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xfcffff,transparent:true,opacity:.56}),430);
 for(let i=0;i<430;i++){
   const a=i*2.39996,r=Math.sqrt((i+.1)/430)*6.5;
   obj.position.set(Math.cos(a)*r,.008,Math.sin(a)*r);
   obj.scale.setScalar(.012+.025*Math.pow(Math.sin(i*330.17),4));obj.updateMatrix();sparkle.setMatrixAt(i,obj.matrix);
 }
 root.add(sparkle);
 const original=surface.map;
 let frost;
 root.userData.setTheme=name=>{
   const polar=name==='aurora';
   if(polar&&!frost)frost=powder(true);
   surface.map=polar?frost:original;
   surface.roughness=polar?.65:.94;
   navy.color.set(polar?0x3e337f:0x18505a);
   gold.color.set(polar?0xffda85:0xf1b55f);
   sparkle.material.opacity=polar?.82:.56;
 };
 return root;
}
