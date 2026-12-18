import {footPivot} from './lean.js';
import {tableZ} from './arrangeView.js';
import {bookAssets} from '../bookAssets.js';
import {batchSolid,toyShapes} from '../toyShapes.js';
import {centreX,centreY} from './projection.js';

export function bindings(K,world){
 const {T,group,box,ball,shade}=K;
 const A=toyShapes(K),library=bookAssets(K,A);
 const glint=new T.MeshBasicMaterial({color:'#fff6bd'});
 const cloth={daisy:'#169883',fruit:'#e26451',planet:'#efa328',boat:'#4385c6',moon:'#815cbd',cat:'#c34039',rainbow:'#f29931'};
 function volume(item){
  const {w,h,depth,model}=item,half=w/2;
  const base=group(world),body=group(base);
  const spine=library.book(body,{model,w,h:depth+4});
  spine.rotation.x=Math.PI*.5;
  spine.position.set(0,43-h/2,depth/2);
  const reach=h-41;
  for(const side of [-1,1]){
   box(body,side*(half-5.5),20,depth/2,6,reach,depth,2.9,cloth[model],.51);
   box(body,side*(half-2.4),-h/2+56,depth/2,.95,3,depth-8,.4,A.gilt);
  }
  box(body,0,18.5,depth/2,w-17,reach-4,depth-9,3.1,'#ffe8bb',.76);
  // The book block, gilt edges, and ribbon are visible from above.
  for(let i=0;i<8;i++){
   const x=(i-3.5)*(w-22)/8+1.5*Math.sin(i*4);
   box(body,x,19,depth-4.5,i%3===1?1.6:.92,reach-10,1,.4,i%3?'#edc384':'#fff9db',.79);
  }
  const ribbon=group(body,(item.index%2?1:-1)*w*.19,0,depth-4.4);
  box(ribbon,0,61,0,13,53,1.85,.8,model==='boat'?'#ff755d':'#ffc152');
  box(ribbon,0,86,-7,13,2.4,16,.9,model==='boat'?'#ff755d':'#ffc152');
  // The front cover becomes visible when the volume is set down. Keep
  // this stamping inside the nominal width, even in a packed row.
  const cover=group(body,-half+2.52,12,depth/2);
  cover.rotation.y=-Math.PI/2;
  for(const side of [-1,1]){
   box(cover,side*(depth*.5-21),8,.22,2,82,1,.3,A.gilt);
   box(cover,0,side*41+8,.22,depth-40,2,1,.3,A.gilt);
   box(cover,side*68,0,.4,8,8,1,.3,A.gilt).rotation.z=Math.PI/4;
   for(const y of [-23,39])ball(cover,side*(depth*.5-35),y,.44,3.3,3.3,.86,A.gilt);
  }
  const badge=group(cover,0,8);
  badge.scale.z=.14;
  for(const r of [31,34])K.mesh(badge,new T.TorusGeometry(r,1.6,6,48),A.gilt,0,0,3);
  A.glint(badge,0,0,4,27,A.ivory);
  for(const s of [-1,1])A.glint(badge,s*19,s*16,4,9,A.gilt);
  const shadow=shade(base,0,-3,1,w+6,h-4,7,10,.49);
  shadow.material=shadow.material.clone();
  batchSolid(T,body);
  const shine=[];
  body.traverse(o=>{
   if(!o.isMesh||!o.material.emissive)return;
   o.material=o.material.clone();
   o.material.emissive.set('#ffdb87');o.material.emissiveIntensity=0;
   shine.push(o.material);
  });
  const spark=group(base,-w*.26,-h*.5-6,depth*.72);
  const big=A.glint(spark,0,0,0,14,glint),small=A.glint(spark,13,11,0,6,glint);
  for(const o of [big,small]){o.castShadow=false;o.receiveShadow=false}
  spark.rotation.x=Math.PI*.3;
  function draw(p,lift,shift,tilt,light,twinkle){
   base.position.set(p.x-centreX,centreY-p.y,0);
   const roll=p.turn*Math.PI*.5,angle=roll+tilt;
   const pivot=footPivot(w,angle);
   body.position.set(p.free?-depth*.5*Math.sin(angle):pivot.x,shift,lift+pivot.z);
   body.rotation.y=angle;
   const onDesk=p.y>492;
   shadow.position.z=onDesk?tableZ+1:1;
   shadow.scale.x=w+46+(depth-w)*p.turn;
   shadow.material.opacity=.46*Math.max(0,1-Math.max(0,lift-(onDesk?tableZ:0))/85);
   for(const mat of shine)mat.emissiveIntensity=light;
   spark.visible=twinkle>.05;
   if(spark.visible){spark.scale.setScalar(twinkle);spark.rotation.z=twinkle*.28}
  }
  return {body,draw};
 }

 function bookend(side){
  const node=group(world);
  const pine='#c26532',honey='#f6a94e',green='#21897e',cream='#ffe3ad';
  shade(node,side*28,0,.8,65,189,8,12,.51);
  box(node,side*28,0,11,56,186,22,7,pine);
  box(node,side*28,0,20,56,184,8,4,honey);
  box(node,side*10,2,118,20,172,236,9,green);
  box(node,side*10,2,235,21,173,10,5,cream);
  const arc=group(node,side*15,-32,22);
  arc.scale.x=side;arc.rotation.x=Math.PI/2;
  const fillet=new T.Shape();
  fillet.moveTo(0,0);fillet.lineTo(39,0);
  fillet.bezierCurveTo(19,23,6,48,4,120);fillet.lineTo(0,120);fillet.closePath();
  A.emboss(arc,fillet,0,honey,2,46);
  for(const y of [-62,64])ball(node,side*39,y,25,6,6,2,A.gilt);
  for(const z of [38,214])ball(node,side*10,-84,z,4.25,2.8,4.25,A.gilt);
  batchSolid(T,node);
  return node;
 }
 return {volume,bookend};
}
