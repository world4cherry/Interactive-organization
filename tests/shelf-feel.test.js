import test from 'node:test';
import assert from 'node:assert/strict';
import {weightedPush} from '../src/shelf/resistance.js';
import {contactFeedback} from '../src/shelf/contact.js';
import {sanitizeLean} from '../src/shelf/leanPanel.js';
import {defaultLean} from '../src/shelf/lean.js';
import {PlaySession} from '../src/session.js';
import {shelf} from '../src/shelf/definition.js';

test('手感 · 碰到书之前跟手，载荷随连推数量增加而变重，单次迟滞量封顶',()=>{
 const sample=(count,x)=>{
  const row=Array.from({length:count},(_,i)=>({id:i,x:i*100,w:84}));
  return weightedPush(row,row[0],{move:x=>({x,items:row})}).move(x,0).x;
 };
 assert.equal(sample(7,12),12);
 assert.equal(sample(1,96),96);
 assert.ok(sample(2,96)<96 && sample(2,96)>sample(4,96));
 assert.equal(sample(7,250),232);
});

test('手感 · 连推采用分段行程，快推和分十次推位置相同，反向立即脱离',()=>{
 const move=n=>{
  const s=new PlaySession(shelf);s.begin('book0',141,218);
  for(let i=1;i<=n;i++)s.move(141+100*i/n,218);
  const v=s.items.map(p=>p.x);
  s.move(235,218);
  assert.ok(Math.abs(s.items[0].x-v[0]+6)<1e-5);
  return v;
 };
 const fast=move(1),slow=move(10);
 fast.forEach((v,i)=>assert.ok(Math.abs(v-slow[i])<1e-5,[i,v,slow[i]]));
});

test('声音 · 悬空、跨缝及顶在书脊上没有摩擦。实际接触触发轻碰和受限摩擦',()=>{
 const sent=[],drag={};
 const audio={trigger:e=>sent.push(e),rest:()=>{}};
 const run=(a,b,now)=>contactFeedback({audio,frame:1,before:{effect:a},view:{effect:b},
  held:{type:'book'},id:'book3',now,drag});
 const hold={kind:'carry',contact:false},block={...hold,blocked:true};
 const touch={kind:'insert',contact:true,progress:.4};
 run(null,hold,0);run(hold,block,50);run(block,{kind:'insert',progress:.1},60);
 assert.equal(sent.length,0);
 run(hold,touch,80);run(touch,{...touch,progress:.5},112);
 run(touch,touch,185);run(touch,{...touch,progress:.82},196);
 assert.deepEqual(sent.map(r=>[r.event,r.type,r.other]),[['hit','book','book'],['slide','book','book']]);
});

test('设置 · 限制越界数据，缺省恢复默认，半度和 50 毫秒步长可重载',()=>{
 assert.deepEqual(sanitizeLean(null),defaultLean);
 assert.deepEqual(sanitizeLean({angle:1e6,gap:-2,delay:Infinity,enabled:'false'}),
  {angle:12,gap:4,delay:250,enabled:true});
 assert.deepEqual(sanitizeLean({angle:5.49,gap:36.3,delay:327,enabled:false}),
  {angle:5.5,gap:36,delay:350,enabled:false});
});

test('会话 · 原地长按取消不写入作品，已有暂放时拒绝拿起第二本，保留推移',()=>{
 const s=new PlaySession(shelf);
 assert.equal(s.lift(),null);
 const a=s.committed;
 s.begin('book3',450,342);
 assert.equal(s.lift().effect.kind,'carry');
 assert.equal(s.committed,a);s.cancel();assert.equal(s.steps,0);
 s.begin('book3',450,342);s.move(450,410);s.end();
 assert.equal(s.committed[3].parked,true);
 s.begin('book1',244,218);assert.equal(s.lift(),null);
 s.move(196,218);assert.ok(s.end());assert.equal(s.steps,2);
 assert.ok(s.undo()&&s.undo());assert.deepEqual(s.items,a);
});
