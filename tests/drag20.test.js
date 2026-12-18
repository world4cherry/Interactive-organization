import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {pencilDrag} from '../src/drawing/drag.js';
import {anchor} from '../src/manipulation/rod.js';
import {inspect} from '../src/drawing/footprint.js';
import {defaults} from '../src/drawing/settings.js';
import {pencil,drawingScene,layoutFor} from '../src/drawing/scene.js';
import {PlaySession} from '../src/session.js';
import {bindPush} from '../src/gestures.js';

// Explicit raised rails for the historical bounded-layout contract.
import {surfaceBounds} from '../src/support.js';
const layout={...layoutFor(defaults),bounds:surfaceBounds,surface:null};
const pose=(x=412,y=245,angle=0)=>Object.freeze({...pencil,x,y,angle});
const drag=(a,u=.5,params={},v=0)=>pencilDrag([a],a.id,anchor(a,u,v),{hit:{u,v}},params,layout);
const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} ≠ ${b}`);
const samePoint=(a,b)=>{near(a.x,b.x);near(a.y,b.y)};
const accepted=v=>{
 assert.ok(v.valid,v.reason);
 assert.ok(inspect(v.items[0],layout).valid);
 assert.ok(v.effect.pressure>=0&&v.effect.pressure<=1);
 assert.ok(v.items[0].angle>=-180&&v.items[0].angle<180);
};
function arc(engine,a,u,angle,v=0){
 const p=anchor(a,u<.5?1:0),start=anchor(a,u,v),t=angle*Math.PI/180;
 const x=start.x-p.x,y=start.y-p.y;
 return engine.move(a.x+x*(Math.cos(t)-1)-y*Math.sin(t),a.y+x*Math.sin(t)+y*(Math.cos(t)-1));
}

test('S2.0 · 笔身平移保持偏心抓点，越过画纸不受阻，原对象未动',()=>{
 const a=pose(258,206,26),u=.63,v=-.61;
 const before=anchor(a,u,v),engine=drag(a,u,{},v);
 const result=engine.move(435,246);
 accepted(result);
 assert.equal(result.effect.kind,'push');
 assert.equal(result.effect.pivot,null);
 assert.equal(result.effect.pressed,true);
 assert.equal(result.effect.blocked,false);
 samePoint(result.effect.grip,{x:before.x+177,y:before.y+40});
 near(result.items[0].angle,26);
 assert.deepEqual(a,pose(258,206,26));
});

test('S2.0 · 笔尖与橡皮端绕另一端转动，握点随指针且转向可逆',()=>{
 const a=pose();
 for(const u of [.06,.94]){
  const v=.32,e=drag(a,u,{},v),pivot=anchor(a,u<.5?1:0);
  for(const theta of [10,29,45,19,0,-21]){
   const view=arc(e,a,u,theta,v);
   accepted(view);
   assert.equal(view.effect.kind,'turn');
   assert.equal(view.effect.heldEnd,u<.5?'eraser':'tip');
   samePoint(view.effect.pivot,pivot);
   samePoint(anchor(view.items[0],u<.5?1:0),pivot);
   samePoint(view.effect.grip,anchor(view.items[0],u,v));
   near(view.items[0].angle,theta);
  }
  assert.equal(e.lift(),null);
 }
});

test('S2.0 · 两端沿自身轴线推，后续改变方向不切换；缺少局部命中时用按下位置',()=>{
 for(const a of [pose(),pose(380,235,68),pose(381,216,-149)]){
  const theta=a.angle*Math.PI/180;
  for(const u of [.02,.98]){
   const e=pencilDrag([a],a.id,anchor(a,u),{},defaults,layout);
   for(const [x,y] of [[23*Math.cos(theta),23*Math.sin(theta)],[-8,43],[16,-35]]){
    const v=e.move(a.x+x,a.y+y);
    accepted(v);
    assert.equal(v.effect.kind,'push');
    near(v.effect.hit.u,u);
    near(v.items[0].angle,a.angle);
   }
  }
 }
});

test('S2.0 · 端区、切向比例、起转门槛、灵敏度与微动阈值分别生效',()=>{
 const a=pose(),decide=(p,dx,dy)=>drag(a,.8,p).move(a.x+dx,a.y+dy).effect.kind;
 assert.equal(decide({end:.1},0,30),'push');
 assert.equal(decide({end:.32},0,30),'turn');
 assert.equal(decide({ratio:1},14,20),'turn');
 assert.equal(decide({ratio:2.4},14,20),'push');
 assert.equal(decide({turnStart:24},0,18),'pending');
 assert.equal(decide({turnStart:3},0,18),'turn');
 for(const gain of [.5,1,1.8])near(arc(drag(a,1,{gain}),a,1,16).items[0].angle,16*gain);
 for(const slop of [1,10]){
  const g=drag(a,.5,{slop});
  assert.equal(g.beyondSlop(slop-.1,0),false);
  assert.equal(g.move(a.x+slop-.1,a.y).effect.kind,'pending');
  assert.equal(g.beyondSlop(slop,0),true);
  assert.equal(g.move(a.x+slop,a.y).effect.kind,'push');
 }
});

test('S2.0 · 跨越 ±180° 连续绕转，指针经过支点不突然掉头',()=>{
 const a=pose(412,249,170),e=drag(a,1),turned=arc(e,a,1,23);
 accepted(turned);
 near(turned.items[0].angle,-167);
 const pivot=turned.effect.pivot,tip=anchor(a,1);
 const through=e.move(a.x+pivot.x-tip.x,a.y+pivot.y-tip.y);
 near(through.items[0].angle,-167);
 const past=arc(e,a,1,182);
 near(past.items[0].angle,-167);
 near(arc(e,a,1,187).items[0].angle,-162);
});

test('S2.0 · 减速距离和阻力可调，固定同一轨迹拆成 1 到 100 帧均停在同一位置',()=>{
 const a=pose(511,222);
 function stroke(n,params={},d=25){
  let v;
  const engine=drag(a,.5,params);
  for(let i=1;i<=n;i++){
   v=engine.move(a.x+d*i/n,a.y);
   accepted(v);
  }
  return v;
 }
 const standard=stroke(1);
 assert.ok(!standard.effect.blocked&&standard.effect.pressure>0);
 near(stroke(1,{resistance:0}).items[0].x,536);
 near(stroke(1,{brake:0}).items[0].x,536);
 assert.ok(stroke(1,{resistance:1}).items[0].x<standard.items[0].x);
 assert.ok(stroke(1,{brake:42}).items[0].x<standard.items[0].x);
 for(const n of [2,7,40,100]){
  near(stroke(n).items[0].x,standard.items[0].x);
  near(stroke(n,{},48).effect.pressure,stroke(1,{},48).effect.pressure);
 }
});

test('S2.0 · 单次快速越过卷笔刀不穿越，阻力为零仍止住，反向一格就离开',()=>{
 const a=pose(511,222);
 for(const resistance of [0,.55,1]){
  const g=drag(a,.5,{resistance});
  const hit=g.move(1100,222);
  accepted(hit);
  assert.ok(hit.effect.blocked);
  assert.equal(hit.effect.obstacle,'block');
  near(hit.items[0].x,539);
  assert.ok(hit.contacts.length&&hit.contacts[0].nx>.99);
  near(g.move(1100,222).items[0].x,539);
  const back=g.move(1099,222);
  accepted(back);
  assert.ok(!back.effect.blocked);
  near(back.items[0].x,538);
  assert.equal(back.effect.pressure,0);
 }
});

test('S2.0 · 贴住桌沿后可平行滑动和立即反推',()=>{
 const a=pose(260,236),g=drag(a);
 const wall=g.move(-300,236);
 accepted(wall);
 assert.equal(wall.effect.obstacle,'wall');
 near(wall.items[0].x,layout.bounds.left+a.w/2);
 const slide=g.move(-300,313);
 accepted(slide);
 near(slide.items[0].y,313);
 const back=g.move(-299,313);
 near(back.items[0].x,wall.items[0].x+1);
});

test('S2.0 · 拨动撞上卷笔刀，整段弧线扫掠无穿透，不留需抵消的转角',()=>{
 const a=pose(614,96);
 for(const samples of [1,12,48]){
  const g=drag(a,1);
  let hit;
  for(let i=1;i<=samples;i++){
   hit=arc(g,a,1,49*i/samples);
   accepted(hit);
  }
  assert.equal(hit.effect.obstacle,'block');
  assert.ok(hit.items[0].angle>19&&hit.items[0].angle<25);
  const back=arc(g,a,1,48);
  accepted(back);
  near(back.items[0].angle,hit.items[0].angle-1);
  assert.equal(back.effect.obstacle,null);
 }
});

test('S2.0 · 拿起可跨越卷笔刀，非法落点恢复拾取快照，抬起高度不写入位置',()=>{
 const a=pose(511,222);
 for(const liftHeight of [50,110]){
  const e=drag(a,.99,{liftHeight});
  e.move(a.x,a.y);
  const start=e.lift();
  assert.equal(start.effect.kind,'carry');
  assert.equal(start.effect.z,liftHeight);
  assert.deepEqual(start.items,[a]);
  for(const [x,y,blocked] of [[719,222,'block'],[860,430,'wall']]){
   const invalid=e.move(x,y);
   assert.ok(!invalid.valid&&invalid.effect.dropBlocked&&!invalid.effect.blocked);
   assert.equal(invalid.effect.obstacle,blocked);
   assert.equal(invalid.contacts.length,0);
   assert.deepEqual(e.release(invalid).items,[a]);
  }
  const landing=e.release(e.move(721,378));
  accepted(landing);
  assert.equal(landing.items[0].z,0);
  samePoint(landing.items[0],{x:721,y:378});
 }
});

test('S2.0 · PlaySession 偏心抓取、非法落笔、有效跨区和单步撤销',()=>{
 const s=new PlaySession(drawingScene(defaults,'brake'));
 const a=s.items[0],start=anchor(a,.87,.2);
 const take=()=>s.begin(a.id,start.x,start.y,{hit:{u:.87,v:.2}});
 const original=s.committed;
 take();s.lift();s.move(start.x+200,start.y);
 assert.ok(!s.end()&&!s.steps);
 assert.equal(s.committed,original);
 take();s.lift();
 const v=s.move(start.x+165,start.y+148);
 samePoint(v.effect.grip,{x:start.x+165,y:start.y+148});
 assert.ok(s.end()&&s.steps===1);
 samePoint(s.committed[0],{x:a.x+165,y:a.y+148});
 s.undo();
 assert.deepEqual(s.items,original);
});

test('S2.0 · bindPush 轻触与静止长按不记步，长按后直接搬运，完成一次计一步',async()=>{
 const s=new PlaySession(drawingScene(defaults,'brake')),a=s.items[0];
 const events={},noop=()=>{};
 const canvas={style:{},addEventListener:(k,f)=>events[k]=f,hasPointerCapture:()=>false,
   setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,right:900,bottom:510})};
 const stage={point:(x,y)=>({x,y}),xy:(x,y)=>[x,y],hit:()=>({...a,gesture:{hit:{u:.5,v:0}}})};
 bindPush(canvas,{session:s,stage,enabled:()=>true,action:noop,mark:noop,holdMs:6,frame:()=>1,
  interruptHint:noop,drop:noop,audio:{trigger:noop,rest:noop,motion:noop}});
 function send(type,x=a.x,y=a.y){
  events['pointer'+type]({pointerId:1,pointerType:'touch',isPrimary:true,button:0,
   preventDefault:noop,clientX:x,clientY:y});
 }
 send('down');send('up');
 assert.equal(s.steps,0);
 send('down');send('move',a.x+2);await delay(18);
 assert.equal(s.hand.view.effect.kind,'carry');
 send('up',a.x+2);
 assert.equal(s.steps,0);
 send('down');await delay(18);
 send('move',719,222);send('up',719,222);
 assert.equal(s.steps,0);
 send('down');await delay(18);
 send('move',719,222);send('up',721,380);
 assert.equal(s.steps,1);
 samePoint(s.items[0],{x:721,y:380});
});
