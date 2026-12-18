import test from 'node:test';
import assert from 'node:assert/strict';
import {kit} from '../src/kit.js';
import {deskHeight} from '../src/camera.js';
import {composition,createCinema,gameView} from '../src/drawing/cinema.js';
import {defaults} from '../src/drawing/settings.js';
import {drawingScene,layoutFor,tableGoal} from '../src/drawing/scene.js';
import {buildRoom} from '../src/drawing/room.js';
import {makePencilLayer} from '../src/drawing/stage.js';

const layout=layoutFor(defaults),rect={width:1360,height:840};
const studio=drawingScene(defaults,'studio').make();
const row=studio.map((p,i)=>({...p,x:155,y:135+48*i,angle:0}));
const split=row.map((p,i)=>i<2?p:{...p,x:744,y:302+48*(i-2)});
const tip={...row[0],x:188,y:166};
const shot=(items,progress=.5)=>createCinema()(rect,69,0,items,layout,{phase:'watch',ready:true,progress});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);

test('S2.2 · 取景和高光由摆法决定，欣赏不得改变彩铅姿态',()=>{
 const original=structuredClone([row,split]);
 for(const items of [row,split])assert.ok(tableGoal(items,defaults).ready);
 const a=shot(row),b=shot(split);
 assert.ok(a.zoom>b.zoom&&b.zoom>1);
 assert.ok(b.focus.x-a.focus.x>100);
 assert.equal(a.ferrules.length,5);
 assert.deepEqual(a.highlights,shot(row.toReversed()).highlights);
 assert.deepEqual(a.highlights.map(p=>p.id),['pencil2']);
 near(a.highlights[0].x,row[2].x-114+62*32/55.8);
 const reversed=shot(row.map(p=>({...p,angle:-180})));
 near(reversed.highlights[0].x,row[2].x+114-62*32/55.8);
 for(const items of [row,split]){
  const seen=new Set();
  for(let i=0;i<=100;i++)for(const p of shot(items,i/100).highlights)seen.add(p.id);
  assert.deepEqual([...seen],items.map(p=>p.id));
 }
 assert.deepEqual([row,split],original);
});

test('S2.2 · 尖端压角、擦角和暂存采用真实轮廓，未完成只展开空出的部分',()=>{
 const pressed=shot([tip],.35);
 assert.deepEqual(pressed.heldCells,['tl']);
 assert.equal(pressed.corners.tl,0);
 assert.ok(pressed.corners.br>0&&pressed.corners.br<1);
 assert.equal(pressed.ready,false);
 assert.equal(pressed.highlights.length,0);
 const tangent=shot([{...tip,x:186}]);
 assert.ok(tangent.ready);
 assert.deepEqual(tangent.heldCorners,[]);
 const grazing=drawingScene(defaults,'corner').make();
 assert.deepEqual(composition(grazing,layout.paper).coveredIds,[]);
 assert.deepEqual(composition(studio,layout.paper).coveredIds,tableGoal(studio,defaults).coveredIds);
 const stored=shot([{...tip,parked:true}]);
 assert.equal(stored.ready,false);
 assert.deepEqual(stored.ferrules,[]);
 assert.deepEqual(stored.heldCells,[]);
});

test('S2.2 · 只舒展刚腾出的纸角，跳过、减动画和收好清掉所有临时反馈',()=>{
 const camera=createCinema();
 const step=(t,items,story={},reduced=false)=>camera(rect,69,t,items,layout,{ready:true,...story},reduced);
 step(0,[tip]);
 step(100,row);
 const live=step(330,row);
 assert.ok(live.glow>0&&live.animating);
 assert.ok(live.corners.tl>0&&live.corners.tl<.1);
 assert.equal(live.corners.tr,1);
 function checkRest(s,sealed){
  assert.equal(s.animating,false);
  assert.equal(s.glow,0);
  assert.equal(s.zoom,1);
  assert.equal(s.sealed,sealed);
  assert.deepEqual(s.highlights,[]);
  assert.deepEqual(Object.values(s.corners),[1,1,1,1]);
 }
 checkRest(step(920,row),false);
 const watch={phase:'watch',progress:.5};
 assert.ok(step(980,row,watch).highlights.length);
 checkRest(step(990,row,{phase:'review'}),false);
 checkRest(step(1000,row,{...watch,progress:1}),false);
 checkRest(step(1010,row,watch,true),false);
 checkRest(step(1020,row,{entry:.3,hint:row[0].id},true),false);
 checkRest(step(1030,row,{phase:'saved'}),true);
 checkRest(step(1040,row,{phase:'home',saved:true}),true);
 checkRest(step(1050,row,{phase:'edit',saved:true}),false);
});

test('S2.2 · 三档镜头和三类屏幕均使用同一投影，编辑时桌沿与按钮留有间距',()=>{
 const {T}=kit(),camera=new T.OrthographicCamera(-1,1,1,-1,10,5000);
 for(const [width,height,top,bottom] of [[1360,840,70,80],[390,844,70,120],[844,390,48,48]]){
  const area={left:21,top:36,width,height};
  for(const angle of [45,69,90])for(const phase of ['edit','watch','review']){
   const frame=createCinema()(area,angle,0,row,layout,{phase,progress:.5,ready:true});
   const v=gameView(area,angle,frame);
   v.apply(camera);
   if(phase==='edit'){
    assert.ok(v.xy(0,0)[1]>=area.top+top-1e-6);
    assert.ok(v.xy(900,510,-42)[1]<=area.top+height-bottom+1e-6);
    assert.ok(v.xy(0,0)[0]>=area.left);
    if(width===390)assert.ok(v.scale*900>375);
   }
   for(const [x,y,z] of [[0,510,0],[450,255,0],[488,301,17.25],[887,493,88]]){
    const screen=v.xy(x,y,z),p=v.point(...screen,z),[u,w]=v.ndc(...screen);
    near(p.x,x);near(p.y,y);
    const pt=new T.Vector3(x-450,255-y,deskHeight+z).project(camera);
    near(pt.x,u);near(pt.y,w);
   }
  }
 }
});

test('S2.2 · 真实场景纸张只变高度，收好后印记保留，静音提示不改变拾取点',t=>{
 // The Node test uses real geometry, transforms and raycasting. Only the
 // texture painting context is replaced, since there is no DOM.
 const doc=globalThis.document,path=globalThis.Path2D;
 t.after(()=>{
  if(doc)globalThis.document=doc;else delete globalThis.document;
  if(path)globalThis.Path2D=path;else delete globalThis.Path2D;
 });
 globalThis.Path2D=class{};
 const g=new Proxy({getImageData:()=>({data:new Uint8ClampedArray(4)}),
  createLinearGradient:()=>g,createRadialGradient:()=>g},{get:(o,k)=>o[k]??(()=>{})});
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>g})};
 const K=kit(),{T}=K,scene=new T.Scene();
 const room=buildRoom(K,scene,layout,{game:true});
 const page=room.paper.getObjectByName('watercolour'),pos=page.geometry.attributes.position;
 const original=pos.array.slice();
 const stamp=room.paper.children.find(o=>o.isGroup);
 room.perform(shot([tip],.35));
 near(pos.getZ(0),.22);
 assert.ok(pos.getZ(60)>3);
 assert.equal(stamp.visible,false);
 for(let i=0;i<pos.count;i++){
  near(pos.getX(i),original[3*i]);near(pos.getY(i),original[3*i+1]);
 }
 room.perform(shot(row));
 const visibleStars=()=>scene.children.filter(o=>o.isSprite&&o.visible);
 assert.equal(visibleStars().length,1);
 const saved=createCinema()(rect,69,0,row,layout,{phase:'saved',ready:true});
 room.perform(saved);
 assert.equal(visibleStars().length,0);
 assert.equal(stamp.visible,true);
 for(let i=0;i<pos.count;i++)assert.ok(pos.getZ(i)<=.701);
 const pens=new T.Scene(),layer=makePencilLayer(K,pens,defaults,room.block);
 const camera=new T.OrthographicCamera(-1,1,1,-1,10,5000);
 const v=gameView(rect,69,saved);v.apply(camera);
 for(const reduced of [false,true]){
  layer.update(row,null,reduced,null,80,layout.surface,row[1].id);
  for(const [i,root] of pens.children.entries()){
   const p=row[i];
   near(root.position.x,p.x-450);near(root.position.y,255-p.y);
   assert.equal(Math.abs(root.children[0].rotation.x)>.05,i===1&&!reduced);
   assert.equal(layer.hit(row,...v.xy(p.x,p.y,17.25),8,v,camera).id,p.id);
  }
 }
});
