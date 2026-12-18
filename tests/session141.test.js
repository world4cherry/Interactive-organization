import test from 'node:test';
import assert from 'node:assert/strict';
import {initPhysics} from '../src/reading/physics.js';
import {resolve} from '../src/reading/rules.js';
import {arrangement} from '../src/arrange/scene.js';
import {presets} from '../src/arrange/tuning.js';
import {controls} from '../src/arrange/interaction.js';
import {PlaySession} from '../src/session.js';
import {createProgress} from '../src/progress.js';
import {mountPlay} from '../src/play.js';

await initPhysics();
const key='tidy.arrange.session.14';
const row=(scene,y)=>scene.make().map(a=>a.index===3?{...a,y}:a);
const fixture=(p={...presets})=>{
 const scene=arrangement(p);
 const session=new PlaySession(scene);
 return {scene,session,store:createProgress({scene,session,key})};
};

// Isolate session storage and DOM fixtures per test, including on failure.
function mock(t,values){
 for(const [name,value] of Object.entries(values)){
  const old=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{configurable:true,value});
  t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]});
 }
}
function storage(t){
 const map=new Map();
 const api={
  map,writable:true,reads:0,writes:0,
  getItem(name){this.reads++;return map.get(name)??null},
  setItem(name,value){
   this.writes++;
   if(!this.writable)throw new DOMException('Quota','QuotaExceededError');
   map.set(name,value);
  },
  removeItem(name){map.delete(name)},
  put(name,value){map.set(name,JSON.stringify(value))},
  pair(){return JSON.parse(map.get(key))}
 };
 mock(t,{sessionStorage:api});
 return api;
}

test('S1.4.1 · 斜书按停稳时的摩擦复验，调参、撤销、刷新和再次保存都保留该参数',t=>{
 const db=storage(t),p={...presets};
 const {session:s,scene,store}=fixture(p);
 for(const k of [3,4]){
  const offer=s.items.map((a,i)=>i===k?{...a,zone:'desk',x:240,y:650,z:k===3?-72:-72+s.items[3].w,angle:90}:a);
  const end=resolve(s.items,{valid:true,items:offer},'book'+k,p);
  assert.ok(end.valid&&s.apply(end.items));
 }
 const pose=s.committed;
 assert.ok(Math.abs(pose[2].angle-48.918)<.02);
 p.friction=.15;
 assert.throws(()=>scene.validate(pose),/支撑/);
 assert.ok(s.apply(row(scene,218)));
 assert.equal(scene.archive(s.committed).criteria.friction,.15);
 assert.ok(s.undo());
 assert.equal(s.committed,pose);
 assert.equal(store.record(false),'session');
 assert.equal(db.pair().draft.criteria.friction,.55);
 const next=fixture(p);
 assert.ok(next.store.load());
 assert.deepEqual(next.session.draft,pose);
 assert.equal(next.store.record(false),'session');
 assert.equal(db.pair().draft.criteria.friction,.55);
});

test('S1.4.1 · 迁移两份旧记录，按原标准复验作品，改摆使用当前标准',t=>{
 const db=storage(t),wide=arrangement({...presets,front:20});
 const old=wide.archive(row(wide,233)),draft=wide.archive(row(wide,300));
 db.put(key,old);db.put(key+'.draft',draft);
 const {session:s,scene,store}=fixture();
 assert.ok(store.load());
 assert.deepEqual(s.saved,old.items);
 assert.deepEqual(s.draft,draft.items);
 assert.ok(s.restoreSaved()&&s.edit());
 assert.equal(s.goal.ready,false);
 assert.ok(s.apply(row(scene,280)));
 assert.equal(store.record(false),'session');
 assert.equal(db.pair().version,2);
 assert.deepEqual(db.pair().saved,old);
 assert.equal(db.map.has(key+'.draft'),false);
 assert.ok(s.apply(row(scene,218)));
 assert.equal(store.record(true),'session');
 assert.equal(db.pair().draft,null);
 assert.equal(db.pair().saved.criteria.front,8);
 db.put(key+'.draft',draft); // failed legacy cleanup must not revive this
 const next=fixture();
 assert.ok(next.store.load());
 assert.equal(next.session.saved[3].y,218);
 assert.equal(next.session.draft,null);
});

test('S1.4.1 · 预写复验失败保留上一稿，损坏的草稿也不影响合法作品',t=>{
 const db=storage(t),{scene,session:s,store}=fixture();
 assert.ok(s.apply(row(scene,218)));
 assert.equal(store.record(true),'session');
 assert.ok(s.edit()&&s.apply(row(scene,300)));
 assert.equal(store.record(false),'session');
 const prev=s.draft,pair=db.map.get(key);
 assert.ok(s.apply(row(scene,219)));
 scene.archive=items=>({items:items.slice(1),criteria:presets});
 assert.equal(store.record(false),'invalid');
 assert.equal(store.record(true),'invalid');
 assert.equal(db.map.get(key),pair);
 assert.equal(s.draft,prev);
 assert.ok(s.dirty);
 assert.equal(s.phase,'edit');
 db.put(key,{...db.pair(),draft:scene.archive(s.committed)});
 const next=fixture();
 assert.ok(next.store.load());
 assert.equal(next.session.saved[3].y,218);
 assert.equal(next.session.draft,null);
});

// Bind the real controls and player, substituting only the DOM, camera and
// frame clock. Drive the same handlers as a range input and button press.
function player(t,p={...presets},search=''){
 const elements=new Map();let tick,ctx;
 const schedule=setTimeout;
 function $(id){
  if(!elements.has(id))elements.set(id,{id,style:{},nextElementSibling:{},
   querySelector:()=>({}),setAttribute(){},addEventListener(){}});
  return elements.get(id);
 }
 mock(t,{location:{search},window:{addEventListener(){}},matchMedia:()=>({matches:false}),
  document:{body:{classList:{toggle(){}},dataset:{}},getElementById:$,addEventListener(){}},
  requestAnimationFrame:f=>{tick=f},
  setTimeout(...args){
   const timer=schedule(...args);
   t.after(()=>clearTimeout(timer));
   return timer;
  }});
 const scene=arrangement(p);
 const q=mountPlay({scene,createStage:()=>({render(){},getCamera(){}}),
  bindInput:()=>({cancel(){}}),bindControls:c=>{ctx=c;return controls(c,p)},
  storageKey:key,build:'M2-S1.4.1',labels:{title:'test'},buttons(){}});
 function move(y){assert.ok(ctx.session.apply(row(scene,y)));ctx.action()}
 function threshold(value){$('front').value=value;$('front').oninput()}
 function wait(){
  $('delay').onchange({target:{value:5}});
  tick(performance.now()+6000);
 }
 return {$,move,threshold,wait,read:q.read};
}

test('S1.4.1 · 仅有进度也可重置，调参刷新提示和达标记录，不计整理步骤',t=>{
 const db=storage(t),p={...presets,front:20},scene=arrangement(p);
 db.put(key+'.draft',scene.archive(row(scene,233)));
 const {$,threshold,wait,read}=player(t,p);
 $('open').onclick();
 assert.equal(read().steps,0);
 assert.equal($('reset').disabled,false);
 assert.equal(read().ready,true);
 threshold(8);
 wait();
 assert.equal(read().hint,'book3');
 threshold(20);
 assert.equal(read().hint,null);
 assert.equal(read().steps,0);
 assert.deepEqual(read().study.events.map(e=>e.event),['ready','goal','ungoal','goal']);
 $('reset').onclick();
 assert.equal(read().committed[3].y,342);
 assert.equal(read().draft[3].y,233);
 assert.equal($('reset').disabled,true);
});

test('S1.4.1 · 调宽前沿后直接收好只记一次达标，一次确认',t=>{
 storage(t);
 const {$,move,threshold,read}=player(t);
 move(233);
 assert.equal($('save').hidden,true);
 threshold(20);threshold(19);
 assert.equal($('save').hidden,false);
 assert.equal(read().steps,1);
 $('save').onclick();
 const r=read().study.rounds[0];
 assert.equal(r.goalCount,1);
 assert.equal(r.confirmCount,1);
});

test('S1.4.1 · 书签和收好写入遇到限额时保留旧记录，重试只写当时的摆法',t=>{
 const db=storage(t),{$,move,read}=player(t);
 move(218);$('save').onclick();$('again').onclick();
 move(233);$('bookmark').onclick();
 const original=db.map.get(key);
 db.writable=false;
 move(300);$('bookmark').onclick();
 assert.equal($('saveWarning').hidden,false);
 assert.equal(read().persistence,'memory');
 assert.equal(db.map.get(key),original);
 move(222);
 db.writable=true;$('retrySave').onclick();
 assert.equal(db.pair().draft.items[3].y,300);
 assert.equal(db.pair().saved.items[3].y,218);
 db.writable=false;$('save').onclick();
 assert.equal(read().phase,'saved');
 assert.equal(read().saved[3].y,222);
 assert.equal(read().persistence,'memory');
 assert.equal($('saveWarning').hidden,false);
 assert.equal(db.pair().draft.items[3].y,300);
 assert.equal(db.pair().saved.items[3].y,218);
 db.writable=true;$('retrySave').onclick();
 assert.equal(read().persistence,'session');
 assert.equal($('saveWarning').hidden,true);
 assert.equal(db.pair().draft,null);
 assert.equal(db.pair().saved.items[3].y,222);
 assert.equal(read().study.rounds.at(-1).confirmCount,1);
});

test('S1.4.1 · 盲测只用页面内存，不读写旧作品和进度',t=>{
 const db=storage(t);
 const {$,move,read,threshold}=player(t,{...presets},'?blind=1');
 move(233);$('bookmark').onclick();
 assert.equal(read().draft[3].y,233);
 threshold(20);$('save').onclick();
 assert.equal(read().saved[3].y,233);
 assert.equal(read().persistence,'blind');
 assert.equal(db.reads+db.writes,0);
 assert.equal($('saveWarning').hidden,true);
});
