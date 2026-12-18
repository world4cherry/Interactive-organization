import {deskHeight} from '../camera.js';

// One painted sheet, in local paper coordinates. The blank margins remain
// true to the collision rectangle even when a corner lifts in the light.
const W=300,H=216;
function landscape(T){
 const c=document.createElement('canvas'),g=c.getContext('2d'),scale=3;
 c.width=W*scale;c.height=H*scale;
 g.scale(scale,scale);
 g.lineJoin='round';g.lineCap='round';
 let seed=64651;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 const dot=(x,y,r,ink,ry=r)=>{
  g.beginPath();g.ellipse(x,y,r,ry,0,0,Math.PI*2);g.fillStyle=ink;g.fill();
 };
 function pencil(line,ink,width=.84){
  const p=new Path2D(line);
  g.strokeStyle=ink;g.lineWidth=width;g.stroke(p);
  g.save();g.translate(rand()-.5,rand()-.5);g.globalAlpha*=.47;g.stroke(p);g.restore();
 }
 // Several thin washes with slightly wandering edges. Clipped waxy strokes
 // leave short flashes of paper showing through the broad patches of colour.
 function wash(line,hue,hatch=0,edge){
  const p=new Path2D(line);
  g.save();g.fillStyle=hue;
  for(let i=0;i<4;i++){
   g.save();g.globalAlpha*=i?.35:.72;
   g.translate((rand()-.5)*2,(rand()-.5)*2);g.fill(p);g.restore();
  }
  if(hatch){
   g.save();g.clip(p);
   for(let i=0;i<hatch;i++){
    const x=rand()*286,y=rand()*154+18;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+5+rand()*26,y-1-rand()*4);
    g.lineWidth=.26+rand()*1.35;g.strokeStyle=i%3?'#fff9df38':'#284e5418';g.stroke();
   }
   g.restore();
  }
  if(edge)pencil(line,edge,.76);
  g.restore();
 }
 const sheet=g.createLinearGradient(6,0,270,216);
 sheet.addColorStop(0,'#fffdf4');sheet.addColorStop(.65,'#fff8eb');sheet.addColorStop(1,'#ffefd7');
 g.fillStyle=sheet;g.fillRect(0,0,W,H);
 g.strokeStyle='#d5b89488';g.lineWidth=.76;g.strokeRect(.3,.3,W-.6,H-.6);
 g.save();g.globalAlpha=.93;
 wash('M28 100 Q48 58 81 58 Q87 31 116 40 Q141 23 161 42 Q193 29 208 51 Q244 44 250 74 Q268 75 270 109 L80 124Z','#a8d7db99',610);
 dot(103,58,17.4,'#ffcb62');dot(105,57,16,'#ffda78b8');
 for(let i=0;i<13;i++){
  const a=2*Math.PI*i/13,x=Math.cos(a),y=Math.sin(a),d=23+rand()*4;
  pencil('M'+(103+x*20)+' '+(58+y*20)+' L'+(103+x*d)+' '+(58+y*d),'#efa23cbe',1.5);
 }
 wash('M35 77 Q40 68 54 69 Q55 55 69 60 Q76 60 79 69 Q92 68 96 75 Q66 78 35 77Z','#fffff0');
 wash('M158 58 Q166 52 173 53 Q181 34 195 46 Q206 45 210 55 Q224 55 227 59Z','#fffdf3');
 pencil('M131 52 Q136 51 139 56 Q141 50 147 49 M140 64 Q143 63 145 66 Q147 62 151 62','#546a78',1.2);
 wash('M27 106 Q49 89 63 96 Q101 68 126 91 Q145 96 174 86 Q222 65 269 101 L242 138 L52 138Z','#80b5ad',620);
 wash('M28 101 Q74 80 144 112 Q181 123 262 95 L263 137 Q193 164 81 153 Q26 139 28 101Z','#a6cc79',670);
 wash('M37 128 Q110 118 139 111 Q232 89 272 123 Q262 158 216 164 Q166 171 119 168 Q64 159 37 128Z','#78b391',780);
 wash('M172 118 Q136 131 162 137 Q211 147 129 169 L91 162 Q169 147 146 140 Q124 131 172 118Z','#efcf84',90);
 // Two cypresses and a small orchard.
 for(const [x,y,w,h,col] of [[61,114,9,28,'#579883'],[78,118,13,33,'#4d8f78'],
     [224,114,9,38,'#468c76'],[239,114,7,28,'#559882']]){
  for(let i=0;i<14;i++){
   const q=i/14;
   dot(x+(rand()-.5)*w*.7,y-h*(1-q),w*(.32+.62*q),i%5?col:'#67a273',h*.18);
  }
  pencil('M'+x+' '+(y+2)+' l1 -'+h*.72+' M'+x+' '+(y-h*.18)+' l-5 -6','#5c704b',1.1);
 }
 // The cottage sits above the pencil's initial diagonal.
 wash('M164 91 L180 75 L211 92 L210 117 L165 118Z','#f9cf8d',75,'#996842');
 wash('M161 91 L177 73 L193 90 L193 118 L162 118Z','#fff6dc',60,'#a25c39');
 wash('M195 76 L195 62 L202 62 L201 79Z','#bb6445',15,'#9b5237');
 wash('M158 92 L176 70 L200 72 L216 93 L191 92 L177 77 L162 94Z','#d86144',120,'#a54e38');
 pencil('M183 76 L200 77 M186 81 L204 82 M189 86 L210 88','#f6a66a',1);
 wash('M173 118 V106 Q178 100 183 106 V118Z','#397a79');
 dot(178,90,3.5,'#739da3');
 for(const x of [165,185,198,205]){
  g.fillStyle='#548387';g.fillRect(x,99,4.6,6.7);
  pencil('M'+(x-.75)+' 106.5 h6','#bc623e',1.1);
 }
 pencil('M159 118 Q174 120 214 117 M40 123 Q71 114 112 116 M55 126 Q82 115 106 121','#4471569e');
 for(let i=0;i<87;i++){
  const x=35+rand()*225,y=116+rand()*41;
  if(y>160-Math.abs(x-150)*.21||x>125&&x<185)continue;
  pencil('M'+x+' '+y+' l'+(rand()*4-1)+' -'+(2+rand()*3),'#508c62aa',.72);
  if(i%3===0)dot(x+1,y-3,1+rand(),['#ffd261','#ffeab7','#fffde8','#e77b51'][i%4]);
 }
 g.restore();
 // Cellulose and dry pigments, fixed across camera movement and replay.
 const pixels=g.getImageData(0,0,c.width,c.height),data=pixels.data;
 for(let i=0;i<data.length;i+=4){
  const n=(rand()+rand()-1)*(data[i+1]<220?36:12);
  for(let k=0;k<3;k++)data[i+k]+=n;
 }
 g.putImageData(pixels,0,0);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 return tex;
}

export function paintedPaper(K,world,{x,y,w,h}){
 const {T,group,shade,mesh}=K;
 const paper=group(world,x-450,255-y,deskHeight);
 paper.scale.set(w/W,h/H,1);
 shade(paper,.8,-1.85,.048,W-1,H-1,2,4.7,.26);
 shade(paper,0,-.44,.072,W-.9,H-.9,1,1.5,.33);
 const geometry=new T.PlaneGeometry(W,H,60,36),v=geometry.attributes.position;
 for(let i=0;i<v.count;i++){
  const u=v.getX(i)/W+.5,t=v.getY(i)/H+.5;
  const lift=(Math.pow(u,23)*Math.pow(1-t,14)+.56*Math.pow(1-u,20)*Math.pow(t,19));
  v.setZ(i,.22+lift*.87+.07*Math.pow(t,16)*Math.sin(u*14));
 }
 geometry.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({map:landscape(T),roughness:.92,side:T.DoubleSide});
 const page=mesh(paper,geometry,mat);page.castShadow=false;page.name='watercolour';
 return paper;
}

// Only the game mounts the dynamic sheet. Vertices move along z, never in
// the inspection plane. Each corner's deformation ends within its own cell.
export function paperPerformance(K,paper){
 const {T,mesh,group}=K,page=paper.getObjectByName('watercolour');
 const geo=page.geometry,pos=geo.attributes.position;
 pos.setUsage(T.DynamicDrawUsage);
 const cells=['tl','t','tr','l','c','r','bl','b','br'];
 const samples=Array.from({length:pos.count},(_,i)=>{
  const x=pos.getX(i)/W+.5,y=.5-pos.getY(i)/H;
  const cell=cells[3*(y<.25?0:y>.75?2:1)+(x<.25?0:x>.75?2:1)];
  const corner=Math.max(0,1-4.6*Math.min(x,1-x)-4.8*Math.min(y,1-y));
  return {cell,curve:corner**2.5,along:x+.19*y};
 });
 const colors=new T.BufferAttribute(new Float32Array(pos.count*3),3);
 geo.setAttribute('color',colors.setUsage(T.DynamicDrawUsage));
 const shine=new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,
  blending:T.AdditiveBlending,toneMapped:false});
 const beam=mesh(paper,geo,shine,0,0,.085);
 beam.castShadow=beam.receiveShadow=beam.visible=false;
 const steam=new T.CircleGeometry(1,18);
 const smoke=[0,1,2].map(()=>{
  const o=mesh(paper,steam,new T.MeshBasicMaterial({color:'#fffdf2',transparent:true,depthWrite:false}));
  o.castShadow=o.receiveShadow=o.visible=false;
  return o;
 });
 // The small paw seal appears only after explicit confirmation.
 const stamp=group(paper,125,-86,.49);
 stamp.rotation.z=.19;stamp.visible=false;
 const print=(x,y,r,h,a=0)=>{
  const o=mesh(stamp,steam,'#cc593e',x,y,0,.84);
  o.scale.set(r,h,1);o.rotation.z=a;o.castShadow=false;
 };
 for(let n=0;n<4;n++){
  const x=(n-1.5)*4.3;
  print(x,4.1-.068*x*x,1.72,2.55,-x*.07);
 }
 print(0,-2.25,5.1,3.5);
 const border=mesh(stamp,new T.RingGeometry(9.4,10.45,40),'#cc593e',0,0,0,.84);
 border.castShadow=false;
 let previous='';
 return function perform(frame){
  stamp.visible=frame.sealed;
  const key=Object.values(frame.corners).join('/');
  if(previous!==key){
   previous=key;
   samples.forEach(({cell,curve},i)=>{
    const opening=frame.corners[cell];
    pos.setZ(i,.22+(opening?curve*(.48+12*(1-opening)):0));
   });
   pos.needsUpdate=true;
   geo.computeVertexNormals();
  }
  beam.visible=frame.glow>.001;
  if(beam.visible){
   const free=new Set(cells.filter(k=>!frame.heldCells.includes(k)));
   const head=frame.wave*1.56-.2;
   samples.forEach(({cell,along},i)=>{
    const d=(along-head)*7;
    const value=free.has(cell)?Math.exp(-d*d)*(1+.44*Math.exp(-d*d*14)):0;
    colors.setXYZ(i,value,value*.76,value*.46);
   });
   colors.needsUpdate=true;shine.opacity=frame.glow*.105;
  }
  smoke.forEach((puff,i)=>{
   const t=frame.wave*1.65-.11-i*.16;
   puff.visible=beam.visible&&t>0&&t<1&&!frame.heldCells.includes('t')&&!frame.heldCells.includes('tr');
   if(!puff.visible)return;
   const r=1.65+t*4;
   puff.scale.set(r*1.24,r,1);
   puff.position.set(48-16*t+Math.sin(t*9)*2,48+22*t,.47);
   puff.material.opacity=.89*Math.sin(Math.PI*t)*frame.glow;
  });
 };
}
