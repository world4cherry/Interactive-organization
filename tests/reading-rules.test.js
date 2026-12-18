import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReading,resolve,defaults} from '../src/reading/rules.js';
import {rack,restFlat,stand,beginReading} from '../src/reading/handling.js';
import {initPhysics} from '../src/reading/physics.js';
import {canLift,placement} from '../src/reading/surfaces.js';
import {PlaySession} from '../src/session.js';
await initPhysics();
const fresh=(p=defaults)=>new PlaySession(createReading(p));
function transfer(session,n,settings=defaults,dest='desk'){
 const id='book'+n;
 const move=dest==='up'?stand(session.items,id):restFlat(session.items,id,dest);
 const proposal=resolve(session.items,move,id,settings);
 assert.ok(proposal.valid,proposal.reason);
 assert.ok(session.apply(proposal.items),id);
 return proposal.flight;
}
test('S1.3 场景 · 抽取和整次反应只占一步，扶正后无时钟或调参复斜',()=>{
 const p={...defaults},s=fresh(p),original=s.items;
 const f=transfer(s,3,p);
 assert.equal(s.steps,1);
 assert.equal(f.drive.power,.26);
 const tilted=s.items;
 assert.ok(tilted[2].angle>21&&tilted[2].angle<23);
 assert.equal(transfer(s,2,p,'up'),undefined);
 const stood=s.items;
 p.gravity=20;p.disturbance=.45;
 for(let i=0;i<600;i++)assert.ok(s.goal.ready);
 assert.equal(s.items,stood);assert.equal(stood[2].angle,0);
 s.undo();assert.deepEqual(s.items,tilted);
 s.undo();assert.deepEqual(s.items,original);assert.ok(!s.goal.ready);
});
test('S1.3 场景 · 两次实际移走支点，48° 后倒平，架内叠放，保存后恢复',()=>{
 const s=fresh();
 transfer(s,3);transfer(s,4);
 assert.ok(s.items[2].angle>47&&s.items[2].angle<51);
 assert.equal(transfer(s,5).drive.type,'release');
 assert.equal(s.items[2].angle,90);
 transfer(s,3,defaults,'shelf');
 assert.equal(s.items[3].z,88);
 assert.equal(canLift(s.items,'book2'),false);
 assert.ok(s.watch()&&s.review()&&s.save());
 const layout=s.saved;
 const t=fresh();assert.ok(t.loadSaved([...layout].reverse()));
 assert.deepEqual(t.items,layout);
});
test('S1.3 场景 · 七本抽出，无排序要求。回架、欣赏、确认与撤销',()=>{
 const s=fresh();
 for(const n of [3,4,5,2,6,0,1])transfer(s,n);
 assert.equal(s.steps,7);
 assert.equal(rack(s.items).length,0);
 const full=s.items;
 assert.ok(s.goal.ready&&s.save()&&s.edit());
 for(let i=0;i<7;i++){
  const top=s.items.find(b=>b.zone==='desk'&&canLift(s.items,b.id));
  transfer(s,top.index,defaults,'up');
 }
 assert.equal(rack(s.items).length,7);
 assert.ok(s.watch()&&s.review()&&s.edit());
 for(let i=0;i<7;i++)assert.ok(s.undo());
 assert.deepEqual(s.items,full);
});
test('S1.3 场景 · 关闭扰动和关拨倒都能平稳抽书，轻移仍可完成',()=>{
 for(const p of [{leanEnabled:false},{allowFall:false},{disturbance:0}]){
  const params={...defaults,...p},s=fresh(params);
  assert.equal(transfer(s,3,params),undefined);
  assert.ok(rack(s.items).every(b=>b.angle===0));
  s.undo();
  const b=s.items[3];
  s.begin(b.id,b.x,b.y);s.move(b.x,b.y-7);s.end();
  assert.ok(s.goal.ready&&s.items[3].y>300);
 }
});
test('S1.3 场景 · 左右书挡先过空程，向外拉回时不吸回整排',()=>{
 for(const side of [-1,1]){
  const s=fresh(),b=s.items[side===-1?0:6];
  const push=beginReading(s.items,b.id,null,{kind:'press',side});
  assert.deepEqual(push.move(b.x-side*8,b.y).items,s.items);
  const row=push.move(b.x-side*600,b.y);
  assert.equal(row.effect.contact,true);
  const outer=row.items[side===-1?6:0];
  assert.ok(Math.abs(outer.x-side*outer.w/2-(side===-1?872:28))<.01);
  assert.equal(row.items[0].index,0);
  assert.ok(s.apply(row.items));
  const again=beginReading(s.items,b.id,null,{kind:'press',side});
  assert.deepEqual(again.move(s.items[b.index].x+side*80,b.y).items,s.items);
 }
});
test('S1.3 场景 · 抽出、悬停、对缝和取消同属一次操作',()=>{
 const s=fresh(),before=s.items;
 s.begin('book3',450,342);s.lift();
 const hover=s.move(605,342);
 assert.deepEqual(hover.items,before);
 const preview=s.move(605,285);
 assert.ok(preview.effect.contact&&preview.effect.progress<1);
 s.cancel();assert.equal(s.items,before);assert.equal(s.steps,0);
 s.begin('book3',450,342);s.lift();const pose=s.move(605,235);
 assert.ok(pose.valid&&pose.items[3].x>pose.items[4].x);
 assert.ok(s.end());assert.equal(s.steps,1);
});
test('S1.3 场景 · 损坏存档、浮空、无支点、搬出越界均不覆盖作品',()=>{
 const s=fresh();transfer(s,3);assert.ok(s.save());
 const saved=s.saved;
 for(const corrupt of [a=>a.pop(),a=>a[1].angle=NaN,a=>a[3].z=240,a=>a[4].x+=16,
    a=>a[1].zone='unknown',a=>a[2].id='book0',a=>a[1].z=12]){
  const bad=structuredClone(saved);corrupt(bad);
  assert.equal(s.loadSaved(bad),false);
  assert.equal(s.saved,saved);
 }
 assert.ok(!placement(saved,'book4',{zone:'desk',x:420,y:595}).valid);
 assert.equal(s.saved,saved);
});
