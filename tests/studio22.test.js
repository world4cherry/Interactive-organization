import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studioScene,storageKey} from '../src/studio/scene.js';
import {drawingScene,layoutFor} from '../src/drawing/scene.js';
import {defaults} from '../src/drawing/settings.js';
import {retrieve} from '../src/drawing/surface.js';
import {anchor} from '../src/manipulation/rod.js';
import {PlaySession} from '../src/session.js';
import {createProgress} from '../src/progress.js';

function fixture(params={},blind=false){
 const scene=studioScene(params),s=new PlaySession(scene);
 return {scene,s,store:createProgress({scene,session:s,key:storageKey,blind})};
}
const pose=points=>studioScene().make().map((p,i)=>{
 const [x,y,angle=0]=points[i];
 return {...p,x,y,angle};
});
const parallel=pose([0,1,2,3,4].map(i=>[36+48*i,255,90]));
const fan=pose([0,1,2,3,4].map(i=>[36+55*i,255,98-4*i]));
const clusters=pose([[164,89,179],[165,137,-179],[164,185,-180],[760,359,0],[759,404,1]]);
const free=pose([[90,278,91],[140,280,91],[455,400,0],[454,447,2],[456,491,1]]);
const copy=value=>JSON.parse(JSON.stringify(value));

function replace(t,mocks){
 for(const [key,value] of Object.entries(mocks)){
  const old=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]});
 }
}
function storage(t){
 const data=new Map();
 const db={data,reads:0,writes:0,refuse:false,
  getItem(key){this.reads++;return data.get(key)??null},
  setItem(key,value){
   this.writes++;
   if(this.refuse)throw Error('quota');
   data.set(key,value);
  },
  removeItem(key){this.writes++;data.delete(key)},
  pair(){return JSON.parse(data.get(storageKey))}
 };
 replace(t,{sessionStorage:db});
 return db;
}

test('S2.2 · 五笔原起点，三笔压纸，可欣赏和存草稿，不能确认',t=>{
 const db=storage(t),{scene,s,store}=fixture(),initial=s.items;
 assert.equal(scene.id,'S2');
 assert.deepEqual(initial,drawingScene(defaults,'studio').make());
 assert.deepEqual(s.goal.coveredIds,['pencil0','pencil1','pencil2']);
 assert.ok(s.goal.coveredIds.includes(s.goal.focus));
 assert.ok(!s.goal.ready&&s.watch()&&s.review());
 assert.equal(store.record(true),'invalid');
 assert.ok(s.edit());
 assert.equal(db.writes,0);
 assert.equal(store.record(false),'session');
 const next=fixture();
 assert.ok(next.store.load());
 assert.deepEqual(next.s.draft,initial);
 assert.equal(next.s.saved,null);
});

test('S2.2 · 竖排、扇形、两簇和自由构图均可保存，按 ID 重建位置与朝向',()=>{
 const scene=studioScene();
 for(const arrangement of [parallel,fan,clusters,free]){
  const s=new PlaySession(scene);
  assert.ok(s.apply(arrangement)&&s.goal.ready&&s.save());
  const data=copy(scene.archive(s.saved));
  assert.ok(data.items.every(p=>!('w' in p)&&!('model' in p)&&!('z' in p)));
  data.items.reverse();
  const next=fixture();
  assert.ok(next.s.loadSaved(data));
  assert.deepEqual(next.s.saved,arrangement);
  assert.ok(next.s.goal.ready&&Object.isFrozen(next.s.items[0]));
 }
});

test('S2.2.1 · 只腾空不能确认，整理后再压回撤回达标，预览和再摆都不写入作品',t=>{
 const db=storage(t),{s,store}=fixture(),initial=s.items;
 function carry(i,x,y){
  const q=s.items[i];
  assert.ok(s.begin(q.id,q.x,q.y)&&s.lift());
  const preview=s.move(x,y);
  assert.equal(store.record(true),'invalid');
  return s.end()&&preview.valid;
 }
 assert.equal(carry(0,initial[1].x,initial[1].y),false);
 assert.equal(s.committed,initial);
 assert.ok(carry(0,148,308)&&carry(1,451,71)&&carry(2,712,390));
 assert.equal(s.steps,3);
 assert.ok(!s.goal.covered&&!s.goal.ready&&s.watch()&&s.review());
 assert.equal(store.record(true),'invalid');
 assert.ok(s.edit()&&s.apply(clusters));
 assert.ok(s.goal.ready&&s.watch()&&s.review()&&s.edit());
 const clear=s.committed;
 assert.ok(carry(0,450,255));
 assert.deepEqual(s.goal.coveredIds,['pencil0']);
 assert.ok(!s.goal.ready&&s.undo()&&s.committed===clear);
 assert.equal(db.writes,0);
 assert.equal(store.record(true),'session');
 assert.equal(s.saved,clear);
});

test('S2.2 · 试验台的画纸尺寸和容差不改变正式判定与档案复验',()=>{
 const params={paperW:226,paperH:154,tolerance:8};
 const {s,scene}=fixture(params);
 const tip=drawingScene(defaults,'last').make();
 assert.ok(s.apply(tip));
 assert.equal(s.goal.overlap,2);
 assert.equal(s.goal.ready,false);
 assert.equal(s.loadSaved(scene.archive(tip)),false);
 const tangent=pose([[186,256,0],[186,300,0],[186,344,0],[760,359,-180],[760,404,-180]]);
 assert.ok(s.apply(tangent)&&s.save());
 const archive=copy(scene.archive(s.saved));
 Object.assign(params,{paperW:364,paperH:272});
 assert.ok(s.edit()&&s.begin('pencil0',186,256));
 assert.ok(s.goal.ready&&s.cancel());
 assert.ok(fixture(params).s.loadSaved(archive));
});

test('S2.2 · 真实单端拨转与偏心连推，设置只影响下次动作，整组一步撤销',()=>{
 const params={passive:true}, {s,scene}=fixture(params);
 const initial=s.committed,blue=initial[2],tip=anchor(blue,1);
 assert.ok(s.begin(blue.id,tip.x,tip.y));
 const turn=s.move(tip.x,tip.y+32);
 assert.equal(turn.effect.kind,'turn');
 assert.ok(s.end()&&s.items[2].angle!==blue.angle);
 assert.deepEqual(scene.reopen(copy(scene.archive(s.items))),s.items);
 assert.ok(s.undo()&&s.committed===initial);
 const impact=pose([[530,163,90],[450,335],[130,89],[160,390,177],[785,384]]);
 assert.ok(s.apply(impact)&&s.begin('pencil0',530,163));
 params.passive=false;
 const hit=s.move(530,273);
 assert.ok(hit.effect.pushed.includes('pencil1')&&hit.items[1].angle>6);
 assert.ok(s.end()&&s.steps===2);
 assert.deepEqual(scene.reopen(copy(scene.archive(s.items))),s.items);
 assert.ok(s.undo());
 assert.deepEqual(s.items,impact);
 assert.ok(s.begin('pencil0',530,163));
 const straight=s.move(530,273);
 assert.ok(straight.items[1].angle===0&&straight.items[1].y>380);
 assert.ok(s.cancel());
 assert.deepEqual(s.items,impact);
});

test('S2.2 · 纯转角可记步，整圈不多记，重播与再摆保留历史',()=>{
 const {s,scene}=fixture();
 assert.ok(s.apply(parallel));
 const flipped=parallel.map((p,i)=>i===1?{...p,angle:270}:p);
 assert.ok(s.apply(flipped)&&s.items[1].angle===-90);
 assert.equal(s.apply(flipped),false);
 const before=s.committed;
 assert.equal(scene.archive(before).items[1].angle,-90);
 assert.ok(s.watch()&&s.review()&&s.watch()&&s.review()&&s.edit());
 assert.equal(s.steps,2);
 assert.equal(s.committed,before);
 assert.ok(s.undo());
 assert.deepEqual(s.items,parallel);
});

test('S2.2 · 暂存草稿与原作品并存，拾回不推走同伴，再收好才清草稿',t=>{
 const db=storage(t),{s,store}=fixture();
 assert.ok(s.apply(parallel));
 assert.equal(store.record(true),'session');
 assert.ok(s.edit()&&s.begin('pencil0',36,255)&&s.lift());
 s.move(-80,255);
 assert.equal(store.record(false),'invalid');
 assert.ok(s.end()&&s.items[0].parked);
 assert.equal(s.goal.covered,false);
 assert.equal(s.goal.ready,false);
 assert.equal(store.record(true),'invalid');
 assert.ok(s.watch()&&s.review()&&s.edit());
 assert.equal(store.record(false),'session');
 const next=fixture();
 assert.ok(next.store.load());
 assert.deepEqual(next.s.saved,parallel);
 assert.deepEqual(next.s.items,s.items);
 assert.equal(next.s.begin('pencil0',-80,255),false);
 const picked=retrieve(next.s.items,'pencil0',layoutFor(defaults));
 assert.ok(next.s.apply(picked)&&!next.s.goal.parked.length);
 assert.ok(!next.s.goal.ready&&next.s.goal.issues.includes('gap'));
 assert.deepEqual(next.s.items.slice(1),parallel.slice(1));
 assert.ok(next.s.undo()&&next.s.items[0].parked);
 assert.ok(next.s.restoreSaved()&&next.s.restoreDraft());
 assert.equal(next.s.items[0].parked,true);
 assert.ok(next.s.apply(fan));
 assert.equal(next.store.record(true),'session');
 assert.equal(db.pair().draft,null);
 assert.equal(next.s.draft,null);
 assert.deepEqual(next.s.saved,fan);
});

test('S2.2 · 失去支撑后可存，越界参考点有限，多个暂存笔仍逐支可拾回',()=>{
 const {s,scene}=fixture();
 assert.ok(s.apply(drawingScene(defaults,'chain').make()));
 assert.ok(s.begin('pencil0',416,114));
 assert.ok(s.move(416,1100).items.every(p=>p.parked)&&s.end());
 const all=copy(scene.archive(s.items));
 assert.ok(!s.loadSaved(all)&&s.loadDraft(all));
 for(const q of s.draft){
  assert.ok(s.apply(retrieve(s.items,q.id,layoutFor(defaults))));
  assert.ok(s.goal.valid);
 }
 assert.equal(s.goal.parked.length,0);
 const p=s.items[1];
 assert.ok(s.begin(p.id,p.x,p.y)&&s.lift());
 s.move(1e7,-1e7);
 assert.ok(s.end());
 const pos=scene.reopen(copy(scene.archive(s.items)))[1];
 assert.ok(pos.parked&&Math.abs(pos.x)<2000&&Math.abs(pos.y)<2000);
});

test('S2.2 · 拒绝错版本、异关、重复 ID、伪尺寸、穿插、越界、异常暂存和非数值',()=>{
 const {s,scene}=fixture();
 assert.ok(s.apply(free)&&s.save());
 const original=s.saved,good=scene.archive(parallel);
 for(const mutate of [
  d=>delete d.version,d=>d.version++,d=>d.scene='S1',d=>d.items.pop(),
  d=>d.items[0].id=d.items[1].id,d=>d.items[0].id='pencil12',
  d=>d.items[0].w=.001,d=>d.items[0].support='desk',d=>d.items[0].model='sage',
  d=>d.items[0].x=d.items[1].x,d=>d.items[0].x=719,d=>d.items[0].x=-1,
  d=>d.items[0].angle=Infinity,d=>d.items[0].angle=360,d=>d.items[0].x=null,
  d=>d.items[0].y=NaN,d=>d.items[0].parked='yes',
  d=>Object.assign(d.items[0],{parked:true,x:1e200})
 ]){
  const bad=copy(good);mutate(bad);
  assert.equal(s.loadDraft(bad),false,String(mutate));
  assert.equal(s.loadSaved(bad),false,String(mutate));
  assert.equal(s.saved,original);
  assert.equal(s.draft,null);
  assert.equal(s.committed,original);
 }
 assert.equal(s.loadSaved(parallel),false);
 assert.equal(s.loadDraft(null),false);
});

test('S2.2 · 损坏的草稿不妨碍读作品，预写失败和损坏 JSON 都不覆盖原记录',t=>{
 const db=storage(t),{scene,s,store}=fixture();
 assert.ok(s.apply(free));
 assert.equal(store.record(true),'session');
 const pair=db.pair();
 pair.draft={...pair.saved,scene:'S1'};
 db.data.set(storageKey,JSON.stringify(pair));
 const next=fixture();
 assert.ok(next.store.load());
 assert.deepEqual(next.s.saved,free);
 assert.equal(next.s.draft,null);
 assert.ok(s.edit()&&s.apply(parallel));
 scene.archive=()=>pair.draft;
 assert.equal(store.record(false),'invalid');
 assert.equal(store.record(true),'invalid');
 assert.deepEqual(s.saved,free);
 assert.deepEqual(db.pair(),pair);
 db.data.set(storageKey,'{');
 assert.equal(fixture().store.load(),false);
 assert.equal(db.data.get(storageKey),'{');
});

test('S2.2 · 拒写后重试只写确认时的快照，书架进度和画桌数据互不覆盖',t=>{
 const db=storage(t),{s,store}=fixture();
 const shelf='tidy.arrange.session.14',other=JSON.stringify({version:2,draft:{items:['book0']}});
 db.data.set(shelf,other);
 assert.equal(store.load(),false);
 assert.equal(store.record(false),'session');
 const old=db.data.get(storageKey);
 assert.ok(s.apply(parallel));
 db.refuse=true;
 assert.equal(store.record(true),'memory');
 assert.equal(db.data.get(storageKey),old);
 assert.ok(s.edit()&&s.apply(fan));
 db.refuse=false;store.retry();
 assert.equal(store.status(),'session');
 assert.equal(db.pair().draft,null);
 db.refuse=true;
 assert.equal(store.record(false),'memory');
 assert.ok(s.apply(free));
 db.refuse=false;store.retry();
 const next=fixture();
 assert.ok(next.store.load());
 assert.deepEqual(next.s.saved,parallel);
 assert.deepEqual(next.s.draft,fan);
 assert.deepEqual(s.items,free);
 assert.equal(db.data.get(shelf),other);
});

test('S2.2 · 盲测可会话内再摆且零读写，不读取同标签页中此前的作品',t=>{
 const db=storage(t),{s,store}=fixture({},true);
 db.data.set(storageKey,'已有玩家的作品');
 assert.equal(store.load(),false);
 assert.equal(store.record(false),'blind');
 assert.ok(s.draft&&s.apply(parallel));
 assert.equal(store.record(true),'blind');
 assert.ok(s.edit()&&s.apply(free)&&s.restoreSaved());
 assert.deepEqual(s.items,parallel);
 store.retry();
 assert.equal(db.reads+db.writes,0);
 assert.equal(db.data.get(storageKey),'已有玩家的作品');
});
