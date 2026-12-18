import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {createScene} from '../src/snow/scene.js';
import {radialSpan} from '../src/snow/physics.js';
import {TRACK,HALF,RADIUS,PARK,TOYS} from '../src/snow/spec.js';

const scene=await createScene();
const start=()=>new PlaySession(scene);
const find=(items,id)=>items.find(p=>p.id===id);
const close=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b);
function change(items,id,patch){
  return items.map(p=>p.id===id?{...p,...patch}:p);
}
function grab(s,id){
  const p=find(s.items,id);
  assert.ok(s.begin(id,p.x,p.y));
  return p;
}
function push(s,id,x,y){
  const p=grab(s,id);
  for(let i=1;i<=24;i++){
    const v=s.move(p.x+(x-p.x)*i/24,p.y+(y-p.y)*i/24);
    assert.ok(v.valid);
  }
  assert.ok(s.end());
}
function clear(exterior=false){
  const s=start();
  if(exterior){
    push(s,'cottage',1.50,-1.55);
    push(s,'pine',-2.5,1.20);
    push(s,'gift',5.35,2.25);
  }else{
    push(s,'pine',-2.60,.50);
    push(s,'cottage',1.70,-1.65);
    push(s,'gift',2.58,.55);
  }
  return s;
}

test('雪夜小站 · 六件摆设可以压轨暂放，清轨后内外两种摆法都可发车，欣赏不自动确认',()=>{
  const s=start();
  assert.equal(s.items.length,6);
  assert.deepEqual(s.goal.blocked.map(q=>q.id),['cottage','pine','gift']);
  assert.equal(s.watch(),false);
  assert.equal(s.save(),false);
  push(s,'gift',3.6,1.85);
  assert.ok(s.goal.valid&&!s.goal.ready);
  for(const game of [clear(),clear(true)]){
    const layout=game.committed;
    assert.equal(game.steps,3);
    assert.ok(game.goal.ready&&game.watch()&&game.review());
    assert.equal(game.saved,null);
    assert.ok(game.edit()&&game.undo());
    assert.ok(!game.goal.ready);
    assert.equal(game.goal.focus,'gift');
    assert.ok(game.apply(layout)&&game.save());
    assert.deepEqual(game.saved,layout);
  }
});

test('雪夜小站 · 只转礼盒也会改变轨道占用，刚好相切可通车，扫过围边不能穿到另一侧',()=>{
  const s=clear();
  const gift=find(s.items,'gift');
  const x=TRACK+HALF+gift.w/2;
  const tangent=change(s.items,'gift',{x,y:0,angle:0});
  assert.ok(scene.evaluate(tangent).ready);
  assert.equal(scene.evaluate(scene.rotate(tangent,'gift',45)).focus,'gift');
  const edge=change(tangent,'gift',{x:5.76});
  assert.ok(scene.evaluate(edge).ready);
  assert.ok(scene.evaluate(change(edge,'gift',{angle:90})).ready);
  const q=scene.rotate(edge,'gift',90),angle=find(q,'gift').angle;
  assert.ok(angle>0&&angle<45);
  scene.validate(q);
  assert.equal(scene.rotate(q,'unknown',1),null);
  assert.equal(scene.rotate(q,'gift',360),null);
});

test('雪夜小站 · 长按能越过邻物，松在列车、邻物或台外必须回退，取消与拒放都不计步',()=>{
  const s=start(),initial=s.committed;
  const train={x:TRACK*Math.cos(PARK),y:TRACK*Math.sin(PARK)};
  for(const [at,reason] of [[train,'train'],[find(initial,'station'),'station'],[{x:0,y:9},'rim']]){
    grab(s,'deer');
    assert.equal(s.lift().effect.kind,'carry');
    const v=s.move(at.x,at.y);
    assert.ok(v.effect.dropBlocked&&!v.valid);
    assert.equal(v.effect.obstacle,reason);
    assert.equal(s.end(),false);
    assert.equal(s.items,initial);
  }
  grab(s,'deer');
  s.lift();s.move(0,-3);s.cancel();
  assert.equal(s.steps,0);
  grab(s,'gift');
  s.lift();
  const tree=find(initial,'pine');
  assert.equal(s.move(tree.x,tree.y).valid,false);
  assert.ok(s.move(-2.4,1.5).valid&&s.end());
  assert.equal(s.steps,1);
  assert.ok(s.undo());
  assert.equal(s.items,initial);
});

test('雪夜小站 · 旋转保留抓点偏移与物件中心，角度跨 ±180° 走短弧',()=>{
  const s=start(),a=find(s.items,'snowman');
  const ray=t=>[a.x+.5*Math.cos(t*Math.PI/180),a.y+.5*Math.sin(t*Math.PI/180)];
  assert.ok(s.begin(a.id,...ray(179),{mode:'turn'}));
  const v=s.move(...ray(-179));
  assert.equal(v.effect.kind,'turn');
  close(v.effect.angle,a.angle+2);
  close(v.effect.x,a.x);close(v.effect.y,a.y);
  assert.ok(!s.lift()&&s.end()&&s.undo());
  assert.deepEqual(find(s.items,a.id),a);
});

test('雪夜小站 · 连推只撤销一次，推到围边和列车后反拖立即离开',()=>{
  const s=start(),initial=s.items;
  grab(s,'pine');
  const v=s.move(4,.1);
  assert.ok(v.effect.pushed.length>=2);
  assert.ok(s.end()&&s.steps===1&&s.undo());
  assert.deepEqual(s.items,initial);
  grab(s,'pine');
  const hit=s.move(-12,0);
  assert.equal(hit.effect.obstacle,'rim');
  close(radialSpan(find(hit.items,'pine')).max,RADIUS,.002);
  close(s.move(-11.95,0).effect.x-hit.effect.x,.05);
  s.cancel();
  grab(s,'snowman');
  const train=s.move(-.3,5);
  assert.equal(train.effect.obstacle,'train');
  assert.ok(train.effect.y<4);
  close(s.move(-.3,4.9).effect.y-train.effect.y,-.1);
});

test('雪夜小站 · 存档复验防止少件、篡改尺寸、缺失支撑或传入尚未清轨的作品',()=>{
  const saved=clear(true),a=scene.archive(saved.items);
  const next=start();
  assert.ok(next.loadSaved(JSON.parse(JSON.stringify(a))));
  assert.deepEqual(next.items,saved.items);
  assert.ok(!next.loadSaved(scene.archive(scene.make())));
  assert.deepEqual(scene.reopen(scene.archive(scene.make())),scene.make());
  assert.ok(next.loadDraft(scene.archive(clear().items)));
  const bad={scene:a.scene,version:a.version,items:a.items.slice(1)};
  assert.ok(!next.loadSaved(bad));
  for(const patch of [{x:NaN},{x:999},{w:0},{id:'gift'},{x:a.items[1].x,y:a.items[1].y}]){
    assert.ok(!next.loadSaved({...a,items:change(a.items,'station',patch)}));
    assert.deepEqual(next.saved,saved.items);
  }
});

test('雪夜小站 · 固定种子多方向高速冲边、连推、反转、拿起和撤销，预览与落位始终一致',()=>{
  let seed=1122;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const s=start();
  let chain=0,train=0,rim=0,rejected=0;
  for(let i=0;i<350;i++){
    if(!(i%35))s.reset();
    const before=s.items;
    const p=before[Math.floor(rand()*TOYS.length)];
    s.begin(p.id,p.x+p.w*.46,p.y,{mode:i%7===2?'turn':'push'});
    if(i%7===3)s.lift();
    const n=1+Math.floor(rand()*13);
    for(let j=0;j<n;j++){
      const v=s.move(24*rand()-12,24*rand()-12);
      if(v.effect.pushed.length>1)chain++;
      if(v.effect.obstacle==='train')train++;
      if(v.effect.obstacle==='rim')rim++;
      if(v.valid)scene.validate(v.items);
      else{rejected++;assert.equal(v.effect.kind,'carry')}
    }
    const preview=s.hand.view;
    const changed=s.end();
    if(changed){
      assert.deepEqual(s.items,preview.items);
      if(i%9===0){s.undo();assert.deepEqual(s.items,before)}
    }else assert.deepEqual(s.items,before);
  }
  assert.ok(chain>0&&train>0&&rim>0&&rejected>0);
});
