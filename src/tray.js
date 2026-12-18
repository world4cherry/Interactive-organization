import {batchSolid} from './toyShapes.js';
export function serviceTray(K,parent,{w,h}){
 const {group,T,box,mesh,ball}=K;
 const frame=group(parent);
 box(frame,0,0,5,w,h,10,26,'#9b4c2b',.41);
 box(frame,0,0,9,w-3,h-3,8,25,'#ec9951',.48);
 box(frame,0,0,12,w-14,h-14,3.5,19,'#ffcd80',.54);
 box(frame,0,0,13,w-24,h-24,2,15,'#fff2c7',.78);
 const lip=new T.Shape(),W=w/2-5,H=h/2-5,r=20;
 lip.moveTo(-W+r,-H);lip.lineTo(W-r,-H);
 for(const [x,y,a] of [[W-r,-H+r,-1],[W-r,H-r,0],[-W+r,H-r,1],[-W+r,-H+r,2]])
  lip.absarc(x,y,r,a*Math.PI/2,(a+1)*Math.PI/2,false);
 const curve=new T.CatmullRomCurve3(lip.getSpacedPoints(108).slice(0,-1).map(v=>new T.Vector3(v.x,v.y,14)),true);
 mesh(frame,new T.TubeGeometry(curve,180,4.9,10,true),'#c56e32',0,0,0,.41);
 for(const dir of [-1,1]){
  box(frame,dir*(w/2-6),0,18,12,86,8,5,'#94512f');
  for(const y of [-34,34])ball(frame,dir*(w/2-6),y,22,3,3,2,'#ffc65d',.28,.5);
 }
 batchSolid(T,frame);
 return frame;
}

export function marker(K,parent,p){
 const {T,group,box}=K,g=group(parent);
 const ink=new T.MeshBasicMaterial({color:'#fff5ab',depthTest:false,depthWrite:false,transparent:true,opacity:.94});
 const haze=ink.clone();haze.opacity=.14;
 const outline=ink.clone();outline.opacity=.69;
 const tile=(x,y,w,h,m=ink)=>{
  const o=box(g,x,y,.2,w,h,.3,0,m);o.castShadow=o.receiveShadow=false;
  o.renderOrder=m===ink?82:m===outline?81:80;
  return o;
 };
 const w=p.w+7,h=p.h+7;
 tile(0,0,w,h,haze);
 for(const dir of [-1,1]){
  tile(0,dir*h/2,w+6,6,outline);tile(dir*w/2,0,6,h+6,outline);
  tile(0,dir*h/2,w+3,3);tile(dir*w/2,0,3,h+3);
 }
 const cross=[];
 for(const d of [-1,1]){
  const line=Math.min(w,h,68)*.58;
  for(const o of [tile(0,0,line+4,10,outline),tile(0,0,line,6)]){
   o.rotation.z=d*.785;cross.push(o);
  }
 }
 g.visible=false;
 return (active,valid)=>{
  g.visible=active;
  if(!active)return;
  outline.color.set(valid?'#157059':'#fff6d6');
  ink.color.set(valid?'#ffffbd':'#d92c35');haze.color.set(valid?'#6fffc2':'#ff543e');
  cross.forEach(o=>o.visible=!valid);
 };
}
