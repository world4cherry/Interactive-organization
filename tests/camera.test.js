import test from 'node:test';
import assert from 'node:assert/strict';
import {OrthographicCamera,Vector3} from 'three';
import {neutralCamera,cameraSettings,projectDesk,deskHeight,readDepth,silhouette} from '../src/camera.js';

function near(a,b){assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`)}
const windows=[[960,800],[390,844],[320,568],[844,390]];
function eachView(run){
 for(const [width,height] of windows)for(const elevation of [30,45,69,90])
  for(const yaw of [-40,-17,0,21,40])for(const zoom of [75,100,145]){
   const rect={left:103,top:48,width,height};
   run(projectDesk(rect,{elevation,yaw,zoom}),rect,zoom);
  }
}

test('机位参数有限、可局部更新，超出范围时限幅',()=>{
 assert.deepEqual(cameraSettings(),neutralCamera);
 assert.deepEqual(cameraSettings({elevation:1,yaw:45,zoom:5}),{elevation:30,yaw:40,zoom:75});
 const c=cameraSettings({elevation:105,yaw:-94,zoom:189});
 assert.deepEqual(c,{elevation:90,yaw:-40,zoom:145});
 assert.deepEqual(cameraSettings({yaw:18,zoom:Infinity},c),{...c,yaw:18});
});
test('240 组视窗和机位的投影与 Three.js 一致，含正俯视及有高度的物件',()=>{
 const camera=new OrthographicCamera(-1,1,1,-1,10,5000);
 eachView((v,rect,zoom)=>{
  v.apply(camera);
  for(const [x,y,z] of [[0,0,0],[900,510,0],[0,510,0],[900,0,0],[450,255,90],[695,73,160]]){
   const [a,b]=v.xy(x,y,z);
   const [nx,ny]=v.ndc(a,b);
   const actual=new Vector3(x-450,255-y,z+deskHeight).project(camera);
   near(nx,actual.x);near(ny,actual.y);
   const p=v.point(a,b,z);
   near(p.x,x);near(p.y,y);
   if(!z&&zoom<=100)assert.ok(Math.abs(nx)<=1&&Math.abs(ny)<=1);
  }
 });
});
test('抓在支撑面和物件顶面所得桌面平移量相同',()=>{
 eachView(v=>{
  const drag=z=>{
   const a=v.point(328,441,z),b=v.point(376,292,z);
   return [b.x-a.x,b.y-a.y];
  };
  const [dx,dy]=drag(0),[u,w]=drag(138);
  near(dx,u);near(dy,w);
 });
});
test('侧面命中高度含支撑高度，触控扩边按像素衡量',()=>{
 const p={type:'book',x:450,y:255,w:156,h:195,z:50,depth:50};
 near(readDepth(p),90);
 eachView(v=>{
  for(const z of [50,78,100])near(silhouette(v,p,...v.xy(p.x,p.y,z)),0);
  const corner=v.xy(p.x+78,p.y-(v.angle>0?97.5:-97.5),60);
  near(silhouette(v,p,corner[0]+12,corner[1]),12);
 });
});
