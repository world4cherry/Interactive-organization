import {studio,timber} from '../kit.js';
import {batchSolid,toyShapes} from '../toyShapes.js';
import {apricot} from '../cat.js';
import {deskHeight} from '../camera.js';
import {paintedPaper,paperPerformance} from './paper.js';
import {decor} from '../props.js';

// Bake the window and soft leaf shadows into the timber once. The directional
// light is reserved for the actual moving shadows of the pencil and cat.
function honey(K){
 const wood=timber(K),map=wood.map,c=map.image,g=c.getContext('2d');
 const original=document.createElement('canvas');
 original.width=c.width;original.height=c.height;
 original.getContext('2d').drawImage(c,0,0);
 g.drawImage(original,0,204,1536,972,0,0,c.width,c.height);
 g.save();g.scale(c.width/900,c.height/510);
 g.fillStyle='#fff4d443';g.fillRect(0,0,900,510);
 const light=g.createLinearGradient(0,0,822,510);
 for(const [q,color] of [[0,'#a4553039'],[.09,'#b4804b1e'],[.12,'#fff6c847'],
   [.31,'#fff2c436'],[.355,'#cf82460e'],[.391,'#fff4cd31'],[.65,'#fff9dd0c'],[1,'#a65a291d']])
  light.addColorStop(q,color);
 g.fillStyle=light;g.fillRect(0,0,900,510);
 g.save();g.filter='blur(17px)';g.fillStyle='#71433338';
 g.beginPath();
 for(const [x,y,r,a] of [[60,14,46,-.82],[94,43,54,-.1],[36,78,52,.61],
   [9,124,37,1.14],[3,193,63,.7],[81,156,35,.77],[130,3,46,-.68],
   [772,-1,45,.75],[847,20,44,-.2],[901,65,53,-1.17]]){
  g.moveTo(x+r,y);g.ellipse(x,y,r,r*.42,a,0,Math.PI*2);
 }
 g.fill();g.restore();
 // A shallow decorative groove has no raised collision surface.
 for(const [off,ink] of [[.9,'#ffedc798'],[0,'#a4573560']]){
  g.beginPath();g.roundRect(13,13+off,874,484,26);
  g.strokeStyle=ink;g.lineWidth=1.25;g.stroke();
 }
 g.restore();
 map.repeat.set(1,1);map.anisotropy=4;map.needsUpdate=true;
 return wood;
}

function table(K,scene,game){
 const {T,group,box,mesh,shade}=K;
 const desk=group(scene,0,0,deskHeight);
 shade(desk,5,-12,-41.8,892,508,47,26,.27);
 shade(desk,2,-4,-41.65,886,498,43,9,.16);
 box(desk,0,0,-28,886,496,28,34,'#a86439',.64);
 box(desk,0,0,-21,896,506,7,38,'#bd7943',.54);
 box(desk,0,0,-12,900,510,22,39,'#dd9e59',.54);
 const top=box(desk,0,0,-6,900,510,12,39,honey(K));
 const geometry=top.geometry=top.geometry.clone();
 const {uv,position}=geometry.attributes;
 for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i)/900+.5,position.getY(i)/510+.5);
 // A quiet linen runner in the space beyond the working surface.
 const c=document.createElement('canvas');c.width=c.height=game?1536:936;
 const g=c.getContext('2d');
 if(game)g.scale(c.width/936,c.height/936);
 const bg=g.createRadialGradient(366,334,32,412,370,370);
 bg.addColorStop(0,'#edecd0');bg.addColorStop(.6,'#b9dbca');bg.addColorStop(1,'#94c5b9');
 g.fillStyle=bg;g.fillRect(0,0,936,936);
 g.fillStyle='#f5f5d723';
 for(let i=0;i<936;i+=game?15:21){
  g.fillRect(i,0,3.5,936);g.fillRect(0,i,936,3.5);
 }
 if(game){
  const light=g.createLinearGradient(268,272,580,648);
  for(const [u,tint] of [[0,'#5585783d'],[.18,'#fff5c633'],[.28,'#fff9da59'],[.31,'#729b851b'],
   [.35,'#fff4c839'],[.62,'#fffbe321'],[.68,'#55857822'],[.75,'#fff4c843'],[1,'#4d7c7733']])
   light.addColorStop(u,tint);
  g.fillStyle=light;g.fillRect(0,0,936,936);
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const extent=game?4200:2900;
 const cloth=mesh(desk,new T.PlaneGeometry(extent,extent),
    new T.MeshStandardMaterial({map,roughness:1}),0,0,-42);
 cloth.castShadow=false;
 return desk;
}

// The housing is a single unrotated obstacle. Dimensions here are nominal,
// so a future layout can resize it without changing the local hardware.
function sharpener(K,scene,{x,y,w,h}){
 const {T,group,box,mesh,mat,shade}=K;
 const body=group(scene,x-450,255-y,deskHeight);
 body.scale.set(w/132,h/82,1);
 const petrol=mat('#176962',.38),mint=mat('#39a99f',.29,.06),jade=mat('#66c7b2',.34);
 const brass=mat('#ffcc75',.24,.58),dark=mat('#233535',.62),steel=mat('#c1cfd0',.26,.49);
 const bevel=mat('#fff3cc',.24,.38);
 shade(body,3,-4,.12,128,78,14,9,.36);
 shade(body,0,-1,.18,128,78,13,3.5,.39);
 box(body,0,0,4,126,76,8,13,petrol);
 box(body,0,0,13,130,80,21,15,mint);
 box(body,0,0,21.4,131,81,3.7,15,brass);
 box(body,0,0,23.6,130,80,2.9,14,petrol);
 box(body,0,0,29,132,82,12.5,15,mint);
 box(body,0,0,35,120,70,3.6,12,jade);
 // Recessed mouths, contrasting liners, a rolled rim and slotted blades.
 const disk=(x,y,z,r,d,color)=>{
  mesh(body,new T.CylinderGeometry(r,r,d,36),color,x,y,z).rotation.x=Math.PI/2;
 };
 for(const [y,r] of [[16,12.1],[-15,10.1]]){
  box(body,12,y,36.9,73,22,1.8,5,petrol);
  box(body,12,y+3,37.75,69,12.6,2,3,steel);
  box(body,12,y-3.2,38.35,68,1.95,1,1,bevel).rotation.x=-.38;
  box(body,12,y-5.9,37.9,64,2.3,.75,1,dark);
  disk(-35,y,37.35,r+2.1,1.5,petrol);
  disk(-35,y,38.21,r,1.4,dark);
  mesh(body,new T.TorusGeometry(r,1.62,9,40),brass,-35,y,38.8);
  mesh(body,new T.TorusGeometry(r-2.7,1.3,8,36,2.16),petrol,-35,y,38.53).rotation.z=3.69;
  disk(16,y+2.3,38.88,5.76,1,petrol);
  disk(16,y+2.3,39.6,5.18,1.22,brass);
  box(body,16,y+2.3,40.25,7.8,1.25,.42,.16,dark).rotation.z=y>0?.6:-.47;
 }
 for(let i=-3;i<=3;i++)box(body,i*5,-40,12,1.8,1.4,10,.69,jade);
 batchSolid(T,body);
 return body;
}

function plant(K,scene){
 const {T,group,mesh,mat,shade}=K,{ball}=toyShapes(K,.77);
 const pot=group(scene,-205,310,deskHeight-42);
 pot.scale.setScalar(.76);
 shade(pot,7,-6,.22,110,103,50,18,.32);
 const vessel=new T.LatheGeometry([[0,0],[34,0],[39,3],[48,53],[50,55],[50,60],
   [48,62],[42,62],[41,55],[0,55]].map(([r,z])=>new T.Vector2(r,z)),40);
 mesh(pot,vessel,'#fff4d6',0,0,0,.29).rotation.x=Math.PI/2;
 mesh(pot,new T.TorusGeometry(46,2.6,8,48),'#f0aa50',0,0,51);
 ball(pot,0,0,56,42,42,5,'#744832',.83);
 const palette=['#428975','#4ba885','#7dc572','#abd572'].map(c=>mat(c,.52));
 for(let i=0;i<20;i++){
  const leaf=group(pot,0,0,59+i*.84);
  leaf.rotation.z=i*2.4;
  const angle=.15+i*.043,length=69-i*1.95;
  ball(leaf,Math.cos(angle)*length*.5,0,Math.sin(angle)*length*.5,
    length*.55,17-i*.28,9,palette[Math.floor(i/5)]).rotation.y=-angle;
 }
 batchSolid(T,pot);
}

function assistant(K,scene){
 const kitty=apricot(K,scene);
 const size=.65;
 kitty.root.scale.setScalar(size);
 kitty.root.position.set(-28,256,deskHeight-55*size);
 // Keep the animated eyes, ears and smile isolated from the static fur.
 const fixed=K.group(kitty.head);
 for(const part of kitty.head.children.slice()){
  if(part.isMesh&&part.visible)fixed.add(part);
 }
 batchSolid(K.T,fixed);
 kitty.root.remove(kitty.head);
 batchSolid(K.T,kitty.root);
 kitty.root.add(kitty.head);
 kitty.pose(0,0,0,0,true);
 return kitty;
}

function highlights(T,scene){
 const c=document.createElement('canvas');c.width=c.height=96;
 const g=c.getContext('2d');
 g.translate(48,48);
 const halo=g.createRadialGradient(0,0,1,0,0,46);
 halo.addColorStop(0,'#ffedb4');halo.addColorStop(.29,'#ffdf709c');halo.addColorStop(1,'#ffed9400');
 g.fillStyle=halo;g.fillRect(-48,-48,96,96);
 g.fillStyle='#ffffeb';g.beginPath();
 g.moveTo(0,-42);g.quadraticCurveTo(2,-3,35,0);g.quadraticCurveTo(2,3,0,42);
 g.quadraticCurveTo(-2,3,-35,0);g.quadraticCurveTo(-2,-3,0,-42);g.fill();
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 const gleams=[];
 return frame=>{
  for(const o of gleams)o.visible=false;
  frame.highlights.forEach(({x,y,z,strength},i)=>{
   if(!gleams[i]){
    const mat=new T.SpriteMaterial({map,transparent:true,toneMapped:false,depthWrite:false,
     blending:T.AdditiveBlending,rotation:.18});
    const mark=new T.Sprite(mat);
    scene.add(mark);gleams.push(mark);
   }
   const o=gleams[i];o.visible=true;
   o.material.opacity=strength;
   o.position.set(x-450,255-y,deskHeight+z);
   o.scale.setScalar((21+strength*22)/Math.max(.69,Math.sqrt(frame.scale)));
  });
 };
}

function surroundings(K,scene,kitty,paper,light){
 kitty.root.position.setX(-14);kitty.root.position.setY(272);
 const props=decor(K);
 function place(name,x,y,size,angle){
  const prop=props[name];batchSolid(K.T,prop);
  prop.position.set(x,y,deskHeight-42);
  prop.scale.setScalar(size);prop.rotation.z=angle;scene.add(prop);
 }
 place('mug',224,346,.57,-.28);
 place('notepad',344,-586,1.16,.24);
 place('clip1',172,-573,.97,-.3);
 place('clip2',205,-605,.9,.13);
 place('ruler',-342,-534,1.16,-.32);
 const perform=paperPerformance(K,paper),glint=highlights(K.T,scene),base=light.intensity;
 return frame=>{
  perform(frame);
  glint(frame);
  light.intensity=base+frame.glow*.085-(1-frame.entry)*.16;
 };
}

export function buildRoom(K,scene,layout,{game=false}={}){
 const {T}=K;
 scene.background=new T.Color('#b1d6c6');
 scene.environment=studio();scene.environmentIntensity=.33;
 const light=new T.DirectionalLight('#fff2e2',2.26);
 light.position.set(-448,370,878);light.castShadow=true;
 Object.assign(light.shadow.camera,{left:-646,right:646,top:620,bottom:-620,near:20,far:2050});
 light.shadow.camera.updateProjectionMatrix();
 light.shadow.mapSize.set(1536,1536);
 light.shadow.bias=-.00024;light.shadow.normalBias=.49;
 const fill=new T.DirectionalLight('#fff6ee',.68);
 fill.position.set(.41,-.55,1);
 scene.add(light,fill,new T.HemisphereLight('#f4fbff','#ffdab0',.67));
 const desk=table(K,scene,game),paper=paintedPaper(K,scene,layout.paper);
 const block=sharpener(K,scene,layout.block);
 const kitty=assistant(K,scene);
 plant(K,scene);
 const perform=game?surroundings(K,scene,kitty,paper,light):null;
 return {desk,paper,block,kitty,light,perform};
}
