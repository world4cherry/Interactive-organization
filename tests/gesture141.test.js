import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {Group,Vector3} from 'three';
import {bindPush} from '../src/gestures.js';
import {PlaySession} from '../src/session.js';
import {arrangement} from '../src/arrange/scene.js';
import {arrangeDrag} from '../src/arrange/actions.js';
import {createGrip} from '../src/arrange/grip.js';
import {presets} from '../src/arrange/tuning.js';
import {initPhysics,bookBox} from '../src/reading/physics.js';
import {createReading} from '../src/reading/rules.js';
import {beginReading} from '../src/reading/handling.js';
import {readingView} from '../src/reading/viewCamera.js';
import {centreX,centreY,nearestOnBook,paddedGrip,paddedDistance} from '../src/shelf/projection.js';

await initPhysics();
const phone={width:390,height:844},desktop={width:1360,height:840};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} ≠ ${b}`);
const noop=()=>{};

// Exercise the real input binding and session, replacing only canvas events,
// the initial mesh hit and sound. Keep the mobile and desktop projection math.
function start({view=phone,slop=8,v=.5,legacy=false}={}){
 const stage=readingView(view),events={},marks=[];
 const session=new PlaySession(legacy?createReading():arrangement({...presets,slop}));
 const book=session.items[3];
 const [cx,cy]=stage.xy(book.x,book.y+book.h/2,book.depth*v);
 stage.hit=()=>legacy?book:{...book,gesture:{kind:'grip',hit:{u:0,v}}};
 let capture;
 const canvas={style:{},addEventListener:(k,f)=>events[k]=f,
  setPointerCapture:id=>capture=id,hasPointerCapture:id=>capture===id,releasePointerCapture:()=>capture=null,
  getBoundingClientRect:()=>({left:0,top:0,right:view.width,bottom:view.height})};
 bindPush(canvas,{stage,session,holdMs:10,enabled:()=>true,mark:k=>marks.push(k),
  action:noop,interruptHint:noop,drop:noop,frame:()=>1,audio:{rest:noop,trigger:noop,motion:noop}});
 function send(type,dx=0,dy=0,id=1){
  events[type]({pointerId:id,button:0,isPrimary:id===1,pointerType:view===phone?'touch':'mouse',
   clientX:cx+dx,clientY:cy+dy,preventDefault:noop});
 }
 send('pointerdown');
 return {stage,send,session,marks,initial:session.committed,book};
}

test('S1.4.1 · 微动在按下点累计，未过阈值仍能长按，松手不吸附也不计步',async()=>{
 const runs=[start(),start({v:.9}),start({view:desktop}),start({view:desktop,v:.9})];
 for(const {send,stage,session,initial} of runs){
  // 2.1 CSS pixels on the phone, over 4 CSS pixels at desktop scale.
  const d=stage.scale*5.03;
  for(const dx of [d/2,-d,d]){
   send('pointermove',dx);
   assert.deepEqual(session.items,initial);
  }
 }
 await delay(25);
 for(const {send,stage,session,initial,marks} of runs){
  assert.equal(session.hand.engine.grip().kind,'carry');
  send('pointerup',stage.scale*5.03);
  assert.equal(session.hand,null);
  assert.equal(session.steps,0);
  assert.deepEqual(session.committed,initial);
  assert.deepEqual(marks,['start','end']);
 }
});

test('S1.4.1 · 同一抖动低容差开始推移，高容差等待，最后一个抬手采样也能启动',async()=>{
 for(const view of [phone,desktop]){
  const low=start({view,slop:1}),high=start({view});
  for(const a of [low,high])a.send('pointermove',5*a.stage.scale);
  assert.equal(low.session.hand.engine.grip().kind,'push');
  assert.equal(high.session.hand.engine.grip().kind,'pending');
  assert.deepEqual(high.session.items,high.initial);
  high.send('pointerup',9*high.stage.scale);
  assert.equal(high.session.steps,1);
  assert.equal(high.marks.filter(k=>k==='change').length,1);
  await delay(25);
  assert.equal(low.session.hand.engine.grip().kind,'push');
  low.send('pointerup',5*low.stage.scale);
  assert.equal(low.session.steps,1);
 }
});

test('S1.4.1 · 拿起后反向移动五像素跟手，副指或重复丢失捕获不改变结果',async()=>{
 const runs=[start(),start({view:desktop})];
 for(const a of runs)a.send('pointermove',a.stage.scale*6);
 await delay(25);
 for(const {send,stage,session,book,initial,marks} of runs){
  const dx=stage.scale*6;
  assert.equal(session.hand.engine.grip().kind,'carry');
  send('pointercancel',0,0,2);
  send('pointermove',dx-5);
  near(session.hand.view.effect.x,book.x-5/stage.scale);
  send('pointercancel');
  send('lostpointercapture');
  send('pointerup');
  assert.equal(session.steps,0);
  assert.deepEqual(session.committed,initial);
  assert.equal(marks.filter(k=>k==='cancel').length,1);
 }
});

test('S1.4.1 · 旧版绑定保留屏幕阈值，绕过绑定直接调用 move 的普通推移仍与 S1.3 相同',()=>{
 const {send,session,initial,book}=start({legacy:true});
 send('pointermove',1);
 assert.deepEqual(session.items,initial);
 send('pointerup',2.1);
 assert.equal(session.steps,1);
 const old=beginReading(initial,book.id,{},{});
 const current=arrangeDrag(initial,book.id,{},{hit:{v:.5,u:0}},{...presets,slop:8});
 for(const dx of [0,1,5,8,13,75,13,-1,0]){
  const a=old.move(book.x+dx,book.y),b=current.move(book.x+dx,book.y);
  assert.deepEqual(a.items,b.items);
  assert.deepEqual(a.contacts,b.contacts);
 }
});

// Transform the same local box as the rendered model, without a GL context.
function model(angle){
 const book={...arrangement(presets).make()[3],angle,y:218};
 const body=new Group(),box=bookBox(book);
 body.position.set(book.x-centreX-box.s*box.v,centreY-book.y,box.z-box.c*box.v);
 body.rotation.y=angle*Math.PI/180;
 body.updateMatrixWorld();
 return {book,body};
}

test('S1.4.1 · 书顶和斜书脚的外扩命中保持局部抓点，包括左右倾斜与不同镜距',()=>{
 for(const rect of [phone,desktop])for(const angle of [0,22,-22])for(const v of [0,1]){
  const {book,body}=model(angle),view=readingView(rect,angle?1:0);
  const tip=body.localToWorld(new Vector3(0,(v-.5)*book.h,v*book.depth));
  const [x,y]=view.xy(tip.x+centreX,centreY-tip.y,tip.z);
  const py=y+(1-2*v)*(rect===phone?6:3);
  const projected=nearestOnBook(view,book,body,x,py);
  assert.ok(projected.distance>0&&projected.distance<=6.01);
  near(paddedDistance(view,book,body,x,py),projected.distance);
  const hit=paddedGrip(view,book,body,projected);
  near(hit.v,v);
  assert.equal(createGrip(book,hit).move(45,0,16).kind,v?'pivot':angle?'foot':'push');
 }
});

test('S1.4.1 · 横放两端外扩上提仍抓端头，侧面中段保留普通推移',()=>{
 for(const angle of [90,-90]){
  const {book,body}=model(angle),view=readingView(phone,1);
  const box=bookBox(book);
  for(const end of [-1,1]){
   const [x,y]=view.xy(book.x+end*book.depth/2,book.y,box.z);
   const nearEdge=nearestOnBook(view,book,body,x+end*6,y);
   near(nearEdge.distance,6);
   const hit=paddedGrip(view,book,body,nearEdge);
   near(hit.v,end*Math.sign(angle)>0?1:0);
   assert.equal(createGrip(book,hit).move(0,-50,16).kind,'raise');
  }
  const [x,y]=view.xy(book.x,book.y+book.h/2,0);
  const mid=paddedGrip(view,book,body,nearestOnBook(view,book,body,x,y+6));
  near(mid.v,.5);
  assert.equal(createGrip(book,mid).move(0,-50,16).kind,'push');
 }
});
