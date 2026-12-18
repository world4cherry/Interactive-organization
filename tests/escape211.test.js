import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {anchor,slidePath,turnPath} from '../src/manipulation/rod.js';
import {approach} from '../src/manipulation/approach.js';
import {advance,pencilUnder} from '../src/drawing/chain.js';
import {safeTurn} from '../src/drawing/deflect.js';
import {pencilDrag} from '../src/drawing/drag.js';
import {sweep} from '../src/drawing/footprint.js';
import {defaults} from '../src/drawing/settings.js';
import {drawingScene,layoutFor,pencil,tableGoal} from '../src/drawing/scene.js';
import {worktop} from '../src/drawing/surface.js';
import {surfaceBounds} from '../src/support.js';

const open={...layoutFor(defaults),bounds:null,surface:worktop};
const pen=(id,x,y,angle=0)=>Object.freeze({...pencil,id,x,y,angle});
const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} ≠ ${b}`);
function step(items,path,turn=false,layout=open,p=defaults){
 const free=approach(path,(at,s)=>sweep(at,s,layout),p);
 const v=advance(Object.freeze(items),items[0].id,path,turn,p,layout,free);
 assert.ok(tableGoal(v.items,p,layout).valid);
 assert.deepEqual(v.items.map(a=>a.id),items.map(a=>a.id));
 return v;
}
const push=(items,x,y,layout=open,p=defaults)=>
 step(items,slidePath(items[0],items[0],{x,y}),false,layout,p);
const arc=(items,angle)=>step(items,turnPath(items[0],anchor(items[0],0),angle*Math.PI/180),true);
function quiet(v){
 assert.equal(v.blocked,false);
 assert.equal(v.obstacle,null);
 assert.equal(v.pressure,0);
 assert.deepEqual(v.contacts,[]);
}

test('S2.1.1 · 笔端可悬空，中心正好抵边仍受支撑，继续外推才落下',()=>{
 const a=pen('a',500,400);
 const g=pencilDrag([a],a.id,a,{hit:{u:.5,v:0}},defaults,open);
 for(const x of [835,900]){
  const v=g.move(x,a.y);
  near(v.items[0].x,x);
  assert.ok(!v.items[0].parked);
  assert.ok(!v.effect.blocked&&!v.effect.pressure&&!v.contacts.length);
 }
 const gone=g.move(980,a.y);
 near(gone.items[0].x,900);
 assert.ok(gone.valid&&gone.items[0].parked);
 assert.deepEqual(gone.effect.escaped,[a.id]);
 assert.deepEqual(g.move(700,400).items,gone.items);
 assert.equal(gone.effect.contact,false);
 assert.equal(gone.effect.pressure,0);
 assert.equal(a.x,500);
});

test('S2.1.1 · 同一采样内邻笔掉落即解除阻力，手持笔继续，越界不产生硬碰撞',()=>{
 const items=[pen('a',400,466),pen('b',400,498)];
 const v=push(items,400,491);
 quiet(v);
 assert.deepEqual(v.escaped,['b']);
 assert.deepEqual(v.pushed,[]);
 assert.ok(v.items[1].parked&&!v.items[0].parked);
 near(v.items[1].y,510);
 near(v.items[0].y,491-12*defaults.chainResistance);
 const back=push(v.items,400,v.pose.y-1);
 near(back.pose.y,v.pose.y-1);
 assert.equal(back.items[1],v.items[1]);
});

test('S2.1.1 · 逐支连落后按存活笔重建接触，单帧与多帧出界顺序和停点相同',()=>{
 const row=Array.from({length:5},(_,i)=>pen('p'+i,400,357+32*i));
 const partial=push(row,400,409);
 assert.deepEqual(partial.escaped,['p4']);
 assert.deepEqual(partial.pushed,['p1','p2','p3']);
 assert.deepEqual(partial.peers,partial.pushed);
 assert.ok(partial.contacts.every(c=>c.a!=='p4'&&c.b!=='p4'));
 assert.equal(partial.obstacle,'pencil');
 for(const samples of [1,10,100]){
  let items=row;
  const escaped=[];
  for(let i=0;i<samples;i++){
   const v=push(items,400,items[0].y+343/samples);
   escaped.push(...(v.escaped??[]));
   items=v.items;
   if(items[0].parked)quiet(v);
  }
  assert.deepEqual(escaped,['p4','p3','p2','p1','p0']);
  for(const q of items){
   assert.ok(q.parked);
   near(q.y,510);
  }
 }
 assert.ok(row.every(q=>!q.parked));
});

test('S2.1.1 · 同时越界不漏笔，已离桌的手持笔无法沿原手势拖回',()=>{
 const items=[pen('a',250,500),pen('b',478,500)];
 const out=push(items,350,550,open,{...defaults,transfer:0});
 quiet(out);
 assert.deepEqual(out.escaped,['a','b']);
 assert.ok(out.items.every(p=>p.parked));
 const back=push(out.items,260,380);
 assert.deepEqual(back.items,out.items);
 assert.deepEqual(back.escaped,[]);
 quiet(back);
});

test('S2.1.1 · 端头旋转中心在弧线中途越界，即使终点在桌内也停在首次离桌姿态',()=>{
 const v=arc([pen('a',414,410)],135);
 quiet(v);
 assert.deepEqual(v.escaped,['a']);
 near(v.pose.y,510);
 near(v.pose.angle,Math.asin(100/114)*180/Math.PI);
 near(anchor(v.pose,0).x,300);
 near(anchor(v.pose,0).y,410);
});

test('S2.1.1 · 拨动先让被动笔落下，余下转角仍能带动手持笔离桌',()=>{
 const items=[pen('a',358,460),pen('b',430,498)];
 const first=arc(items,20);
 quiet(first);
 assert.deepEqual(first.escaped,['b']);
 assert.ok(!first.pose.parked&&first.pose.angle>12);
 const both=arc(items,40);
 quiet(both);
 assert.deepEqual(both.escaped,['b','a']);
 near(both.items[1].y,510);
 near(both.pose.angle,Math.asin(50/114)*180/Math.PI);
});

test('S2.1.1 · 暂存笔不再阻碍平移、落点及偏转，也不会被继续偏转',()=>{
 const gone=Object.freeze({...pen('stored',400,510),parked:true});
 const active=pen('a',400,478);
 const items=[active,gone],v=push(items,400,505);
 near(v.pose.y,505);
 assert.equal(v.items[1],gone);
 assert.equal(pencilUnder(items,v.pose),undefined);
 assert.equal(safeTurn(items,0,-10,open).applied,-10);
 assert.equal(safeTurn(items,1,10,open).pose,gone);
 assert.equal(pencilDrag(items,gone.id,gone,{},defaults,open),null);
});

test('S2.1.1 · 开放桌面的实体卷笔刀优先阻挡，显式围挡仍然有效',()=>{
 const a=pen('a',400,222),hit=push([a],990,222);
 assert.equal(hit.obstacle,'block');
 near(hit.pose.x,539);
 assert.ok(!hit.pose.parked);
 for(const surface of [undefined,worktop]){
  const wall=push([pen('a',400,350)],400,650,{...open,surface,bounds:surfaceBounds});
  assert.equal(wall.obstacle,'wall');
  near(wall.pose.y,468);
  assert.ok(!wall.pose.parked);
 }
});

test('S2.1.1 · 连落预览立即取消保留原快照，确认后一次撤销恢复所有笔',()=>{
 const s=new PlaySession(drawingScene(defaults,'chain')),start=s.items,a=start[0];
 function run(){
  assert.ok(s.begin(a.id,a.x,a.y,{hit:{u:.5,v:0}}));
  const v=s.move(a.x,1100);
  assert.ok(v.items.every(b=>b.parked));
  assert.equal(s.committed,start);
 }
 run();
 assert.ok(s.cancel());
 assert.equal(s.items,start);
 assert.equal(s.steps,0);
 run();
 assert.ok(s.end());
 assert.ok(s.items.every(b=>b.parked));
 assert.equal(s.steps,1);
 assert.ok(s.undo());
 assert.equal(s.items,start);
});
