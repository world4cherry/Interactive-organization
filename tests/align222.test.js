import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studioScene} from '../src/studio/scene.js';
import {PlaySession} from '../src/session.js';
import {alignmentSettings,matchNeighbour} from '../src/studio/align.js';
import {chooseSnap,snapCost} from '../src/manipulation/snap.js';
import {anchor} from '../src/manipulation/rod.js';
import {groupOrders} from '../src/studio/order.js';

const pair=[[735,354,-180],[735,398,-180]];
const setup=(d=44)=>[[144,140],[144,140+d],[144,140+2*d],...pair];
function carry(pts,index,{origin=[444,236],params={}}={}){
 const scene=studioScene(params),s=new PlaySession(scene);
 const items=scene.make().map((p,i)=>{
  const [x,y,angle=0]=pts[i];return {...p,x,y,angle};
 });
 const [x,y]=origin;
 assert.ok(s.apply(items.map((p,i)=>i===index?{...p,x,y}:p)));
 const before=s.committed;
 assert.ok(s.begin(items[index].id,x,y)&&s.lift());
 function place(tx=items[index].x,ty=items[index].y){
  const v=s.move(tx,ty);
  for(const [i,q] of v.items.entries())if(i!==index)assert.deepEqual(q,before[i]);
  return v;
 }
 function commit(v){
  const {items,valid}=s.hand.engine.release(v);
  s.cancel();
  assert.ok(valid&&s.apply(items));
  assert.deepEqual(s.items,v.items);
  const goal=s.goal;
  assert.ok(s.undo()&&s.committed===before);
  return goal;
 }
 return {place,commit,s,items,scene};
}

test('R1 · 两侧等距插入，32 到 56 格全部保留，预览、落点与撤销一致',()=>{
 for(let d=32;d<=56;d++)for(const align of [false,true]){
  const {place,commit,items}=carry(setup(d),1,{params:{align}});
  const v=place();
  assert.deepEqual(v.items,items);
  assert.ok(commit(v).ready);
 }
});

test('R1 · 中插先看两侧，邻笔数组次序、逼近方向和另一组压纸都不影响对齐',()=>{
 const pts=setup(38);pts[3]=[455,165,0];
 const {place,commit,scene,items}=carry(pts,1);
 const a=place(151,174),b=place(141,182);
 assert.ok(a.effect.aligned&&b.effect.aligned);
 assert.deepEqual(a.items,b.items);
 assert.deepEqual(a.items[1],items[1]);
 const q={...items[1],y:182};
 const found=matchNeighbour([items[2],q,items[0],...items.slice(3)],q,scene.evaluate);
 assert.equal(found.pose.y,178);
 assert.ok(groupOrders(b.items).find(r=>r.group.includes(b.items[1])).order.neat);
 const goal=commit(b);
 assert.ok(goal.covered&&!goal.ready);
});

test('R1 · 从两端加入均沿用实际间距，拖出范围解除辅助并保持原始抓点',()=>{
 for(const [i,dy] of [[0,-3],[2,3]]){
  const {place,commit,items}=carry(setup(39),i);
  const v=place(148,items[i].y+dy);
  assert.ok(v.effect.aligned);
  assert.deepEqual(v.items,items);
  const free=place(215,items[i].y);
  assert.ok(!free.effect.aligned);
  assert.equal(free.items[i].x,215);
  assert.equal(free.effect.grip.x,215);
  assert.ok(commit(place(145,items[i].y+dy)).ready);
 }
});

test('R1 · 两种均匀扇形不拉直，局部扇形也不受另一组压纸影响',()=>{
 for(const sign of [-1,1])for(const n of [3,5]){
  const pts=Array.from({length:n},(_,i)=>[40+48*i,250,90+sign*(i-(n-1)/2)*4]);
  if(n===3)pts.push([455,190],[455,234]);
  for(const i of [0,1,n-1]){
   const {place,commit,items}=carry(pts,i,{origin:[840,300]});
   const v=place();
   assert.ok(!v.effect.aligned);
   assert.deepEqual(v.items,items);
   const goal=commit(v);
   assert.equal(goal.ready,n===5);
   assert.equal(goal.covered,n===3);
  }
 }
});

test('R1 · 辅助不能把彩铅带出桌沿或带上画纸，不以成品门槛阻碍手动悬空',()=>{
 for(const y of [492,493,504]){
  const pts=setup();pts[3]=[735,460,-180];pts[4]=[735,y,-180];
  const {place,commit}=carry(pts,4);
  const v=place();
  assert.equal(v.items[4].y,y);
  assert.ok(!v.effect.aligned);
  assert.equal(commit(v).ready,y<504);
 }
 const pts=setup();pts[3]=[444,94];pts[4]=[444,127];
 const {place,commit}=carry(pts,4);
 const v=place();
 assert.ok(!v.effect.aligned&&!commit(v).covered);
});

test('R1 · 捕获范围、角差、位移、横向修正与默认间距独立于过关条件',()=>{
 const pts=setup();pts[4]=[740,404,-175];
 const configs=[{}, {snapAngle:3}, {snapReach:47}, {snapSide:5}, {snapDistance:5}, {snapPitch:46}];
 for(const params of configs){
  const {place,commit}=carry(pts,4,{params});
  const v=place();
  assert.equal(!!v.effect.aligned,params===configs[0]||!!params.snapPitch);
  if(params.snapPitch)assert.equal(v.items[4].y,400);
  assert.ok(commit(v).ready);
 }
 const params={snapAngle:4};
 const {place}=carry(pts,4,{params});
 params.snapAngle=10;
 assert.ok(!place().effect.aligned);
 assert.deepEqual(alignmentSettings({snapAngle:100,snapSide:-1},{snapReach:55}),
  {snapAngle:20,snapSide:1,snapDistance:18,snapPitch:44,snapReach:55});
});

test('R1 · 代价按位移和角差归一，稳定选择不保留失效目标',()=>{
 const raw={x:0,y:0,angle:179},limit={snapAngle:4,snapDistance:10,snapSide:4};
 assert.ok(Math.abs(snapCost(raw,{x:5,y:0,angle:-179},limit)-Math.SQRT1_2)<1e-8);
 assert.equal(snapCost(raw,{x:0,y:5,angle:179},limit),Infinity);
 assert.equal(snapCost(raw,{...raw,angle:0},limit),Infinity);
 assert.equal(snapCost(raw,raw,{...limit,snapAngle:0}),0);
 const a={priority:1,key:'a',score:.5},b={...a,key:'b',score:.55};
 assert.equal(chooseSnap([b,a]),a);
 assert.equal(chooseSnap([a,b],'b'),b);
 assert.equal(chooseSnap([a,{...b,score:Infinity}],'b'),a);
 assert.equal(chooseSnap([],'a'),null);
});

test('R1 · 辅助开关与极值参数对拨端、笔身推移和五支连推逐帧无影响',()=>{
 for(const turn of [false,true]){
  function start(align){
   const scene=studioScene({align,snapAngle:20,snapDistance:30,snapSide:20,snapReach:80});
   const s=new PlaySession(scene);
   if(!turn)assert.ok(s.apply(s.items.map((q,i)=>({...q,x:420,y:100+44*i,angle:0}))));
   const first=s.items[turn?2:0],a=anchor(first,turn?1:.5);
   assert.ok(s.begin(first.id,a.x,a.y));
   return {s,move:d=>s.move(a.x,a.y+d)};
  }
  const on=start(true),off=start(false);
  let pushed=0;
  for(let n=1;n<=10;n++){
   const d=n*(turn?5:16);
   const v=on.move(d);
   assert.deepEqual(v,off.move(d));
   assert.ok(!v.effect.aligned);
   pushed=Math.max(pushed,v.effect.pushed.length);
  }
  assert.equal(on.s.hand.view.effect.kind,turn?'turn':'push');
  if(!turn)assert.equal(pushed,4);
  assert.ok(on.s.end()&&off.s.end());
  assert.deepEqual(on.s.committed,off.s.committed);
 }
});
