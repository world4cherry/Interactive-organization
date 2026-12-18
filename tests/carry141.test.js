import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arrangement} from '../src/arrange/scene.js';
import {presets} from '../src/arrange/tuning.js';
import {carryStrategy} from '../src/arrange/carry.js';
import {judgeOrder} from '../src/arrange/order.js';
import {initPhysics} from '../src/reading/physics.js';
import {placement} from '../src/reading/surfaces.js';
import {readingView} from '../src/reading/viewCamera.js';

await initPhysics();
const scene=arrangement({...presets});
const stackOrder=[3,2,4,1,5,0,6];
const pick=(items,i,x=450,y=670)=>{
 const v=placement(items,'book'+i,{zone:'desk',angle:90,x,y});
 assert.ok(v.valid,v.reason);
 return v.items;
};
const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} ≠ ${b}`);
function drag(items,b,stage,v,offset=0){
 const hand=scene.drag(items,b.id,{}, {hit:{v,u:0}});
 const start=stage.xy(b.x+(v-.5)*b.depth,b.y+offset,b.z+b.w);
 const at=z=>stage.point(...start,z);
 const initial=at(b.z+b.depth/2);
 hand.move(b.x,b.y);
 assert.ok(hand.lift());
 return {start,to(point){
  const end=stage.point(...point,b.z+b.depth/2);
  hand.pointer(...point,stage,16);
  return hand.release(hand.move(b.x+end.x-initial.x,b.y+end.y-initial.y));
 }};
}

for(const [width,height] of [[390,844],[1360,840]]){
 const stage=readingView({width,height},1);
 test('S1.4.1 · 桌面偏心拿取保持手书相对位置 '+width,()=>{
  const items=pick(scene.make(),3),b=items[3];
  for(const v of [.1,.5,.9])for(const offset of [-65,0,63]){
   const {start,to}=drag(items,b,stage,v,offset);
   for(const [dx,dy] of [[5,0],[-8,-3],[0,9]]){
    const r=to([start[0]+dx,start[1]+dy]);
    assert.ok(r.valid);const q=r.items[3];
    assert.equal(q.zone,'desk');
    close(q.x,b.x+dx/stage.scale);
    const projected=stage.xy(q.x+(v-.5)*q.depth,q.y+offset,q.z+q.w);
    close(projected[0],start[0]+dx);close(projected[1],start[1]+dy);
   }
  }
 });
 test('S1.4.1 · 五至七层轻移回原位，明确上移仍能回架 '+width,()=>{
  let a=scene.make();
  for(const [layer,i] of stackOrder.entries()){
   a=pick(a,i);
   if(layer<4)continue;
   for(const v of [.1,.5,.9]){
    const {start,to}=drag(a,a[i],stage,v);
    const r=to([start[0]+5,start[1]]);
    assert.ok(r.valid);
    assert.equal(r.effect.zone,'desk');
    assert.deepEqual(scene.validate(r.items),scene.validate(a));
   }
  }
  const back=drag(a,a[6],stage,.5).to(stage.xy(450,218,0));
  assert.ok(back.valid);
  assert.equal(back.items[6].zone,'shelf');
  assert.equal(back.items.filter(b=>b.zone==='desk').length,6);
  scene.validate(back.items);
 });
}
test('S1.4.1 · 长封面压短封面，整齐容差只决定是否达标',()=>{
 let a=scene.make();
 for(const i of [1,2,5,6,3])a=pick(a,i,240,650);
 a[0].x=260;
 Object.assign(a[4],{angle:90,x:450,y:218});
 scene.validate(a);
 let previous;
 for(const stack of [2,12,18,30]){
  const params={...presets,stack};
  const {offer}=carryStrategy(params,{v:.5,u:0}).shelf({
   base:a,src:a[3],fromDesk:true,x:450,y:218,world:{x:450,y:218}});
  assert.ok(offer.valid);close(offer.target.x,468);
  const seats=scene.validate(offer.items);
  if(previous)assert.deepEqual(previous,seats);
  previous=seats;
  assert.equal(judgeOrder(seats,params).tidy,stack>=18);
 }
});
