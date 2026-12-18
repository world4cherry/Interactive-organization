import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findSeam,insert} from '../src/arrange/seams.js';
import {beginReading,restFlat,rack} from '../src/reading/handling.js';
import {initPhysics,checkStability} from '../src/reading/physics.js';
import {createReading,resolve,defaults} from '../src/reading/rules.js';
import {checkSurface} from '../src/reading/surfaces.js';

await initPhysics();
const fresh=()=>createReading().make();
const legal=items=>assert.deepEqual(checkSurface(items),{valid:true});
const idOrder=items=>rack(items).sort((a,b)=>a.x-b.x).map(b=>b.index);
const select=(a,k)=>a.find(b=>b.index===k);
const transfer=(a,n,leanEnabled=true)=>{
 const id='book'+n,offer=restFlat(a,id,'desk');
 const result=resolve(a,offer,id,{...defaults,leanEnabled});
 assert.ok(result.valid,result.reason);
 return result.items;
};
const points=[190,296,438,450,468,510,605,710];

test('S1.4 插缝 · 回归数据确实可在未改动的 S1.3 复现，关闭抽书扰动时原版可插入',()=>{
 for(const enabled of [true,false]){
  const source=transfer(fresh(),3,enabled);
  assert.equal(source[2].angle>20,enabled);
  const old=beginReading(source,'book3');
  old.lift();
  for(const x of points)assert.equal(old.move(x,280).valid,!enabled);
 }
});

test('S1.4 插缝 · 默认抽蓝书，原来被拒的八处全部能插入、结算和重载',()=>{
 const a=transfer(fresh(),3),original=structuredClone(a),b=a[3];
 for(const x of points){
  const seam=findSeam(a,b,x),v=insert(a,b,x,1);
  assert.ok(seam.open&&seam.fits&&v.valid,v.reason);
  assert.equal(v.target.x,seam.at);
  assert.equal(v.target.y,254);
  assert.equal(v.target.z,0);
  assert.equal(v.target.zone,'shelf');
  assert.equal(v.target.angle,0);
  assert.equal(v.effect.blocked,false);
  assert.equal(v.effect.progress,1);
  assert.deepEqual(v.effect.seam,seam);
  assert.deepEqual(v.items.map(q=>q.id),a.map(q=>q.id));
  assert.deepEqual(idOrder(v.items).filter(i=>i!==3),[0,1,2,4,5,6]);
  const final=resolve(a,v,b.id);
  assert.ok(final.valid,final.reason);
  legal(final.items);
  assert.deepEqual(checkStability(rack(final.items)),{valid:true});
  assert.doesNotThrow(()=>createReading().validate(final.items));
  assert.deepEqual(a,original);
 }
});

test('S1.4 插缝 · 仅扶正挡住蓝书的邻册，其他缝从另一侧借位时保留斜书',()=>{
 const a=transfer(fresh(),3),b=a[3];
 const v=insert(a,b,450,1);
 assert.deepEqual(v.effect.raised,['book2']);
 assert.equal(v.items[2].angle,0);
 assert.equal(v.target.x,450);
 assert.ok(v.contacts.some(c=>c.b==='book2'));
 for(const i of [0,1,4,5,6])assert.deepEqual(v.items[i],a[i]);
 for(const x of [190,605,710]){
  const alt=insert(a,b,x,1);
  assert.deepEqual(alt.effect.raised,[]);
  assert.deepEqual(alt.items[2],a[2]);
  assert.deepEqual(alt.items[4],a[4]);
  assert.ok(alt.contacts.length);
 }
});

test('S1.4 插缝 · 逐渐让路，手退回时书完全复位，同一瞄准点始终预告真实终点',()=>{
 const a=transfer(fresh(),3),b=a[3],angles=[];
 for(const p of [0,.25,.5,.75,1]){
  const v=insert(a,b,450,p);
  angles.push(v.items[2].angle);
  assert.equal(v.valid,p===1);
  assert.equal(v.effect.blocked,false);
  assert.equal(v.effect.progress,p);
  assert.equal(v.target.x,450);
  assert.equal(v.effect.contact,p>0);
  if(!v.valid)assert.deepEqual(v.items[3],b);
  legal(v.items);
 }
 for(let i=1;i<angles.length;i++)assert.ok(angles[i-1]>angles[i]);
 const reset=insert(a,b,450,0);
 assert.deepEqual(reset.items,a);
 assert.deepEqual(reset.contacts,[]);
});

test('S1.4 插缝 · 可调容差工作在真实缝口，宽缝位置由手控制，书脊居中受阻无连推',()=>{
 const a=transfer(fresh(),3,false),b=a[3];
 const centre=insert(a,b,141,1);
 assert.ok(!centre.valid&&centre.effect.blocked&&centre.reason);
 assert.deepEqual(centre.items,a);
 assert.deepEqual(centre.contacts,[]);
 const gap=findSeam(a,b,154);
 assert.deepEqual([gap.left,gap.right,gap.lo,gap.hi,gap.distance,gap.tolerance],
  ['book0','book1',183,198,29,30]);
 for(const [seamTolerance,ok] of [[0,false],[28,false],[29,true],[45,true]]){
  assert.equal(insert(a,b,154,1,false,{seamTolerance}).valid,ok);
  assert.equal(findSeam(a,b,154,{seamTolerance}).open,ok);
 }
 for(const x of [439,450,462]){
  const result=insert(a,b,x,1,false,{seamTolerance:0});
  assert.equal(result.target.x,x);
  assert.deepEqual(result.contacts,[]);
  assert.deepEqual(result.items.filter(p=>p.id!==b.id),rack(a));
 }
});

function packed(left){
 const a=transfer(fresh(),3,false);
 for(const b of rack(a)){b.x=left+b.w/2;left+=b.w}
 legal(a);
 return a;
}

test('S1.4 插缝 · 零缝双向均分与贴墙单向让位，左右尽头均可插入',()=>{
 for(const [start,deltaL,deltaR] of [[28,0,96],[154,-48,48],[352,-96,0]]){
  const a=packed(start),b=a[3],x=a[1].x+a[1].w/2;
  const v=insert(a,b,x,1);
  assert.ok(v.valid,v.reason);
  legal(v.items);
  for(const i of [0,1,2,4,5,6])assert.equal(v.items[i].x-a[i].x,i<2?deltaL:deltaR);
  assert.deepEqual(idOrder(v.items),[0,1,3,2,4,5,6]);
  for(const end of [28,872]){
   const extreme=insert(a,b,end,1);
   assert.ok(extreme.valid,extreme.reason);
   legal(extreme.items);
   assert.equal(extreme.target.x,end===28?76:824);
  }
 }
});

test('S1.4 插缝 · 架上平放书摞像固定边界，只推同侧，桌面另一册的位置不动',()=>{
 const a=fresh();
 Object.assign(a[0],{angle:90,x:220});
 Object.assign(a[1],{angle:-90,x:220,z:84,support:'book0'});
 Object.assign(a[2],{zone:'desk',angle:90,x:242,y:650,z:-72});
 Object.assign(a[3],{zone:'desk',angle:-90,x:242,y:650,z:16,support:'book2'});
 [a[4].x,a[5].x,a[6].x]=[430,516,603];
 legal(a);
 const b=a[3],cursor=findSeam(a,b,220);
 assert.ok(cursor.overFlat&&!cursor.open);
 const blocked=insert(a,b,220,1);
 assert.ok(!blocked.valid&&blocked.effect.blocked&&!!blocked.reason);
 const v=insert(a,b,471,1);
 assert.ok(v.valid,v.reason);
 legal(v.items);
 assert.equal(v.target.support,null);
 for(const i of [0,1,2,4])assert.deepEqual(v.items[i],a[i]);
 for(const i of [5,6])assert.equal(v.items[i].x,a[i].x+96);
 assert.equal(insert(a,a[2],471,1).valid,false);
 assert.equal(insert(a,a[0],471,1).valid,false);
});

test('S1.4 插缝 · 局部宽度不足不穿过平放书，手动保持原位，自动回架可改选另一侧',()=>{
 const a=fresh(),b=a[3];
 Object.assign(a[0],{x:460,angle:90});
 [a[1].x,a[2].x,a[4].x]=[74,164,249];
 Object.assign(a[3],{zone:'desk',angle:90,x:242,y:650,z:-72});
 Object.assign(a[6],{zone:'desk',angle:90,x:658,y:650,z:-72});
 legal(a);
 const v=insert(a,b,120,1);
 assert.equal(v.effect.seam.fits,false);
 assert.equal(v.effect.seam.space,19);
 assert.match(v.reason,/宽度不足/);
 assert.deepEqual(v.items,a);
 const restored=insert(a,b,120,1,true);
 assert.ok(restored.valid,restored.reason);
 assert.ok(restored.target.x>=659&&restored.target.y===218);
 legal(restored.items);
 for(const i of [0,1,2,4,6])assert.deepEqual(restored.items[i],a[i]);
});

test('S1.4 插缝 · 空架与仅剩一册都可指定落点，动作只改变被拿起的书',()=>{
 let a=fresh();
 for(const n of [3,4,5,2,6,0,1])a=transfer(a,n,false);
 const b=a[1];
 assert.ok(findSeam(a,b,370).empty);
 const first=insert(a,b,370,1);
 assert.ok(first.valid,first.reason);
 assert.equal(first.target.x,370);
 legal(first.items);
 for(const i of [0,2,3,4,5,6])assert.deepEqual(first.items[i],a[i]);
 const next=insert(first.items,a[0],650,1);
 assert.ok(next.valid,next.reason);
 assert.equal(next.target.x,650);
 assert.equal(next.items[1].x,370);
 legal(next.items);
});
