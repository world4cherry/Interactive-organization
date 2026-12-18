import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scenes,Desk,presets,script,validated,bounds} from '../src/model.js';
import {kit} from '../src/kit.js';
import {makeCushion,makeCup} from '../src/materials.js';
function check(ps){
 for(const a of ps){
  assert.ok(a.x-a.w/2>=bounds.left-1e-6&&a.x+a.w/2<=bounds.right+1e-6);
  assert.ok(a.y-a.h/2>=bounds.top-1e-6&&a.y+a.h/2<=bounds.bottom+1e-6);
  for(const b of ps)if(b!==a)assert.ok(
   a.z+a.depth<=b.z+1e-6||b.z+b.depth<=a.z+1e-6||
   Math.abs(a.x-b.x)>=(a.w+b.w)/2-1e-6||Math.abs(a.y-b.y)>=(a.h+b.h)/2-1e-6)
 }
}
test('TEC-04 所有场景预设动作、静止、整组撤销',()=>{
 for(const key in scenes)for(const preset of Object.values(presets))for(const kind of ['slow','fast','place','spacing']){
  const {start,id,points}=script(key,kind),d=new Desk(start);check(d.items);
  d.begin(id,points[0].x,points[0].y,preset);
  for(const [i,q] of points.entries()){
   const p=points[Math.max(0,i-1)];
   for(let f=1;f<=12;f++){
    const v=d.move(p.x+(q.x-p.x)*f/12,p.y+(q.y-p.y)*f/12);check(v.items);
   }
   const stop=d.items;assert.deepEqual(d.move(q.x,q.y).items,stop)
  }
  const candidate=d.items;
  if(d.end(true)){assert.deepEqual(d.committed,candidate);d.undo()}
  assert.deepEqual(d.committed,start)
 }
});
test('TEC-04 预设校验不接受不完整、阈值逆转或越界的参数',()=>{
 for(const v of Object.values(presets))assert.deepEqual(validated(JSON.parse(JSON.stringify(v))),v);
 for(const v of [null,{}, {...presets.A,snap:18},{...presets.B,soft:107},{...presets.A,volume:-1}])assert.throws(()=>validated(v))
});
test('UX-02 书架偏心抓取，顶墙后取消',()=>{
 const a=scenes.books.make(),d=new Desk(a);
 d.begin(a[0].id,115,249,presets.A);assert.deepEqual(d.items,a);
 d.move(828,249);assert.ok(d.items.at(-1).x>800);d.end(false);
 assert.deepEqual(d.items,a);assert.equal(d.history.length,0)
});
test('ART-01 局部压缩只影响受力侧，释放复原，形变参数可分档',()=>{
 const K=kit(),p=makeCushion(K,null,scenes.cloth.make()[0],0);
 const arr=p.root.children[0].geometry.attributes.position.array;
 const rest=arr.slice();
 function maxOffset(soft){
  p.update({soft,press:1,nx:1,ny:0,t:1});
  let near=0,far=0;
  for(let k=0;k<arr.length;k+=3){
   assert.ok(Number.isFinite(arr[k]+arr[k+1]+arr[k+2])&&arr[k+2]>0);
   if(rest[k]>80)near=Math.max(near,Math.abs(arr[k]-rest[k]));
   if(rest[k]<-80)far=Math.max(far,Math.abs(arr[k]-rest[k]))
  }
  assert.ok(far<.1);return near
 }
 const a=maxOffset(.54),b=maxOffset(.84);
 assert.ok(a>1&&b>a);assert.equal(maxOffset(0),0);
 p.update({grab:1,gx:.4,gy:-.2,t:1.2});assert.notDeepEqual(arr,rest);
 p.update({t:1.4});assert.deepEqual(arr,rest);
 console.log('垫面受力侧局部位移 A、B',a,b)
});
test('ART-01 玻璃保持刚性，内液随加速度晃动',()=>{
 const K=kit(),cup=makeCup(K,null,scenes.glass.make()[0]);
 const get=t=>cup.root.children[0].children.find(o=>o.geometry?.type===t).geometry.attributes.position.array;
 const shell=get('LatheGeometry'),liquid=get('CylinderGeometry');
 const a=shell.slice(),b=liquid.slice();cup.update({t:.04,dx:1,dy:.2});
 assert.deepEqual(shell,a);assert.notDeepEqual(liquid,b);
 for(let i=2;i<=120;i++)cup.update({t:i/25});
 assert.deepEqual(shell,a);assert.deepEqual(liquid,b)
});
test('TEC-03 多物体拖动，合法域、候选、提交与撤销 8 场景共 11200 次检查',()=>{
 let seed=981;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 for(const scene of Object.values(scenes))for(const conf of Object.values(presets)){
  const d=new Desk(scene.make());
  for(let j=0;j<50;j++){
   const before=d.committed,o=before[Math.floor(rand()*before.length)];
   d.begin(o.id,o.x+12,o.y-16,conf);
   for(let i=0;i<14;i++)check(d.move(rand()*930-15,rand()*555-23).items);
   const candidate=d.items;
   if(d.end(j%7!==0)){
    assert.deepEqual(candidate,d.committed);
    if(j%4===0){d.undo();assert.deepEqual(d.committed,before)}
   }
  }
 }
})
