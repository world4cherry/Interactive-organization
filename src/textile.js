// Woven cloth with a hand-stitched appliqué. The print is in fabric UV space,
// so it stays attached through lifting, corner pinching and local compression.
function clothPrint(T, second){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=512;c.height=448;
 const g=c.getContext('2d'),cream='#fff4d9',brown='#593121';
 const fill=v=>{g.fillStyle=v;g.fill()};
 const ellipse=(x,y,a,b,col,angle=0)=>{
  g.beginPath();g.ellipse(x,y,a,b,angle,0,2*Math.PI);fill(col);
 };
 const stroke=(color,w,d=[])=>{
  g.lineCap='round';g.lineJoin='round';g.lineWidth=w;g.strokeStyle=color;g.setLineDash(d);g.stroke();g.setLineDash([]);
 };
 function trim(){
  g.beginPath();g.roundRect(32,33,448,382,26);
  stroke('#562a2438',7,[7,10]);
  stroke('#fff0ca',3.8,[7,10]);
 }
 function star(x,y,size){
  g.beginPath();
  for(let k=0;k<8;k++){
   const a=k*Math.PI/4,r=size*(k%2?.38:1);
   g.lineTo(x+r*Math.sin(a),y+r*Math.cos(a)*1.2);
  }
  g.closePath();fill('#ffcf68');
 }
 function cutout(p,col){
  g.save();g.translate(0,4);g.fillStyle='#75362655';g.fill(p);g.restore();
  g.fillStyle=col;g.fill(p);
  g.lineWidth=3;g.strokeStyle='#59312266';g.stroke(p);
  g.lineWidth=2;g.setLineDash([4,6]);g.strokeStyle='#fff3c2';g.stroke(p);g.setLineDash([]);
 }
 g.fillStyle=second?'#d95958':'#109b96';g.fillRect(0,0,512,448);
 if(!second){
  // A sleepy ginger kitten and tiny embroidered stars.
  for(let y=0;y<10;y++)for(let x=0;x<12;x++){
   ellipse(x*47+(y%2?22:0),y*48,5,5,'#d5fff830');
  }
  for(const [x,y,s] of [[110,190,21],[235,86,10],[395,116,18],[385,312,18],[145,332,13]])star(x,y,s);
  trim();
  const cat=new Path2D('M161 208 Q138 80 177 112 L220 147 Q252 138 290 147 L338 112 Q370 95 351 210 C412 361 101 360 161 208Z');
  cutout(cat,'#ffb44c');
  for(let i=-1;i<=1;i++)ellipse(256+i*24,161,7,i?14:23,'#cc6126');
  for(const s of [-1,1]){
   const x=256+s*73;
   g.beginPath();g.moveTo(x-s*17,160);g.quadraticCurveTo(x+s*19,113,x+s*11,174);g.closePath();fill('#f78065');
   ellipse(256+s*61,255,22,10,'#fd715f');
   ellipse(256+s*20,255,29,21,cream);
   g.beginPath();g.moveTo(256+s*24,220);g.quadraticCurveTo(256+s*43,238,256+s*58,217);stroke(brown,9);
   g.beginPath();g.moveTo(256,248);g.quadraticCurveTo(256+s*5,270,256+s*21,258);stroke(brown,6);
   for(let k=0;k<2;k++){
    g.beginPath();g.moveTo(256+s*78,241+k*16);g.lineTo(256+s*117,236+k*30);stroke(brown,5);
   }
  }
  ellipse(256,244,10,7,brown);
 }else{
  // Warm gingham, raised piping and a four-toed paw cut from cream felt.
  for(let k=-1;k<9;k++){
   g.fillStyle='#ffefe537';
   g.fillRect(10+k*72,0,31,448);g.fillRect(0,0+k*63,512,28);
  }
  trim();
  g.save();g.translate(254,212);g.rotate(-.12);
  const patch=new Path2D('M-77 8 C-135 -45 -66 -120 -37 -90 C-25 -153 27 -144 44 -102 C85 -126 108 -98 108 -58 C164 -53 151 22 102 34 C128 110 43 133 7 108 C-71 155 -132 102 -77 8Z');
  cutout(patch,cream);
  const ink='#a64c38';
  const pad=new Path2D('M-51 30 C-22 1 -29 -17 4 -17 C35 -17 31 4 63 34 C93 84 51 98 21 83 Q6 77 -11 83 C-73 103 -83 62 -51 30Z');
  g.fillStyle=ink;g.fill(pad);
  for(const [x,y,a] of [[-76,-30,-.4],[-26,-72,-.17],[31,-72,.16],[84,-30,.36]])ellipse(x,y,20,28,ink,a);
  g.restore();
  for(const [x,y] of [[116,123],[398,309]]){
   for(let k=0;k<6;k++)ellipse(x+Math.sin(k*1.047)*18,y+Math.cos(k*1.047)*18,9,14,cream,-k*1.047);
   ellipse(x,y,11,11,'#e7972d');
  }
 }
 let seed=735;
 const img=g.getImageData(0,0,512,448);
 for(let i=0;i<img.data.length;i+=4){
  const x=i/4%512,y=i/2048|0;
  seed=seed*16807%2147483647;
  const d=(seed/2147483647-.5)*24+((x%4<2)!==(y%4<2)?7:-7);
  for(let ch=0;ch<3;ch++)img.data[i+ch]+=d;
 }
 g.putImageData(img,0,0);
 const tex=new T.CanvasTexture(c);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;return tex;
}

function cushionMesh(T,hw,hh,z0,second){
 const uv=[],points=[],indices=[],colors=[];
 const nx=40,ny=34;
 const raised=Math.min(hw,hh)*.355;
 // Pillow loft and puckering where the two sides join.
 function sample(u,v,sign){
  const a=Math.abs(u),b=Math.abs(v),ex=1-a,ey=1-b;
  const dome=Math.pow(Math.max(0,(1-a**2.9)*(1-b**2.9)),.51);
  const top=Math.cos(7.4*u+.84*v)**10*Math.exp(-((ey-.12)**2)/.020);
  const side=Math.sin(7.8*v-1.8*u)**10*Math.exp(-((ex-.11)**2)/.022);
  const wrinkle=(top+side)*dome;
  const pinch=(a*b)**10*.047;
  return [hw*u*(.966+.025*b*b-pinch+.007*Math.sin(v*5)*a),
    hh*v*(.961+.026*a*a-pinch-.006*Math.sin(u*7)*b),
    z0+raised*(.085*Math.sin(u*2.3+v)*Math.max(a,b)+.22*(a*b)**4+sign*(dome-.215*wrinkle))];
 }
 for(let face=0;face<2;face++){
  const start=points.length/3;
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx*2-1,v=j/ny*2-1,z=sample(u,v,face?-1:1);
   points.push(...z);uv.push(i/nx,face?0:j/ny);
   // Low-frequency occlusion under the sewn edge and inside each pleat.
   // This travels with the print; the room lights still shade changing normals.
   const loft=Math.max(0,Math.min(1,(z[2]-z0)/raised));
   const edge=Math.max(Math.abs(u),Math.abs(v));
   const tint=face?.64:.52+.54*loft-.14*Math.exp(-((edge-.89)**2)/.0028);
   colors.push(tint,tint,tint);
   const k=start+j*(nx+1)+i;
   if(j<ny&&i<nx){
    if(face)indices.push(k,k+nx+1,k+1,k+nx+1,k+nx+2,k+1);
    else indices.push(k,k+1,k+nx+1,k+nx+1,k+1,k+nx+2);
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setIndex(indices);geo.computeVertexNormals();
 const cloth=new T.MeshStandardMaterial({
  color:typeof document==='undefined'?(second?'#ff9067':'#57bda8'):'#ffffff',
  roughness:.93,map:clothPrint(T,second),vertexColors:true
 });
 const seam=[];
 for(let i=0;i<4;i++)for(let k=0;k<24;k++){
  const t=k/12-1;
  const [u,v]=[[t,-1],[1,t],[-t,1],[-1,-t]][i];
  seam.push(new T.Vector3(...sample(u,v,1)));
 }
 const piping=new T.TubeGeometry(new T.CatmullRomCurve3(seam,true),144,Math.min(hw,hh)*.034,7,true);
 return {geo,piping,cloth};
}

// An analytic soft-body skin on top of the rigid collision footprint. Every
// frame starts from the same rest vertices. Piping shares the exact same map.
export function makeCushion(K,parent,item,index=0){
 const {T,group,mesh}=K;
 const hw=item.w*.493,hh=item.h*.493,z0=Math.min(hw,hh)*.38;
 const {geo,piping,cloth}=cushionMesh(T,hw,hh,z0,index%2);
 const root=group(parent);
 mesh(root,geo,cloth);mesh(root,piping,index%2?'#ffda8c':'#fff1c2',.0,0,0,.86);
 const surfaces=[geo,piping].map(geometry=>{
  const pos=geometry.attributes.position;
  pos.setUsage(T.DynamicDrawUsage);
  geometry.computeBoundingSphere();geometry.boundingSphere.radius*=1.5;
  return {geometry,pos,rest:pos.array.slice()};
 });
 let lastTime=-1,prevX=0,prevY=0,dirty=true;
 function update({load:weight=0,loadX=0,loadY=0,grab=0,press=0,nx=0,ny=0,gx=0,gy=0,dx=0,dy=0,soft=.7,t=0,land=0}={}){
  const dt=lastTime<0||lastTime>t?.06:Math.min(.12,t-lastTime);
  lastTime=t;
  prevX+=(dx-prevX)*(1-Math.exp(-dt*19));prevY+=(dy-prevY)*(1-Math.exp(-dt*19));
  const active=soft>0&&Math.abs(prevX)+Math.abs(prevY)+grab+press+weight+Math.abs(land)>.001;
  if(!active&&!dirty)return;
  const force=press*soft;
  for(const {geometry,pos,rest} of surfaces){
   if(!active)pos.array.set(rest);
   else for(let i=0;i<rest.length;i+=3){
    const x=rest[i],y=rest[i+1],z=rest[i+2],u=x/hw,v=y/hh,h=z/z0-1;
    const d=u*nx+v*ny,side=u*ny-v*nx;
    // An edge folds down against the contact. The adjacent filling gathers
    // into a higher ridge, while the opposite edge stays almost stationary.
    const load=force*Math.exp(-1.3*side*side);
    const edge=load*Math.exp(-6*(d-.96)**2);
    const bulge=load*Math.exp(-13*(d-.44)**2);
    const pick=grab*soft*Math.exp(-3.9*((u-gx)**2+(v-gy)**2));
    // Preserve the contact seam as the cushion is squeezed. The upper
    // shoulder retracts but the two edges must not appear to float apart.
    const seam=press*Math.max(0,Math.min(1,(d-.56)*2.45));
    const drag=soft*(1+.42*h)*(1-.87*pick)*(1-seam);
    const shift=edge*.142*Math.max(0,h-.075)-.025*bulge-
      seam*Math.min(.017,Math.max(0,(nx?.981:.977)-d));
    pos.array[i]=x-hw*(nx*shift+.102*prevX*drag+.049*(u-gx)*pick*(1-seam));
    pos.array[i+1]=y-hh*(ny*shift+.102*prevY*drag+.049*(v-gy)*pick*(1-seam));
    // Only the top surface compresses under a supported pillow.
    const down=weight*soft*Math.max(0,h)*Math.exp(-1.15*((u-loadX)**2+(v-loadY)**2));
    pos.array[i+2]=Math.max(.32,z+z0*(-.38*down+pick*(.52+.22*h)-edge*(.27+.42*h)+bulge*.36*(.7+h*.3)
     -land*soft*.34*Math.pow(Math.max(0,h),1.6)));
   }
   pos.needsUpdate=true;
   geometry.computeVertexNormals();
  }
  dirty=active;
 }
 return {root,update};
}
