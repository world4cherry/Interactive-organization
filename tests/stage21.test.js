import test from 'node:test';
import assert from 'node:assert/strict';
import {deskHeight} from '../src/camera.js';
import {kit} from '../src/kit.js';
import {anchor} from '../src/manipulation/rod.js';
import {deskView,makePencilLayer} from '../src/drawing/stage.js';
import {palette,sets} from '../src/drawing/examples.js';
import {defaults} from '../src/drawing/settings.js';
import {drawingScene} from '../src/drawing/scene.js';

const pen=(index,x,y,angle=0)=>({id:'pencil'+index,index,model:palette[index],
 type:'pencil',x,y,angle,w:228,h:32,depth:32,z:0,support:null});
const z=17.25;
function rig(elevation=69,block=false,width=944,height=666){
 const K=kit(),{T}=K,scene=new T.Scene();
 // The shadow texture alone requires a canvas. Keep its shared material,
 // projection, real pencil geometry, scene graph and Three raycasting.
 const shadow=new T.MeshBasicMaterial({transparent:true,opacity:.34});
 K.shade=(root,x,y,z)=>K.mesh(root,new T.PlaneGeometry(240,40),shadow,x,y,z);
 const obstacle=block?K.box(scene,block.x??0,block.y??0,deskHeight+20,132,82,40,0,'#208870'):null;
 const p={padding:10,roll:.48},layer=makePencilLayer(K,scene,p,obstacle);
 const camera=new T.OrthographicCamera(-1,1,1,-1,10,5000);
 const view=deskView({left:22,top:78,width,height},elevation);
 view.apply(camera);
 const hit=(items,x,y,pad=10,at=z)=>layer.hit(items,...view.xy(x,y,at),pad,view,camera);
 return {scene,hit,params:p,update:layer.update};
}

test('S2.1 · 两支笔在三种视角与窄屏上使用实际模型，顺序不影响命中',()=>{
 for(const angle of [45,69,90])for(const size of [[944,666],[374,430]]){
  const {update,hit}=rig(angle,false,...size);
  const pair=[pen(0,217,252,-35),pen(1,647,272,61)];
  update(pair);
  for(const p of pair)for(const u of [.07,.5,.95]){
   const at=anchor(p,u);
   const q=hit([...pair].reverse(),at.x,at.y);
   assert.equal(q.id,p.id);
   assert.ok(Math.abs(q.gesture.hit.u-u)<.09);
  }
 }
});

test('S2.1 · 两实体投影重叠时选前方笔，不能穿过卷笔刀',()=>{
 const {update,hit}=rig(45);
 const pair=[pen(0,450,220),pen(1,450,252)];
 update(pair);
 for(const p of pair)assert.equal(hit([p],450,236).id,p.id);
 assert.equal(hit(pair,450,236).id,'pencil1');
 assert.equal(hit([...pair].reverse(),450,236).id,'pencil1');
 const shield=rig(45,true),behind=[pen(0,450,197)];
 shield.update(behind);
 assert.equal(shield.hit(behind,450,197),null);
 assert.equal(shield.hit(behind,362,197).id,'pencil0');
});

test('S2.1 · 触控扩区选择最近边，保留纸上尖端抓点，不按中心距离选',()=>{
 const {update,hit,params}=rig(90);
 const pair=[pen(0,450,210),pen(1,450,254)];
 update(pair);
 assert.equal(hit(pair,450,233.4).id,'pencil1');
 assert.equal(hit(pair,450,233.4,5),null);
 params.padding=24;
 const next=[pen(0,251,230),pen(1,363,201)];
 update(next);
 const pick=hit([...next].reverse(),364,236);
 assert.equal(pick.id,'pencil0');
 assert.ok(pick.gesture.hit.u>.96);
 params.padding=0;
 assert.equal(hit(next,364,236),null);
});

test('S2.1 · 两笔各自滚动，旋转、抬笔、落笔与影子只跟随对应编号',()=>{
 const {scene,update,hit}=rig(69);
 const pair=[pen(0,350,214),pen(1,350,280)];
 update(pair);
 const [r,g]=scene.children;
 const [red,rs]=r.children,[gold,gs]=g.children;
 assert.notEqual(rs.material,gs.material);
 update([pen(0,350,226),pen(1,350,284)],{id:'pencil0',kind:'push'});
 assert.equal(red.rotation.x,.48*12/16);
 assert.equal(gold.rotation.x,.48*4/16);
 update(pair);
 const turn=[pair[0],pen(1,561,311,78)];
 update(turn,{id:'pencil1',kind:'turn'});
 assert.equal(Math.abs(r.rotation.z),0);
 assert.ok(Math.abs(g.rotation.z+78*Math.PI/180)<1e-9);
 assert.equal(gold.rotation.x,0);
 const lifted=[pair[0],pen(1,350,214)];
 update(lifted,{id:'pencil1',kind:'carry',z:75});
 assert.equal(red.position.z,z);
 assert.equal(gold.position.z,z+75);
 assert.equal(rs.material.opacity,.34);
 assert.ok(gs.material.opacity<.2);
 assert.equal(hit(lifted,350,214,10,z+75).id,'pencil1');
 update(pair,null,false,{id:'pencil1',height:25,bounce:1,weight:.5});
 assert.equal(red.position.z,z);
 assert.equal(gold.position.z,z+26);
 update([pair[0]]);
 assert.equal(g.visible,false);
 assert.equal(hit([pair[0]],350,280),null);
 update([pair[0]],null,false,{height:6});
 assert.equal(red.position.z,z+6);
});

test('S2.1 · 五笔借用同套造型，漆色与笔芯独立。切换模式不积累模型',()=>{
 const {scene,update,hit}=rig();
 const items=palette.map((_,i)=>pen(i,450,122+58*i));
 const finishes=[['ff4846','c52036'],['ffc722','df8018'],['308bfa','2151bd'],['53b77c','237750'],['aa7add','734295']];
 update(items);
 const roots=scene.children.slice();
 for(const [i,root] of roots.entries()){
  const colors=new Set();
  root.traverse(o=>{if(o.isMesh&&!o.material.transparent)colors.add(o.material.color.getHexString())});
  for(const [j,pair] of finishes.entries())for(const color of pair)assert.equal(colors.has(color),i===j);
  assert.ok(colors.has('ffd395')&&colors.has('ffbf53'));
  assert.equal(hit(items,450,items[i].y).id,items[i].id);
 }
 update(items.slice(0,1));
 assert.equal(scene.children.filter(o=>o.visible).length,1);
 assert.equal(hit(items.slice(0,1),450,items[4].y),null);
 update([...items].reverse());
 assert.equal(scene.children.length,5);
 for(const [i,root] of roots.entries())assert.equal(scene.children[i],root);
});

test('S2.1 · 五笔紧靠时仍能分别拾取，移动与落笔各自独立',()=>{
 for(const angle of [45,69,90]){
  const {scene,update,hit}=rig(angle,false,374,430);
  const items=palette.map((_,i)=>pen(i,450,180+32*i));
  update(items);
  for(const p of items){
   for(const u of [.075,.5,.94]){
    const a=anchor(p,u);
    assert.equal(hit(items,a.x,a.y).id,p.id);
   }
  }
  const moved=items.map((p,i)=>({...p,y:p.y+11-i}));
  update(moved,{kind:'push',id:'pencil0'});
  for(const [i,root] of scene.children.entries()){
   assert.equal(root.children[0].rotation.x,.48*(11-i)/16);
  }
  update(items,{kind:'carry',id:'pencil4',z:80},false,{id:'pencil1',height:22});
  const heights=scene.children.map(root=>root.children[0].position.z-z);
  assert.deepEqual(heights,[0,22,0,0,80]);
  assert.equal(hit(items,450,items[4].y,10,z+80).id,'pencil4');
 }
});

test('S2.1 · 五笔各起点的笔尖、笔身、橡皮均可从三种视角单独拾取',()=>{
 for(const angle of [45,69,90])for(const size of [[944,666],[374,430]]){
  const {update,hit}=rig(angle,{x:269,y:33},...size);
  for(const name of Object.keys(sets.five)){
   const items=drawingScene(defaults,name).make();
   update(items);
   for(const p of items)for(const u of [.06,.5,.95]){
    const at=anchor(p,u),pick=hit(items,at.x,at.y,size[0]>600?5:10);
    assert.equal(pick?.id,p.id,name+' '+p.id+' '+u+' @ '+angle);
    assert.ok(Math.abs(pick.gesture.hit.u-u)<.09);
   }
  }
 }
});
