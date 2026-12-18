import test from 'node:test';
import assert from 'node:assert/strict';
import {createGrip} from '../src/arrange/grip.js';
import {createPivot} from '../src/arrange/pivot.js';
import {shelf} from '../src/shelf/definition.js';
import {initPhysics,simulate,bookBox,penetration,checkStability} from '../src/reading/physics.js';
import {checkSurface} from '../src/reading/surfaces.js';

await initPhysics();
const rack=shelf.make().map(b=>({...b,zone:'shelf'}));
const single=[{...rack[2],x:450}];
const opened=rack.filter(b=>b.index!==3);
const leaned=simulate(opened,{},{type:'tip',side:1,id:'book2',power:.26}).items;
const make=(angle,v,zone='shelf')=>createGrip({angle,zone},{u:0,v});
const pivot=(items,kind='pivot',v=.9,u=0)=>createPivot(items,'book2',kind,{v,u});
const b=view=>view.items.find(b=>b.id==='book2');
const check=view=>{
  assert.ok(view.valid&&checkSurface(view.items).valid);
  const a=b(view);
  for(const q of view.items)if(a.id!==q.id)assert.ok(penetration(a,q)<.001);
};

test('抓点 · 顶部要横拨，斜脚要横拖，横书端头要明确上提，普通推书不变',()=>{
  for(const [angle,v,x,y,expected] of [
    [0,.78,25,10,'pivot'],[25,.18,-23,-9,'foot'],[-22,.9,19,1,'pivot'],
    [0,.15,34,1,'push'],[0,.5,12,0,'push'],[22,.21,14,32,'push'],
    [0,.9,32,37,'push'],[0,.91,-1,-100,'push'],[90,.06,5,-88,'raise'],
    [-90,.93,8,-58,'raise'],[-90,.93,7,33,'push'],[90,.1,36,-11,'push'],
    [90,.5,0,-160,'push']
  ])assert.equal(make(angle,v).move(x,y,16).kind,expected);
  assert.equal(make(90,.04,'desk').move(0,-120,20).kind,'push');
});

test('抓点 · 慢移和快移按同一方向判，停顿、反向和回到起点不改变操作',()=>{
  for(const count of [1,7,34]){
    const g=make(0,.96);
    assert.equal(g.move(6,3,16).kind,null);
    for(let i=1;i<=count;i++)g.move(i*48/count,i*8/count,360/count);
    for(const [x,y] of [[0,0],[3,128],[-87,0]])assert.equal(g.move(x,y,630).kind,'pivot');
  }
  const g=make(0,.98);
  assert.equal(g.move(4,18,20).kind,'push');
  assert.equal(g.move(120,10,400).kind,'push');
});

test('拨动 · 小角度回正，越过重心倒地，整段不替换原始书本',()=>{
  const before=structuredClone(single),engine=pivot(single);
  let previous=0;
  for(let x=0;x<=280;x+=5){
    const view=engine.move(x,0);
    check(view);
    assert.ok(view.effect.angle>=previous);
    previous=view.effect.angle;
    assert.equal(b(view).z,0);
  }
  assert.equal(previous,90);
  const mild=engine.move(25,0),strong=engine.move(105,0);
  assert.ok(!mild.effect.overCentre&&strong.effect.overCentre);
  assert.equal(b(simulate(mild.items)).angle,0);
  assert.equal(b(simulate(strong.items)).angle,90);
  assert.equal(b(simulate(engine.move(-105,0).items)).angle,-90);
  assert.deepEqual(engine.move(0,0).items,before);
  assert.deepEqual(single,before);
});

test('拨动 · 快速跨过邻书仍停在实际接触角，追加施力不穿插',()=>{
  const engine=pivot(opened);
  const a=engine.move(110,0),bump=engine.move(900,0);
  check(a);check(bump);
  assert.equal(bump.contacts[0].b,'book4');
  assert.ok(bump.effect.pressure>a.effect.pressure);
  assert.ok(Math.abs(a.effect.angle-bump.effect.angle)<.001);
  assert.ok(checkStability(simulate(bump.items).items).valid);
  assert.deepEqual(engine.move(0,0).items,opened);
  const edge=pivot([{...single[0],x:150}]).move(-750,0);
  assert.equal(edge.contacts[0].b,'wall');
  assert.ok(bookBox(b(edge)).left>=27.999);
});

test('扶正 · 顶部往回拉、脚向斜靠侧推均可回正，矮邻书的上角不会卡死',()=>{
  const foot=pivot(leaned,'foot',.1),top=pivot(leaned);
  let previous=b({items:leaned}).angle;
  for(let x=1;x<=120;x++){
    const view=foot.move(x,0);
    check(view);
    assert.ok(view.effect.angle<=previous);
    previous=view.effect.angle;
  }
  assert.equal(previous,0);
  assert.equal(top.move(-170,0).effect.angle,0);
  assert.deepEqual(foot.move(0,0).items,leaned);
});

test('提起 · 横书两端都能上提，靠架边仍可扶直，未过重心松手落回',()=>{
  for(const angle of [-90,90])for(const v of [.03,.97])for(const x of [189,450,711]){
    const flat=[{...single[0],angle,x}],engine=pivot(flat,'raise',v);
    assert.deepEqual(engine.move(0,0).items,flat);
    for(let y=1;y<235;y+=3)check(engine.move(0,-y));
    const partial=engine.move(0,-74);
    assert.equal(Math.abs(b(simulate(partial.items)).angle),90);
    const final=engine.move(0,-235);
    assert.equal(final.effect.angle,0);
    assert.ok(checkStability(final.items).valid);
  }
});

test('提起 · 被压住的底书拒绝抽动，顶书受架内高度与支点限制',()=>{
  const low={...single[0],angle:90},high={...rack[1],x:450,y:218,z:low.w,angle:90};
  const pair=[low,high];
  const blocked=pivot(pair,'raise',.1).move(0,-288);
  assert.equal(blocked.valid,false);
  assert.deepEqual(blocked.items,pair);
  const overhang=createPivot(pair,high.id,'raise',{v:.9}).move(0,-230);
  assert.equal(overhang.valid,false);
  const lower={...high,z:0},upper={...low,z:lower.w};
  const ceiling=pivot([lower,upper],'raise',.9).move(0,-240);
  assert.equal(ceiling.contacts[0].b,'ceiling');
  check(ceiling);
});
