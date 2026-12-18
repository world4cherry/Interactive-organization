import test from 'node:test';
import assert from 'node:assert/strict';
import {contactSound} from '../src/studio/sound.js';
import {preferences} from '../src/studio/tuning.js';
import {defaults} from '../src/drawing/settings.js';
import {bindButtonTap} from '../src/buttonTap.js';

function feedback(after,prior={},dx=5){
 const calls=[];
 const audio={motion:()=>calls.push('motion'),rest:()=>calls.push('rest'),trigger:q=>calls.push(q)};
 const view=effect=>({effect:{angle:0,peers:[],kind:'push',...effect},items:[{id:'p',w:228}]});
 contactSound({audio,id:'p',view:view(after),before:view(prior),dx,dy:0,dt:16,frame:31});
 return calls;
}
test('画桌声音 · 只在新接触时敲击，沿纸、悬空、越界不能发出撞墙声',()=>{
 const collide={peers:['b']},caseHit={obstacle:'block',blocked:true};
 const [hit]=feedback(collide);
 assert.equal(hit.other,'pencil');assert.equal(hit.otherId,'b');assert.equal(hit.frame,31);
 const glanced=feedback({hits:['b'],peers:[]});
 assert.equal(glanced.length,1);
 assert.equal(glanced[0].otherId,'b');
 assert.deepEqual(feedback({hits:['b'],peers:[]},collide),['motion']);
 assert.deepEqual(feedback(collide,collide),['motion']);
 assert.equal(feedback(caseHit)[0].other,'case');
 assert.deepEqual(feedback(caseHit,caseHit),[]);
 assert.deepEqual(feedback({pressed:true}),['motion']);
 assert.deepEqual(feedback({parked:true}),['rest']);
 assert.deepEqual(feedback({kind:'carry',blocked:true}),[]);
});
test('画桌声音 · 拨动接触点的速度参与力度，跨 ±180° 不突然放大',()=>{
 const impact={kind:'turn',peers:['b']};
 const force=(angle,prev=0)=>feedback({...impact,angle},{angle:prev},0)[0].force;
 assert.ok(force(4)>force(1));
 assert.ok(Math.abs(force(-179,179)-force(2))<1e-6);
});
test('调参 · 独立会话键，非法参数截断，盲测不读取或写入常规设置',t=>{
 const store=new Map();
 t.mock.method(store,'get');
 Object.defineProperty(globalThis,'sessionStorage',{value:{
  getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},configurable:true});
 t.after(()=>delete globalThis.sessionStorage);
 const key='studio';store.set(key,'saved');
 const a=preferences(key,false);a.elevation=45;a.p.yawLimit=55;a.p.tolerance=8;a.p.hold=450;a.persist();
 const b=preferences(key,false);
 assert.equal(b.p.tolerance,0);assert.equal(b.p.yawLimit,24);assert.equal(b.p.hold,450);
 assert.equal(b.elevation,45);assert.equal(store.get(key),'saved');
 const old=store.get(key+'.feel'),reads=store.get.mock.callCount();
 const c=preferences(key,true);c.persist();
 assert.equal(store.get.mock.callCount(),reads);
 assert.deepEqual(c.p,{...defaults,align:true,snapAngle:12,snapReach:56,
  snapDistance:18,snapSide:12,snapPitch:44});
 assert.equal(store.get(key+'.feel'),old);
});
test('轻触欣赏 · 合成点击即使打到同位置的新按钮也只生效一次，下一次输入不受影响',t=>{
 const events={},target={closest:()=>target,contains:()=>true,click:()=>count++};
 let count=0,suppressed=0;
 globalThis.document={addEventListener:(k,f)=>events[k]=f,elementFromPoint:()=>target};
 t.after(()=>delete globalThis.document);
 bindButtonTap();
 const point={isPrimary:true,pointerId:1,pointerType:'touch',target,clientX:52,clientY:17,timeStamp:100};
 events.pointerdown(point);events.pointerup(point);
 const click={...point,isTrusted:true,detail:1,target:{},timeStamp:104,
  preventDefault(){},stopImmediatePropagation(){suppressed++}};
 events.click(click);
 assert.equal(count,1);assert.equal(suppressed,1);
 events.pointerdown({...point,pointerType:'mouse'});
 events.click(click);assert.equal(suppressed,1);
});
