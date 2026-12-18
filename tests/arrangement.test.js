import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initPhysics} from '../src/reading/physics.js';
import {beginReading} from '../src/reading/handling.js';
import {PlaySession} from '../src/session.js';
import {arrangement,archive} from '../src/arrange/scene.js';
import {arrangeDrag} from '../src/arrange/actions.js';
import {presets} from '../src/arrange/tuning.js';

await initPhysics();
const start=()=>arrangement({...presets});
const initial=start().make();
test('S1.4 · 同一批普通推移逐帧对照 S1.3，推力、反向与停顿保持相同结果',()=>{
 let strokes=0,samples=0;
 for(const b of initial)for(const v of [.10,.51,.7,.91]){
  for(const [dx,dy] of [[0,-144],[0,60],[10,-116],...v<=.7?[[160,0],[-170,0],[140,-15]]:[]]){
   const prior=beginReading(initial,b.id,{},{}),next=arrangeDrag(initial,b.id,{},{hit:{v,u:0}},presets);
   strokes++;
   for(const part of [0,.2,.48,.48,.8,1,.83,.5,.11,0]){
    const x=b.x+dx*part,y=b.y+dy*part;
    const target=prior.move(x,y),actual=next.move(x,y);
    assert.deepEqual(actual.items,target.items);
    assert.deepEqual(actual.contacts,target.contacts);
    assert.equal(actual.valid,target.valid);
    samples++;
   }
  }
 }
 assert.equal(strokes,147);assert.equal(samples,1470);
});
test('S1.4 · 开局可以欣赏，进度独立，不能从欣赏绕过整齐判定',()=>{
 const s=new PlaySession(start());
 const b=s.items[3];s.begin(b.id,b.x,b.y);s.move(b.x,b.y-35);assert.ok(s.end());
 assert.ok(!s.goal.ready&&s.watch()&&s.review()&&s.bookmark());
 assert.ok(!s.save()&&!s.saved);const d=s.draft;
 assert.ok(s.edit()&&s.undo());assert.ok(s.dirty);
 assert.ok(s.restoreDraft());assert.deepEqual(s.items,d);assert.ok(!s.dirty);
 const t=new PlaySession(start());
 assert.ok(t.loadDraft(archive(d,presets)));assert.ok(!t.loadSaved(archive(d,presets)));
 assert.ok(!t.loadSaved(d));assert.deepEqual(t.draft,d);
});
test('S1.4 · 旧作按确认时标准复验，试摆按当前标准判定',()=>{
 const p={...presets,front:20},s=new PlaySession(arrangement(p));
 const almost=initial.map(a=>a.index===3?{...a,y:233}:a);
 assert.ok(s.apply(almost)&&s.save());
 const stored=archive(s.saved,p);
 const t=new PlaySession(start());
 assert.ok(t.loadSaved(stored)&&t.edit());assert.ok(!t.goal.ready);
 assert.deepEqual(t.saved,almost);
 assert.ok(t.loadDraft(archive(initial,p))&&t.restoreSaved());
 assert.ok(!t.dirty&&t.draft);
 assert.deepEqual(t.items,almost);
 assert.ok(!t.loadSaved({...stored,items:initial.slice(0,6)}));
 assert.deepEqual(t.saved,almost);
});
test('S1.4 · 书身长按横移不旋转，不挤书，靠近书缝再向内推，取消不改布局',()=>{
 const s=new PlaySession(start());
 const b=initial[3];
 s.begin(b.id,b.x,b.y,{hit:{v:.5,u:0}});s.lift();
 let view=s.move(604,342);
 assert.ok(view.effect.pending&&!view.valid);
 assert.deepEqual(view.items,initial);
 view=s.move(604,232);
 assert.ok(view.valid&&view.effect.contact&&view.effect.angle===0);
 assert.ok(view.items[3].x>view.items[4].x);
 s.cancel();assert.deepEqual(s.items,initial);
});
