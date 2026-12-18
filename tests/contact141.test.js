import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arrangement} from '../src/arrange/scene.js';
import {presets} from '../src/arrange/tuning.js';
import {resolve} from '../src/reading/rules.js';
import {initPhysics,bookBox,penetration} from '../src/reading/physics.js';
import {placement,pushSurface} from '../src/reading/surfaces.js';

await initPhysics();
const scene=arrangement({...presets});
function desk(items,index,x,y){
  const result=placement(items,'book'+index,{zone:'desk',angle:90,x,y});
  assert.ok(result.valid,result.reason);
  return result.items;
}
function settled(items,offer,id){
  const result=resolve(items,offer,id,presets,offer.drive);
  assert.ok(result.valid,result.reason);
  return scene.validate(result.items);
}
function leaning(){
  const items=scene.make();
  const row=settled(items,{valid:true,items:desk(items,3,450,670)},'book3');
  assert.ok(row[2].angle>20);
  assert.ok(bookBox(row[2]).right>bookBox(row[4]).left+1);
  assert.ok(Math.abs(penetration(row[2],row[4]))<.1);
  return row;
}

test('S1.4.1 · 抽出蓝书后，斜书和支点都能独立抽出再推回',()=>{
  const items=leaning();
  for(const [held,other] of [[4,2],[2,4]]){
    const b=items[held],hand=scene.drag(items,b.id,{},{});
    const pulled=hand.move(b.x,280);
    assert.equal(pulled.items[held].y,280);
    assert.equal(pulled.items[other].y,218);
    const returned=hand.move(b.x,218);
    assert.deepEqual(returned.carried,[b.id]);
    assert.ok(!returned.contacts.some(c=>c.ny&&c.b===items[other].id));
    const final=settled(items,hand.release(returned),b.id);
    assert.deepEqual([final[held].y,final[other].y],[218,218]);
  }
});

test('S1.4.1 · 侧向相靠不属于同摞，前沿吸附只移动手中一册',()=>{
  const items=leaning();
  const b=items[4],hand=scene.drag(items,b.id,{},{});
  hand.move(b.x,280);
  const view=hand.move(b.x,226);
  assert.deepEqual([view.items[2].y,view.items[4].y],[218,226]);
  const aligned=hand.release(view);
  assert.deepEqual([aligned.items[2].y,aligned.items[4].y],[218,218]);
});

test('S1.4.1 · 斜靠时斜向推移保留横向连推，抵达架边后立刻可反向',()=>{
  const items=leaning();
  for(const side of [1,-1]){
    const row=items.map(b=>({...b,x:side===1?b.x:900-b.x,angle:b.angle*side}));
    const book=row[4],engine=pushSurface(row,book.id);
    const x=book.x-8*side;
    const edge=engine.move(x,500);
    assert.ok(edge.valid,edge.reason);
    assert.ok(Math.abs(edge.items[2].x-row[2].x+8*side)<1e-5);
    assert.equal(edge.items[2].y,218);
    assert.equal(edge.items[4].y,370);
    assert.ok(edge.contacts.some(c=>c.a===book.id&&c.b==='wall'&&c.ny===1));
    const back=engine.move(x,490);
    assert.deepEqual([back.items[2].y,back.items[4].y],[218,360]);
    assert.ok(!back.contacts.some(c=>c.b==='wall'&&c.ny===1));
  }
});

const layers=[5,1,3,2];
const levels=items=>layers.map(i=>items[i].y);
function staggered(bottom,anchor){
  let items=scene.make();
  for(const [k,i] of layers.entries())items=desk(items,i,240,bottom+65*k);
  return scene.validate(desk(items,6,660,anchor));
}
test('S1.4.1 · 推任意层并吸附，错开的四层支撑树保持原有间距',()=>{
  for(const [k,i] of layers.entries()){
    const items=staggered(625,642+65*k);
    const b=items[i],hand=scene.drag(items,b.id,{},{});
    const view=hand.move(b.x,b.y+7);
    assert.deepEqual(new Set(view.carried),new Set(layers.map(n=>'book'+n)));
    assert.deepEqual(levels(view.items),[632,697,762,827]);
    const final=settled(items,hand.release(view),b.id);
    assert.deepEqual(levels(final),[642,707,772,837]);
    assert.equal(final[6].y,items[6].y);
    assert.deepEqual(levels(items),[625,690,755,820]);
  }
});

test('S1.4.1 · 吸附将使最上层越界时，整摞保留松手位置',()=>{
  const items=staggered(690,707),b=items[5];
  const hand=scene.drag(items,b.id,{},{});
  const view=hand.move(b.x,b.y+7);
  const final=settled(items,hand.release(view),b.id);
  assert.deepEqual(levels(final),[697,762,827,892]);
});

test('S1.4.1 · 桌面有独立前后两排，接触后照常连推',()=>{
  const items=desk(desk(scene.make(),0,450,625),1,450,805);
  const view=pushSurface(items,'book0').move(450,655);
  assert.ok(view.valid,view.reason);
  assert.deepEqual([view.items[0].y,view.items[1].y],[655,835]);
  assert.ok(view.contacts.some(c=>c.b==='book1'&&c.ny===1));
});
