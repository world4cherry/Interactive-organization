import assert from 'node:assert/strict';
import {test} from 'node:test';
import {safeTurn} from '../src/drawing/deflect.js';
import {inspect} from '../src/drawing/footprint.js';
import {pairGap} from '../src/drawing/pairs.js';
import {layoutFor,pencil} from '../src/drawing/scene.js';
import {defaults} from '../src/drawing/settings.js';

// Explicit raised rails for the historical bounded-layout contract.
import {surfaceBounds} from '../src/support.js';
const layout={...layoutFor(defaults),bounds:surfaceBounds,surface:null};
const pen=(id,x,y,angle=0)=>Object.freeze({...pencil,id,x,y,angle});
const near=(x,y,eps=1e-5)=>assert.ok(Math.abs(x-y)<eps,`${x} ≠ ${y}`);
function valid(items){
 for(let i=0;i<items.length;i++){
  assert.ok(inspect(items[i],layout).valid);
  for(let j=0;j<i;j++)assert.ok(pairGap(items[i],items[j]).gap>=-1e-6);
 }
}
function turn(items,index,delta){
 const before=items[index];
 valid(items);
 const result=safeTurn(Object.freeze(items),index,delta,layout);
 assert.deepEqual({...result.pose,angle:before.angle},before);
 assert.ok(result.pose.angle>=-180&&result.pose.angle<180);
 assert.ok(result.applied*delta>=0&&Math.abs(result.applied)<=Math.abs(delta));
 valid(items.map((p,i)=>i===index?result.pose:p));
 return result;
}

test('S2.1.1 · 偏转固定中心，角度跨 ±180° 仍保留实际增量和方向',()=>{
 for(const sign of [-1,1]){
  const items=[pen('peer',400,410),pen('a',400,180,179*sign)];
  const q=turn(items,1,25*sign);
  assert.equal(q.applied,25*sign);
  assert.equal(q.pose.angle,-156*sign);
  assert.equal(q.blocked,false);
  assert.equal(items[1].angle,179*sign);
 }
});

test('S2.1.1 · 零量和亚容差请求不抖动，贴笔或贴墙可从相切态直接滑离',()=>{
 const row=[pen('a',400,180),pen('b',400,212)];
 for(const delta of [0,1e-9,-1e-9]){
  const q=turn(row,0,delta);
  assert.equal(q.applied,0);
  assert.equal(q.pose,row[0]);
  assert.equal(q.blocked,false);
 }
 for(const [items,inward] of [[row,-.3],[[pen('a',400,42)],.3]]){
  const hit=turn(items,0,inward);
  assert.equal(hit.pose,items[0]);
  assert.ok(hit.blocked);
  const away=turn(items,0,-inward);
  assert.equal(away.applied,-inward);
  assert.ok(!away.blocked);
 }
});

test('S2.1.1 · 笔端在单帧 24° 中途扫过邻笔、刀座或墙，首尾合法仍截到首碰',()=>{
 for(const sign of [1,-1]){
  const angle=-12*sign;
  for(const items of [
   [pen('a',300,222,angle),pen('driver',527.7,222)],
   [pen('a',539.25,222,angle)],
   [pen('a',758.25,398,angle)]
  ]){
   valid([{...items[0],angle:-angle},...items.slice(1)]);
   const q=turn(items,0,24*sign);
   assert.ok(q.blocked&&q.applied*sign>7&&q.applied*sign<8);
   const next={...q.pose,angle:q.pose.angle+sign*.001};
   if(items.length===2)assert.ok(pairGap(next,items[1]).gap < -1e-6);
   else assert.ok(!inspect(next,layout).valid);
   const contact=[q.pose,...items.slice(1)];
   assert.equal(turn(contact,0,sign*24).applied,0);
   assert.equal(turn(contact,0,-sign*.01).applied,-sign*.01);
  }
 }
});

test('S2.1.1 · 仅有 0.02 格余量仍可小幅偏转，继续顶压不会逐帧穿入',()=>{
 for(const sign of [-1,1]){
  const row=[pen('upper',400,147.98),pen('middle',400,180),pen('lower',400,212.02)];
  const hit=turn(row,1,sign*25);
  assert.ok(hit.blocked);
  near(hit.applied,sign*.012745);
  const narrow=[row[0],hit.pose,row[2]];
  for(const magnitude of [25,12,.5,.01,25]){
   const q=turn(narrow,1,magnitude*sign);
   assert.equal(q.pose,hit.pose);
   assert.equal(q.applied,0);
  }
  assert.equal(turn(narrow,1,-.01*sign).applied,-.01*sign);
 }
});

test('S2.1.1 · 多个相邻物同时限制时按路径先后截停，不依赖数组顺序',()=>{
 const a=pen('active',400,180),early=pen('early',400,146.5),late=pen('late',400,212.6);
 const first=turn([a,early],0,25),second=turn([a,late],0,25);
 assert.ok(first.applied>0&&second.applied>first.applied);
 near(turn([late,a,early],1,25).applied,first.applied);
 near(turn([early,late,a],2,25).applied,first.applied);
});

test('S2.1.1 · 逐支偏转以最新快照为准，第二支不能侵入第一支已转过的空间',()=>{
 const a=pen('a',400,180),b=pen('b',400,212.4);
 const first=turn([a,b],0,-.2),second=turn([first.pose,b],1,.2);
 assert.equal(first.applied,-.2);
 assert.ok(second.blocked&&second.applied>0&&second.applied<.06);
 near(pairGap(first.pose,second.pose).gap,0);
 assert.equal(turn([a,b],1,.2).applied,.2);
});

test('S2.1.1 · 绕过刀座和笔端的精确相切弧可通过，向内收紧千分之一格即截停',()=>{
 const r=Math.hypot(114,1.1*32/55.8);
 for(const inward of [0,.001]){
  const rows=[
   [pen('a',653-r+inward,222,-12)],
   [pen('a',300,222,-12),pen('b',300+r+114-inward,222)]
  ];
  for(const items of rows){
   const q=turn(items,0,24);
   assert.equal(q.blocked,!!inward);
   if(inward)assert.ok(q.applied>11&&q.applied<12);
   else assert.equal(q.applied,24);
  }
 }
});
