import {garden} from './garden.js';
import {decor} from '../props.js';
import {timber} from '../kit.js';
import {apricot} from '../cat.js';
import {batchSolid} from '../toyShapes.js';

export function readingNook(K,world){
 const {T,group,box,ball,shade,mesh}=K;
 const room=group(world),oak=timber(K);
 const pine='#c77742',rim='#ffba6a',trim='#a7572d',cream='#ffe4b5';
 function plank(x,y,z,w,h,color,rx=0){
  const material=oak.clone();
  material.map=oak.map.clone();
  material.map.repeat.set(w/1380,h/1250);
  material.color.set(color);
  const obj=mesh(room,new T.PlaneGeometry(w,h),material,x,y,z);
  obj.castShadow=false;obj.rotation.x=rx;
  return obj;
 }
 // A low, open wooden rack. The inner face of the backstop is at y=128.
 plank(0,-1000,-72,6600,3000,'#f8ecd9');
 box(room,0,15,-39,994,420,49,19,trim,.59);
 box(room,0,7,-24,990,411,45,15,pine,.59);
 box(room,0,2,-9,986,396,17,8,rim,.55);
 plank(0,2,0,970,383,'#fff5ed');
 shade(room,0,0,-71,1010,438,36,36,.56);
 box(room,0,-198,-29,937,5,18,2,trim);
 box(room,0,-201,-29,898,4,10,2,rim);
 for(const side of [-1,1]){
  box(room,side*416,-25,-59,87,276,28,12,trim);
  ball(room,side*461,-201,-29,5,3,5,cream);
 }
 box(room,0,187,160,966,42,343,14,pine,.68);
 box(room,0,170,155,941,15,309,7,rim,.72);
 plank(0,162,159,929,298,'#e9b08c',Math.PI/2);
 box(room,0,185,337,978,48,34,13,rim);
 box(room,0,161,330,950,5,7,2,trim);
 for(const s of [-1,1]){
  box(room,s*469,179,160,35,52,349,15,rim);
  box(room,s*469,171,173,24,42,325,10,pine);
  for(const z of [31,298])ball(room,s*469,149,z,6,3.5,6,cream);
 }
 // Window, sill and a sunlit garden behind the reading table.
 garden(K,room);
 for(const s of [-1,1]){
  box(room,s*685,365,510,45,65,1220,10,cream);
  box(room,s*305,366,562,23,56,1180,8,'#ffecca');
 }
 box(room,0,351,505,5100,48,26,8,cream);
 box(room,0,360,30,5200,145,49,12,cream).castShadow=false;

 const props=decor(K);
 function place(name,x,y,z,size,angle=0){
  const o=props[name];room.add(o);o.position.set(x,y,z);o.rotation.z=angle;o.scale.setScalar(size);
 }
 place('plant',-617,16,-72,.98);
 place('mug',627,-95,-72,.97,-.24);
 place('notepad',-415,-414,-72,1.24,.23);
 place('clip1',-228,-305,-72,1.16,-.4);
 place('clip2',-226,-418,-72,1.1,.51);
 place('ruler',388,-507,-72,1.11,-.46);
 place('eraser',316,-340,-72,1.12,-.25);
 batchSolid(T,room);
 const cat=apricot(K,world);
 cat.root.scale.setScalar(.69);
 cat.root.position.set(0,183,303);
 return {cat};
}
