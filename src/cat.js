// Apricot, an original little studio assistant.
export function apricot(K,world){
 const {T,mesh,ball,group,mat,shade,tube}=K;
 const root=group(world),head=group(root,0,65,93);
 const butter='#fff0ce',coat='#fa9837',dark='#501e19',stripe='#c4531b';
 const fur=new T.MeshStandardMaterial({vertexColors:true,roughness:.86});
 const skull=new T.SphereGeometry(1,112,84),pos=skull.getAttribute('position'),colors=[];
 const fade=(v,w=1)=>T.MathUtils.smoothstep(v,-w,w);
 for(let i=0;i<pos.count;i++){
  let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
  let a=Math.abs(x),f=fade(-.14-y-.28*a+.45*Math.exp(-a*a*13),.066);
  const c=new T.Color(coat).lerp(new T.Color(butter),f*fade(z));
  for(let j=-1;j<=1;j++){
   const dx=(x-j*(.235+.024*y))/.067, dy=(y-(1+Math.abs(j)*.12))/.49;
   c.lerp(new T.Color(stripe),.85*(1-fade(dx*dx+dy*dy-1,.22))*fade(z,.3));
  }
  for(let j=0;j<2;j++){
   const dx=(a-.99)/.215,dy=(y-.12+j*.21-.35*(a-.8))/.074;
   c.lerp(new T.Color(stripe),.8*(1-fade(dx*dx+dy*dy-1,.25)));
  }
  c.lerp(new T.Color('#ff9763'),Math.exp(-((a-.60)**2/.025+(y+.19)**2/.023))*fade(z,.3)*.89);
  colors.push(c.r,c.g,c.b);
  pos.setXYZ(i,x*112*(1-.105*y),y*87,z*78);
 }
 skull.setAttribute('color',new T.Float32BufferAttribute(colors,3));skull.computeVertexNormals();
 mesh(head,skull,fur);
 const eyes=[],ears=[],paws=[],smiles=[];
 const eyeBlack=mat('#240e0a',.18),white=new T.MeshBasicMaterial({color:0xfffefa});
 function ear(side){
  const ear=group(head,side*69,46,-5);
  const edge=new T.Shape();
  edge.moveTo(-40,-13);edge.bezierCurveTo(-45,4,-20,50,-9,59);edge.quadraticCurveTo(0,68,10,59);
  edge.bezierCurveTo(27,44,48,1,38,-15);edge.bezierCurveTo(24,-38,-31,-38,-40,-13);
  const geo=new T.ExtrudeGeometry(edge,{depth:7,bevelThickness:11,bevelSize:9.5,bevelSegments:8,curveSegments:14});
  mesh(ear,geo,coat,0,0,0,.83);
  mesh(ear,geo,'#ff9374',0,6,11,.79).scale.set(.68,.72,.72);
  ear.rotation.z=-side*.43;ear.rotation.x=-.18;ears.push(ear);
 }
 for(const side of [-1,1]){
  ear(side);
  const anchor=group(head,side*43,-5,70);
  anchor.rotation.y=side*.228;
  ball(anchor,0,0,1,20.3,23.2,9,'#5e301b',.51);
  ball(anchor,0,-.6,3,19.7,21.6,9.5,eyeBlack);
  ball(anchor,0,-5,7,16.8,16.3,6,'#aa5a22',.33);
  const pupil=group(anchor,0,-1,7.3);
  ball(pupil,0,0,1,15.6,18.6,7,'#1a0b12',.14);
  ball(pupil,-6,7,7.6,5.1,5.1,2.7,white);
  ball(pupil,5,-7,7.5,2.1,2.1,1.8,white);
  eyes.push([anchor,pupil]);
  const arc=tube(head,[[side*27,-8,75],[side*43,1,75],[side*58,-8,70]],2.7,dark);
  arc.visible=false;smiles.push(arc);
  tube(head,[[side*32,28,68.5],[side*40,30,67],[side*47,27,65]],2.1,'#ac4a18',.8);
  ball(head,side*14,-23,72,21,18,13,butter,.86);
  for(let k=0;k<3;k++)ball(head,side*(19+k%2*6),-23+4*(k-1),84-(k%2)*1.6,1.1,1.1,1,'#bc7848');
  tube(head,[[0,-26,85],[side*5,-31,85],[side*12,-31,84.8],[side*16,-27,85]],1.6,dark,.74);
  for(let k=0;k<2;k++){
   tube(head,[[side*74,-23-k*9,52],[side*99,-20-k*14,44],[side*128,-14-k*24,31]],1.35,'#fff4de',.78);
  }
  const paw=group(root,side*86,-4,77);
  paws.push(paw);
  ball(paw,0,13,-25,32,35,31,coat,.8);
  ball(paw,0,1,0,30,24,22,butter,.68);
  for(let j=-1;j<=1;j++){
   ball(paw,j*14,-9+Math.abs(j)*1.9,6,12.6,15.2,15.4,butter,.72);
  }
 }
 ball(head,0,-40,60,16,11,8,butter,.84);
 ball(head,0,-20,85,9,6.2,6,'#a93f36',.31);
 ball(head,-2,-18,90,2.5,1.3,.8,'#ffc1b0');
 ball(head,0,-24,85,4.2,5,4,'#a93f36');
 const hip=ball(root,0,39,38,96,67,49,coat,.7);
 shade(root,5,26,.4,194,140,70,24,.38);
 for(let i=0;i<3;i++){
  let tuft=ball(head,-14+i*14,81,7,10,18-i*2,9,coat,.8);tuft.rotation.z=-.64+i*.22;
 }
 return {root,head,pose(t,joy,dx,dy,still){
  const blink=still?1:Math.min(1,.08+Math.abs(t%5.6-4.45)*11),smile=joy>.34;
  eyes.forEach(([lid,eye],i)=>{
   lid.visible=!smile;smiles[i].visible=smile;
   lid.scale.y=blink;eye.position.x=dx*1.6;eye.position.y=-2+dy*1.1;
   ears[i].rotation.z=(i?1:-1)*(-.43+.13*joy);
  });
  if(!still){
   head.rotation.z=.043*Math.sin(t*.85)-dx*.047+joy*.09;
   head.rotation.y=dx*.103;
   head.rotation.x=.19+dy*.022-.10*joy;
   head.position.y=65+1.9*Math.sin(t*2.04)+joy*13;
  }else head.rotation.x=.19;
 }};
}
