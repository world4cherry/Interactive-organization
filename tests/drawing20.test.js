import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {drawingScene,examples} from '../src/drawing/scene.js';
import {defaults,rows,format,settings} from '../src/drawing/settings.js';
import {deskView} from '../src/drawing/stage.js';

test('S2 · 24 项数值参数独立限幅和取整，不接纳非有限值、场景数据和额外键',()=>{
 assert.equal(rows.length,24);
 assert.equal(Object.keys(defaults).length,25);
 for(const [key,,initial,lo,hi,step,unit] of rows){
  assert.equal(settings({[key]:NaN})[key],initial);
  assert.equal(settings({[key]:lo-100})[key],lo);
  assert.equal(settings({[key]:hi+100})[key],hi);
  assert.equal(settings({[key]:initial+step*.49})[key],initial);
  assert.ok(format(initial,unit,step).endsWith(unit));
 }
 assert.deepEqual(settings({x:400,example:'tip',hold:'25',end:Infinity}),defaults);
});

test('S2.0 · 各尺寸极值下的五个起点均可编辑，笔尖深入 2 格，近擦角不压纸',()=>{
 for(const paperW of [226,300,364])for(const paperH of [154,216,272]){
  const params={...defaults,paperW,paperH};
  for(const key in examples){
   const s=new PlaySession(drawingScene(params,key));
   assert.ok(s.goal.valid&&s.goal.viewable);
   if(key==='tip')assert.ok(Math.abs(s.goal.overlap-2)<1e-5&&!s.goal.ready);
   if(key==='corner')assert.ok(!s.goal.pressed&&s.goal.ready);
   if(key==='free')assert.ok(s.goal.covered);
   assert.equal(s.steps,0);
  }
 }
});

test('S2.0 · 容差和纸宽即时复算，对撤销也生效，物理深度与合规状态分别保留',()=>{
 const p={...defaults},s=new PlaySession(drawingScene(p,'tip'));
 const original=s.items;
 assert.equal(s.goal.ready,false);
 p.tolerance=2;
 assert.ok(s.goal.ready&&s.goal.pressed);
 p.tolerance=1.9;
 assert.equal(s.goal.ready,false);
 assert.equal(s.items,original);
 assert.ok(s.apply([{...original[0],x:166}]));
 assert.ok(s.goal.ready);
 p.paperW=226;
 assert.ok(s.undo()&&s.goal.ready&&!s.goal.pressed);
 p.paperW=300;
 assert.ok(!s.goal.ready&&s.goal.pressed);
 assert.equal(s.steps,0);
});

test('S2.0 · 纯改朝向和绕回同一方向正确计步，越界、穿插和篡改尺寸均拒收',()=>{
 const s=new PlaySession(drawingScene(defaults)),p=s.items[0];
 for(const patch of [{angle:p.angle+360},{x:-25},{x:715,y:222},{angle:NaN},{w:90},{z:55}]){
  assert.equal(s.apply([{...p,...patch}]),false);
 }
 assert.equal(s.steps,0);
 assert.ok(s.apply([{...p,angle:p.angle+180}]));
 assert.equal(s.steps,1);
 assert.equal(s.items[0].angle,166);
 assert.ok(s.undo());
 assert.deepEqual(s.items[0],p);
});

test('S2.0 · 横竖屏、三视角和高度变化下桌面坐标均能往返',()=>{
 for(const [width,height] of [[374,430],[510,298],[940,666],[330,268]]){
  for(const angle of [45,69,90]){
   const v=deskView({left:19,top:74,width,height},angle);
   for(const [x,y,z] of [[28,26,0],[872,484,0],[719,222,38],[288,234,17.25],[450,255,85]]){
    const [sx,sy]=v.xy(x,y,z),q=v.point(sx,sy,z);
    assert.ok(sx>=19&&sx<=19+width&&sy>=74&&sy<=74+height);
    assert.ok(Math.hypot(q.x-x,q.y-y)<1e-7);
   }
  }
 }
});
