import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {anchor,turnPath} from '../src/manipulation/rod.js';
import {approach} from '../src/manipulation/approach.js';
import {pencilDrag} from '../src/drawing/drag.js';
import {advance} from '../src/drawing/chain.js';
import {sweep} from '../src/drawing/footprint.js';
import {pairGap} from '../src/drawing/pairs.js';
import {defaults} from '../src/drawing/settings.js';
import {drawingScene,layoutFor,tableGoal,pencil} from '../src/drawing/scene.js';

// Explicit raised rails for the historical bounded-layout contract.
import {surfaceBounds} from '../src/support.js';
const layout={...layoutFor(defaults),bounds:surfaceBounds,surface:null};
const make=name=>drawingScene(defaults,name).make();
const pen=(id,x,y,angle=0)=>Object.freeze({...pencil,id,x,y,angle});
const near=(actual,expected,tol=1e-5)=>assert.ok(Math.abs(actual-expected)<tol,
 `${actual} ≠ ${expected}`);
function grab(items,params={},u=.5,i=0){
 const a=items[i];
 // Preserve the exact S2.1 contract, including oblique contacts, with
 // passive response disabled. The new tests compare both switch positions.
 return pencilDrag(items,a.id,anchor(a,u),{hit:{u,v:0}},{passive:false,...params},layout);
}
function accepted(view){
 assert.ok(view.valid,view.reason);
 const verdict=tableGoal(view.items,defaults);
 assert.ok(verdict.valid,JSON.stringify(verdict.clashes));
 assert.ok(view.effect.pressure>=0&&view.effect.pressure<=1);
 return view;
}
function stroke(items,x,y,steps=1,params={}){
 const engine=grab(items,params),a=items[0];
 let view;
 for(let i=1;i<=steps;i++)view=accepted(engine.move(a.x+(x-a.x)*i/steps,a.y+(y-a.y)*i/steps));
 return view;
}
function arc(engine,a,angle){
 const theta=angle*Math.PI/180;
 return accepted(engine.move(a.x+a.w*(Math.cos(theta)-1),a.y+a.w*Math.sin(theta)));
}

test('S2.1 · 有间隙时不传力，相切平滑抽出，反拖一格立即释放',()=>{
 const items=make('parallel'),g=grab(items),[a,b]=items;
 const y=b.y-a.h;
 for(const target of [y-2,y]){
  const v=accepted(g.move(a.x,target));
  assert.deepEqual(v.items[1],b);
  assert.deepEqual(v.effect.pushed,[]);
 }
 const pushed=accepted(g.move(a.x,y+12));
 assert.equal(pushed.effect.obstacle,'pencil');
 assert.ok(pushed.effect.contact&&!pushed.effect.blocked);
 assert.deepEqual(pushed.effect.pushed,[b.id]);
 near(pushed.items[1].y,b.y+12/1.18);
 near(pushed.contacts[0].ny,1);
 const back=accepted(g.move(a.x,y+11));
 near(back.items[0].y,pushed.items[0].y-1);
 assert.deepEqual(back.items[1],pushed.items[1]);
 assert.equal(back.effect.pressure,0);
 assert.deepEqual(back.contacts,[]);
 const tight=make('tight'),side=accepted(grab(tight,{transfer:0},.5,2).move(222,tight[2].y));
 near(side.items[2].x,222);
 assert.deepEqual(side.effect.pushed,[]);
 for(const i of [0,1,3,4])assert.deepEqual(side.items[i],tight[i]);
});

test('S2.1 · 法向传力可调，沿笔身跟随分量连续变化，其他笔保留朝向',()=>{
 const a=[pen('a',400,180),pen('b',400,212)];
 for(const transfer of [0,.5,1]){
  const v=stroke(a,400.8,192,1,{transfer,chainResistance:0});
  near(v.items[1].x,400+.8*(1-transfer));
  near(v.items[1].y,224);
  near(v.items[1].angle,0);
 }
});

test('S2.1 · 斜推跨越两条接触法线，1 至 100 次采样不被笔箍卡住',()=>{
 const items=make('glancing'),single=stroke(items,400,288);
 assert.ok(single.items[1].y>350&&!single.effect.blocked);
 for(const steps of [5,25,100]){
  const v=stroke(items,400,288,steps);
  v.items.forEach((q,i)=>{
   near(q.x,single.items[i].x);near(q.y,single.items[i].y);
   near(q.angle,items[i].angle);
  });
 }
});

test('S2.1 · 单帧斜滑越过笔端，已脱离的邻笔不会随剩余行程移动',()=>{
 const items=[pen('a',200,100),pen('b',200,132)];
 const single=stroke(items,550,130),split=stroke(items,550,130,100);
 assert.ok(pairGap(...single.items).gap>50);
 assert.ok(single.items[1].y<148&&single.items[1].x<206);
 near(single.items[1].x,split.items[1].x,1);
 near(single.items[1].y,split.items[1].y,1);
});

test('S2.1 · 五支逐个接力，阻力只在接触后生效，压力随带动支数增长',()=>{
 const items=make('chain'),a=items[0];
 let pressure=0;
 [13,30,48,86].forEach((dy,i)=>{
  const v=stroke(items,a.x,a.y+dy);
  assert.deepEqual(v.effect.pushed,items.slice(1,i+2).map(q=>q.id));
  assert.ok(v.effect.pressure>pressure);
  pressure=v.effect.pressure;
  for(let j=0;j<items.length;j++){
   if(j>i+1)assert.deepEqual(v.items[j],items[j]);
   else near(v.items[j].y,v.items[0].y+j*a.h);
  }
 });
 for(const resistance of [0,.18,1]){
  const params={chainResistance:resistance};
  const single=stroke(items,a.x,a.y+150,1,params);
  const allTouch=12*(4+6*resistance);
  near(single.items[0].y,a.y+48+(150-allTouch)/(1+4*resistance));
  for(const n of [3,25,100]){
   const split=stroke(items,a.x,a.y+150,n,params);
   split.items.forEach((q,i)=>near(q.y,single.items[i].y));
  }
 }
});

test('S2.1 · 连推上限为 0 到 4，超过上限在下一支笔前停止而非回退整步',()=>{
 const items=make('chain'),a=items[0];
 for(let n=0;n<=4;n++){
  const g=grab(items,{pushLimit:n}),v=accepted(g.move(a.x,a.y+145));
  assert.equal(v.effect.limit,n<4);
  assert.equal(v.effect.blocked,n<4);
  assert.deepEqual(v.effect.pushed,items.slice(1,n+1).map(q=>q.id));
  if(n<4)near(v.items[0].y,a.y+12*(n+1));
  for(let j=n+1;j<items.length;j++)assert.deepEqual(v.items[j],items[j]);
  const back=accepted(g.move(a.x,a.y+144));
  near(back.items[0].y,v.items[0].y-1);
  assert.deepEqual(back.items.slice(1),v.items.slice(1));
 }
});

test('S2.1 · 快推全排到墙，双笔向右抵住刀座，末端受阻后无反拖死区',()=>{
 const items=make('chain'),a=items[0];
 for(const n of [1,20,100]){
  const hit=stroke(items,a.x,680,n);
  assert.equal(hit.effect.obstacle,'wall');
  assert.equal(hit.effect.pressure,1);
  assert.ok(hit.contacts.some(c=>c.a==='pencil4'&&c.b==='wall'));
  hit.items.forEach((q,i)=>near(q.y,340+32*i));
 }
 const pair=make('opposed'),g=grab(pair),v=accepted(g.move(950,222));
 assert.equal(v.effect.obstacle,'block');
 near(v.items[1].x,539);
 near(v.items[0].x,311);
 const back=accepted(g.move(949,222));
 near(back.items[0].x,310);
 near(back.items[1].x,539);
 assert.deepEqual(back.effect.pushed,[]);
});

test('S2.1 · 旋转传力为零或连推上限为零时首碰即止，反向一度立即脱离',()=>{
 for(const name of ['arc','chain'])for(const params of [{turnPush:0},{pushLimit:0}]){
  const items=make(name),g=grab(items,params,1),a=items[0];
  const hit=arc(g,a,22);
  assert.equal(hit.effect.kind,'turn');
  assert.equal(hit.effect.obstacle,'pencil');
  assert.equal(hit.effect.limit,params.pushLimit===0);
  assert.ok(hit.effect.blocked);
  assert.deepEqual(hit.items.slice(1),items.slice(1));
  const back=arc(g,a,21);
  near(back.items[0].angle,hit.items[0].angle-1);
  assert.equal(back.effect.blocked,false);
  assert.equal(back.effect.pressure,0);
 }
});

test('S2.1 · 旋转传力越大邻笔移动越远、压力越轻，支点不漂移，可继续带动四支笔',()=>{
 const items=make('arc'),a=items[0],pivot=anchor(a,0);
 let pressure=1,y=items[1].y,angle=0;
 for(const turnPush of [.3,.65,1]){
  const v=arc(grab(items,{turnPush},1),a,22);
  assert.ok(v.items[1].y>y&&v.items[0].angle>angle&&v.effect.pressure<pressure);
  y=v.items[1].y;angle=v.items[0].angle;pressure=v.effect.pressure;
  near(v.items[1].angle,items[1].angle);
  near(anchor(v.items[0],0).x,pivot.x);
  near(anchor(v.items[0],0).y,pivot.y);
 }
 const row=make('chain'),multi=arc(grab(row,{turnPush:1},1),row[0],22);
 assert.deepEqual(multi.effect.pushed,row.slice(1).map(q=>q.id));
 assert.ok(multi.items[4].y>row[4].y);
});

test('S2.1 · 跨 180° 的放大圆弧，邻笔先于刀座相碰，不能按短弧漏检',()=>{
 const custom={bounds:{left:10,top:10,right:900,bottom:900},block:{x:230,y:240,w:22,h:22}};
 const a=pen('a',514,400),b=pen('b',242,350);
 const path=turnPath(a,{x:400,y:400},250*Math.PI/180),params={...defaults,pushLimit:0};
 const free=approach(path,(at,s)=>sweep(at,s,custom),params);
 assert.equal(free.obstacle,'block');
 const hit=advance([a,b],a.id,path,true,params,custom,free);
 assert.equal(hit.obstacle,'pencil');
 assert.ok(hit.pose.angle<free.pose.angle&&hit.pose.angle>-180);
 near(pairGap(...hit.items).gap,0);
});

test('S2.1 · 拿起越过多支笔，压在邻笔上不可落下，空位可放且未挪动其他笔',()=>{
 const items=make('chain'),g=grab(items),a=items[0];
 assert.equal(g.lift().effect.kind,'carry');
 for(const b of items.slice(1)){
  const invalid=g.move(b.x,b.y);
  assert.ok(!invalid.valid&&invalid.effect.dropBlocked&&!invalid.effect.blocked);
  assert.equal(invalid.effect.obstacle,'pencil');
  assert.deepEqual(invalid.effect.pushed,[]);
  assert.equal(g.release(invalid).items,items);
 }
 const landed=accepted(g.release(g.move(a.x,402)));
 near(landed.items[0].y,402);
 near(landed.items[0].z,0);
 assert.deepEqual(landed.items.slice(1),items.slice(1));
});

test('S2.1 · PlaySession 整次连推仅记一步，取消、撤销和非法落笔恢复全排',()=>{
 const s=new PlaySession(drawingScene(defaults,'chain')),original=s.items,[a,b]=original;
 const begin=()=>assert.ok(s.begin(a.id,a.x,a.y,{hit:{u:.5,v:0}}));
 begin();s.move(a.x,a.y+160);
 assert.notDeepEqual(s.items,original);
 assert.equal(s.committed,original);
 assert.ok(s.cancel());
 assert.equal(s.items,original);
 begin();s.lift();s.move(b.x,b.y);
 assert.equal(s.end(),false);
 assert.equal(s.items,original);
 begin();s.move(a.x,a.y+47);s.move(a.x,a.y+160);
 assert.ok(s.end());
 assert.equal(s.steps,1);
 assert.ok(s.items[4].y>original[4].y);
 assert.ok(s.undo());
 assert.equal(s.items,original);
});
