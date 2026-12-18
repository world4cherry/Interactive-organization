import assert from 'node:assert/strict';
import {test} from 'node:test';
import {studioScene} from '../src/studio/scene.js';
import {PlaySession} from '../src/session.js';
import {matchNeighbour} from '../src/studio/align.js';

const scene=studioScene();
const pose=points=>scene.make().map((p,i)=>{
 const [x,y,angle]=points[i];return {...p,x,y,angle};
});
const column=pose([0,1,2,3,4].map(i=>[40+i*48,250,90]));
const both=pose([[144,140,0],[144,184,0],[144,228,0],[735,354,-180],[735,398,-180]]);
const change=(items,index,patch)=>items.map((p,i)=>i===index?{...p,...patch}:p);

function refuse(items,reason){
 const s=new PlaySession(scene);
 assert.ok(s.apply(items));
 const goal=s.goal;
 assert.ok(goal.valid&&!goal.covered&&goal.viewable&&!goal.ready&&!goal.neat);
 assert.equal(goal.order.issue,reason);
 assert.ok(items.some(p=>p.id===goal.focus));
 assert.ok(!s.save()&&s.watch()&&s.review()&&!s.save());
 const raw=scene.archive(items);
 assert.equal(s.loadSaved(raw),false);
 assert.ok(s.loadDraft(raw)&&!s.goal.ready&&!s.saved);
}
test('上一版三桌实际清纸散放都必须拒收，欣赏与存草稿仍然可用',()=>{
 for(const points of [[[168,292],[448,87],[737,334]],[[168,292],[164,415],[162,210]],[[168,292],[448,87],[712,393]]]){
  const items=scene.make();
  points.forEach(([x,y],i)=>Object.assign(items[i],{x,y}));
  refuse(items,'alone');
 }
});
test('五支横排、竖排、斜排与两组相反方向均成立，不比较颜色、位置顺序',()=>{
 for(const angle of [0,90,179,-180]){
  const r=angle*Math.PI/180;
  const line=pose([1,-2,2,-1,0].map(k=>[450-37*k*Math.sin(r),255+37*k*Math.cos(r),angle]));
  // Translate the row to the left margin.
  const placed=line.map(p=>({...p,x:p.x-305}));
  assert.ok(scene.evaluate(placed).ready);
 }
 const r=-15*Math.PI/180;
 const diagonal=pose([1,-2,2,-1,0].map(k=>[149-39*k*Math.sin(r),260+39*k*Math.cos(r),-15]));
 for(const items of [column,diagonal,both,change(both,3,{angle:179})]){
  assert.ok(scene.evaluate(items).ready);
  assert.ok(scene.reopen(scene.archive(items),true));
 }
});
test('同组一支反向、两支反向、零度跨界及任意单笔翻转',()=>{
 for(let i=0;i<5;i++)refuse(change(column,i,{angle:-90}),'direction');
 refuse(change(change(column,0,{angle:-90}),1,{angle:-90}),'direction');
 refuse(change(both,3,{angle:0}),'direction');
 assert.equal(scene.evaluate(change(both,1,{angle:-2})).ready,true);
});
test('落单、歪斜、首尾参差、递增错位和间距不匀均不能漏过',()=>{
 refuse(change(both,0,{y:40}),'alone');
 refuse(change(column,2,{angle:80}),'angle');
 refuse(change(column,2,{y:263}),'edge');
 refuse(column.map((p,i)=>({...p,y:246+i*4})),'edge');
 refuse(change(column,2,{x:142}),'spacing');
 refuse(change(column,4,{x:245}),'gap');
 refuse(change(column,0,{x:8}),'overhang');
});
test('正规扇形允许两个方向，折线和一支乱转均拒绝',()=>{
 for(const sign of [-1,1]){
  const fan=column.map((p,i)=>({...p,angle:90+sign*(i-2)*4}));
  const result=scene.evaluate(fan);
  assert.equal(result.order.groups[0].kind,'fan');
  assert.ok(result.ready);
  refuse(change(fan,2,{angle:90+sign*6}),'angle');
  refuse(change(fan,2,{angle:-90}),'direction');
 }
});
test('相邻两组不能按笔尖方向先分组而绕过检查',()=>{
 const near=column.map((q,i)=>({...q,angle:i<2?90:-90}));
 refuse(near,'direction');
 const s=new PlaySession(scene);
 assert.ok(s.apply(both)&&s.save());
 const saved=s.saved;
 assert.ok(s.edit()&&s.apply(change(both,4,{angle:0})));
 assert.ok(!s.goal.ready&&!s.save());
 assert.equal(s.saved,saved);
 assert.ok(s.undo()&&s.goal.ready);
});
test('同向近邻仅辅助当前提起的笔。不改推移、拒放、反向笔和关闭辅助的操作',()=>{
 const move=(params,lift,x,y)=>{
  const s=new PlaySession(studioScene(params));
  const next=change(both,0,{x:151,y:71,angle:7});
  assert.ok(s.apply(next));const start=s.items;
  s.begin('pencil0',151,71);
  if(lift)s.lift();
  const v=s.move(x,y);
  assert.deepEqual(v.items.slice(1),start.slice(1));
  return {s,v};
 };
 const {s,v}=move({},true,149,137);
 assert.equal(v.effect.aligned,'pencil1');
 assert.equal(v.items[0].angle,0);
 assert.ok(s.end()&&s.goal.ready&&s.undo()&&!s.goal.ready);
 assert.ok(!move({align:false},true,149,137).v.effect.aligned);
 assert.ok(!move({},false,149,137).v.effect.aligned);
 assert.ok(!move({},true,144,184).v.valid);
 const reversed=change(both,0,{angle:179});
 assert.equal(matchNeighbour(reversed,reversed[0],scene.evaluate),null);
});
