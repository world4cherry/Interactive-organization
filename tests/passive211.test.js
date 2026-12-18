import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {drawingScene,tableGoal} from '../src/drawing/scene.js';
import {defaults} from '../src/drawing/settings.js';
import {anchor} from '../src/manipulation/rod.js';
import {sets} from '../src/drawing/examples.js';
import {stroke,trialStep} from '../src/drawing/trial.js';

function start(key,patch={},index=0,u=.5){
 const settings={...defaults,...patch},s=new PlaySession(drawingScene(settings,key));
 const q=s.items[index],a=anchor(q,u);
 assert.ok(s.begin(q.id,a.x,a.y,{hit:{u,v:0}}));
 return s;
}
function play(key,patch={},n=stroke.samples){
 const s=start(key,patch),p=s.items[0];
 let v;
 for(let i=1;i<=n;i++){
  v=n===stroke.samples?trialStep(s,i):s.move(p.x,p.y+stroke.dy*i/n);
  assert.ok(v.valid&&s.goal.valid);
  assert.ok(Math.abs(v.items[1].angle)<=(patch.yawLimit??defaults.yawLimit)+1e-6);
 }
 return v;
}
const amount=(key,p,n)=>play(key,p,n).items[1].angle;

test('S2.1.1 · 同距左端至右端，越靠边偏转越多，中央只平移',()=>{
 const [l,a,c,b,r]=Object.keys(sets.impact).map(key=>amount(key));
 assert.ok(l<a&&a<-2&&b>2&&b<r&&r>6);
 assert.equal(c,0);assert.ok(Math.abs(a+b)<.1);
 const mid=play('center');
 assert.ok(mid.items[1].y>380);
 assert.equal(mid.effect.impact.total,0);
});

test('S2.1.1 · 同一 110 格笔尖推移按 1、5、22、100 个采样输入保持接近',()=>{
 for(const key in sets.impact){
  const once=amount(key,{},1);
  for(const n of [5,22,100])assert.ok(Math.abs(amount(key,{},n)-once)<.25);
 }
});

test('S2.1.1 · 开关、强度、中心保护、单次上限随参数变化，未接触时无偏转',()=>{
 assert.equal(amount('rightEnd',{passive:false}),0);
 assert.equal(amount('rightEnd',{yawPower:0}),0);
 assert.equal(amount('rightMid',{yawDead:.5}),0);
 assert.ok(amount('rightEnd',{yawPower:.2})<amount('rightEnd',{yawPower:.8}));
 assert.ok(Math.abs(amount('rightEnd',{yawLimit:3})-3)<1e-5);
 const s=start('leftEnd'),q=s.items[0];
 const v=s.move(q.x,q.y+26);
 assert.equal(v.effect.impact,null);
 assert.deepEqual(v.items[1],s.committed[1]);
});

test('S2.1.1 · 反向脱离不回弹，撤销、取消可完整恢复两个姿态',()=>{
 const s=start('rightEnd'),base=s.committed;
 const v=trialStep(s,22),{x,y}=s.hand.point;
 assert.ok(v.items[1].angle>5);
 const release=s.move(x,y-10);
 assert.deepEqual(release.items[1],v.items[1]);
 assert.ok(s.end()&&s.steps===1);
 assert.deepEqual(s.items,release.items);
 assert.ok(s.undo());assert.deepEqual(s.items,base);
 const r=start('leftMid');
 trialStep(r,22);r.cancel();
 assert.equal(r.steps,0);assert.equal(r.items[1].angle,0);
});

test('S2.1.1 · 直推、贴墙和多笔连推的位移、压力与关闭偏转相同',()=>{
 for(const name of ['parallel','chain','tight','opposed','groups']){
  const a=start(name),b=start(name,{passive:false});
  for(let i=1;i<=35;i++){
   const p=a.committed[0];
   const x=p.x+(name==='opposed'?i*9:0),y=p.y+(name==='opposed'?0:i*12);
   const q=a.move(x,y),v=b.move(x,y);
   assert.deepEqual(q.items,v.items);
   for(const key of ['pressure','blocked','pushed','limit'])assert.deepEqual(q.effect[key],v.effect[key]);
  }
 }
});

test('S2.1.1 · 错位连推默认保护，开启传递后全桌合法并仍只记一步',()=>{
 const a=start('relay'),b=start('relay',{passive:false}),c=start('relay',{yawChain:1});
 const initial=c.items;
 for(let i=1;i<=18;i++){
  const x=initial[0].x,y=initial[0].y+i*5;
  assert.deepEqual(a.move(x,y).items,b.move(x,y).items);
  const v=c.move(x,y);assert.ok(tableGoal(v.items,defaults).valid);
 }
 assert.equal(a.items[1].angle,0);
 assert.ok(c.items[1].angle>2);
 assert.ok(c.end()&&c.steps===1);
 assert.ok(c.undo());assert.deepEqual(c.items,initial);
});

test('S2.1.1 · 主动拨笔可让邻笔转动，支点不动，不越过转动禁止和推动限制',()=>{
 for(const patch of [{},{turnPush:0},{pushLimit:0}]){
  const s=start('arc',patch,0,.94),a=s.items[0],pt=s.hand.point;
  const v=s.move(pt.x,pt.y+110),pivot=anchor(v.items[0],0);
  assert.equal(v.effect.kind,'turn');
  assert.ok(Math.hypot(pivot.x-a.x+114,pivot.y-a.y)<1e-6);
  assert.ok(s.goal.valid);
  if(Object.keys(patch).length)assert.deepEqual(v.items[1],s.committed[1]);
  else assert.ok(Math.abs(v.items[1].angle)>.15);
 }
});

test('S2.1.1 · 拿起跨越不施加转矩，重叠落点无效',()=>{
 const s=start('rightEnd'),before=s.committed;
 s.lift();
 const v=trialStep(s,22);
 assert.equal(v.effect.kind,'carry');assert.equal(v.effect.impact,null);
 assert.equal(v.valid,false);
 assert.equal(s.end(),false);assert.equal(s.committed,before);
});
