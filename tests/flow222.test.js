import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {PlaySession} from '../src/session.js';
import {createProgress} from '../src/progress.js';
import {bindPush} from '../src/gestures.js';
import {Study} from '../src/study.js';
import {defaults} from '../src/drawing/settings.js';
import {studioScene,storageKey,previousKey} from '../src/studio/scene.js';
import {studioPreset,preferences} from '../src/studio/tuning.js';
import {alignmentSettings} from '../src/studio/align.js';

const scene=studioScene();
const oldDesk=scene.make();
[[168,292],[448,87],[737,334]].forEach(([x,y],i)=>Object.assign(oldDesk[i],{x,y}));
const neat=scene.make().map((p,i)=>({...p,x:40+48*i,y:250,angle:90}));
const draft=scene.make();
const pair=(saved,draft)=>JSON.stringify({version:2,
 saved:saved?scene.archive(saved):null,draft:draft?scene.archive(draft):null});
function storage(t){
 const prior=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 const db={data:new Map(),refuse:false,reads:0,writes:0,
  getItem(key){this.reads++;return this.data.get(key)??null},
  setItem(key,value){this.writes++;if(this.refuse)throw Error('quota');this.data.set(key,value)},
  removeItem(key){this.writes++;this.data.delete(key)}
 };
 Object.defineProperty(globalThis,'sessionStorage',{value:db,configurable:true});
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'sessionStorage',prior);else delete globalThis.sessionStorage});
 return db;
}
function load(blind=false){
 const session=new PlaySession(scene);
 const progress=createProgress({session,scene,key:storageKey,blind});
 return {s:session,p:progress,loaded:progress.load()};
}

test('S2.2.2 · 旧版散放成品自动降为待整理稿，夹新书签后保留找回旧作入口',t=>{
 const db=storage(t),prior=pair(oldDesk,null);
 db.data.set(previousKey,prior);
 const {s,p,loaded}=load();
 assert.ok(loaded&&!s.saved&&!p.canRecover()&&!s.dirty&&!s.steps&&!s.goal.ready);
 assert.deepEqual(s.draft,oldDesk);
 assert.equal(db.writes,0);
 assert.equal(p.record(true),'invalid');
 assert.ok(s.apply(draft));
 assert.equal(p.record(false),'session');
 const next=load();
 assert.deepEqual(next.s.draft,draft);
 assert.ok(next.p.canRecover()&&next.p.recover());
 assert.equal(db.data.get(previousKey),prior);
 assert.deepEqual(next.s.items,oldDesk);
 assert.deepEqual(next.s.draft,draft);
});

test('S2.2.2 · 双槽并存时找回旧作不会挤掉草稿，放弃调整可回原草稿',t=>{
 const db=storage(t),prior=pair(oldDesk,draft);
 db.data.set(previousKey,prior);
 for(const current of [null,pair(neat,draft)]){
  if(current)db.data.set(storageKey,current);
  const {s,p}=load();
  assert.deepEqual(s.items,draft);
  assert.equal(!!s.saved,!!current);
  assert.ok(p.recover()&&p.editingCopy()&&!s.dirty&&!s.steps&&s.phase==='edit');
  assert.deepEqual(s.items,oldDesk);
  assert.deepEqual(s.draft,draft);
  assert.ok(s.apply(neat)&&s.dirty);
  p.leaveCopy();
  assert.ok(!p.editingCopy()&&s.restoreDraft()&&!s.steps&&!s.dirty);
  assert.deepEqual(s.items,draft);
  assert.equal(db.data.get(previousKey),prior);
  assert.equal(db.writes,0);
 }
});

test('S2.2.2 · 已整齐旧作保持成品，损坏与压纸假成品拒绝，盲测不读旧键',t=>{
 const db=storage(t);
 db.data.set(previousKey,pair(neat,draft));
 const blind=load(true);
 assert.ok(!blind.loaded&&!blind.p.canRecover()&&!db.reads&&!db.writes);
 const first=load();
 assert.ok(first.loaded&&!first.p.canRecover());
 assert.deepEqual(first.s.saved,neat);
 assert.deepEqual(first.s.draft,draft);
 for(const raw of ['{',pair(draft,null),JSON.stringify({version:2,saved:{scene:'S1',version:1,items:[]}})]){
  db.data.set(previousKey,raw);
  const result=load();
  assert.ok(!result.loaded&&!result.p.canRecover()&&!result.p.recover());
  assert.equal(db.data.get(previousKey),raw);
 }
 assert.equal(db.writes,0);
});

test('S2.2.2 · 找回后改摆并收好，写入失败可重试，旧档全程只读',t=>{
 const db=storage(t),prior=pair(oldDesk,draft);
 db.data.set(previousKey,prior);
 const {s,p}=load();
 assert.ok(p.recover()&&s.apply(neat)&&s.goal.ready);
 db.refuse=true;
 assert.equal(p.record(true),'memory');
 assert.ok(!db.data.has(storageKey)&&!s.draft);
 db.refuse=false;
 assert.ok(s.edit()&&s.apply(draft));
 p.retry();
 const next=load();
 assert.deepEqual(next.s.saved,neat);
 assert.ok(!next.s.draft&&next.p.canRecover());
 assert.equal(db.data.get(previousKey),prior);
});

test('S2.2.2 · 手感预设保留开关和五项对齐参数，旧版缺省沿用现值，画纸与声音隔离',()=>{
 const prior={...alignmentSettings(),align:false,snapAngle:8,snapPitch:52};
 const raw={format:'tidy-drawing-3',params:{...defaults,volume:.05,paperW:226,tolerance:8},
  elevation:45,debug:false,muted:false};
 const old=studioPreset(raw,prior);
 assert.equal(old.params.align,false);
 assert.equal(old.params.snapAngle,8);
 assert.equal(old.params.snapPitch,52);
 const custom={align:false,snapAngle:4,snapReach:65,snapDistance:22,snapSide:7,snapPitch:39};
 Object.assign(raw.params,custom);
 const roundtrip=studioPreset(raw);
 for(const [key,value] of Object.entries(custom))assert.equal(roundtrip.params[key],value);
 for(const key of ['paperW','paperH','tolerance','volume'])assert.ok(!(key in roundtrip.params));
 for(const q of [{align:'false'},{snapAngle:null},{snapSide:Infinity}])
  assert.throws(()=>studioPreset({...raw,params:{...raw.params,...q}}));
});

test('S2.2.2 · 沿用旧手感开关，保存与刷新保持新值，盲测仍用默认辅助',t=>{
 const db=storage(t),raw=JSON.stringify({params:{yawLimit:3},align:false,elevation:45});
 db.data.set(previousKey+'.feel',raw);
 const pref=blind=>preferences(storageKey,blind,previousKey);
 const first=pref(false);
 assert.ok(!first.p.align&&first.p.yawLimit===3&&first.elevation===45);
 first.p.align=true;first.p.snapAngle=19;first.persist();
 const next=pref(false);
 assert.ok(next.p.align&&next.p.snapAngle===19);
 assert.equal(db.data.get(previousKey+'.feel'),raw);
 const reads=db.reads,blind=pref(true);
 assert.ok(blind.p.align&&blind.p.snapAngle===12);
 assert.equal(db.reads,reads);
});

async function cross(end){
 const s=new PlaySession(scene),study=new Study();
 const noop=()=>{},events={};
 const canvas={style:{},addEventListener:(k,f)=>events[k]=f,hasPointerCapture:()=>false,
  setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,right:900,bottom:510})};
 const stage={point:(x,y)=>({x,y}),xy:(x,y)=>[x,y],hit:()=>s.items[0]};
 study.mark('ready',{scene:scene.id});
 bindPush(canvas,{session:s,stage,enabled:()=>true,mark:(e,p)=>study.mark(e,p),holdMs:5,
  action:noop,frame:()=>1,interruptHint:noop,drop:noop,audio:{trigger:noop,rest:noop,motion:noop}});
 const send=(type,x,y)=>events[type]({pointerId:5,pointerType:'touch',isPrimary:true,button:0,
  preventDefault:noop,clientX:x,clientY:y});
 send('pointerdown',386,292);await delay(15);
 send('pointermove',719,222);
 assert.ok(s.hand.view.effect.dropBlocked&&!s.hand.view.effect.blocked);
 assert.equal(study.read().current.firstError,null);
 if(end==='accept')send('pointerup',700,440);
 else if(end==='reject')send('pointerup',719,222);
 else send(end,719,222);
 assert.equal(s.hand,null);
 return {s,row:study.read().current,csv:study.csv()};
}

test('S2.2.2 · 跨越刀座后正常落下与取消、丢捕获均不记拒放或首错',async()=>{
 for(const end of ['accept','pointercancel','lostpointercapture']){
  const {s,row}=await cross(end);
  assert.ok(!row.blocked&&!row.rejected&&!row.firstError);
  assert.equal(s.steps,end==='accept'?1:0);
  assert.equal(row.changes,s.steps);
 }
});

test('S2.2.2 · 只有无效松手记一次拒放，返回原位并导出拒放坐标',async()=>{
 const {s,row,csv}=await cross('reject');
 assert.ok(!s.steps&&!row.changes&&!row.blocked&&row.rejected===1);
 assert.deepEqual(s.items,scene.make());
 assert.deepEqual([row.firstError.reason,row.firstError.x,row.firstError.y],['拒放',719,222]);
 assert.match(csv,/"受阻","拒放","越界"/);
});
