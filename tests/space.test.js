import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bounds,scenes,Desk,presets,validateLayout} from '../src/model.js';
import {createDrag} from '../src/motion.js';

const still={...presets.A,align:false,even:false};
const fresh=k=>new Desk(scenes[k].make());
const get=(d,id)=>d.items.find(o=>o.id===id);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y);
test('跨行拿杯按当前行选取对齐目标，保留原行和起始快照',()=>{
 const d=fresh('glass'),before=structuredClone(d.committed);
 const v=preview(d,'cup0',431,111,'lift',presets.A);
 assert.ok(v.valid);
 near(get(d,'cup0').x,430);near(get(d,'cup0').y,111); // rim touches neighbour exactly
 d.end(false);
 preview(d,'cup0',431,107,'lift',presets.A);
 near(get(d,'cup0').x,430);near(get(d,'cup0').y,106.5); // closer to mat edge instead
 assert.deepEqual(d.committed,before);
 d.end(false);assert.deepEqual(d.items,before);
});
function preview(d,id,x,y,mode='lift',p=still){
  const obj=get(d,id);
  assert.ok(d.begin(id,obj.x,obj.y,p,mode));
  return d.move(x,y);
}
function move(d,id,x,y,mode='lift',p=still){
  const trial=preview(d,id,x,y,mode,p);
  assert.ok(trial.valid,trial.reason);
  assert.ok(d.end(true));
  assert.deepEqual(trial.items,d.committed);
  validateLayout(d.committed);
  return trial;
}

test('八处场景与存档结构一致，禁止悬空、缺失父件、叠穿、支撑环、伪造物件和越界',()=>{
  for(const sc of Object.values(scenes)){
    const a=sc.make(),copy=JSON.parse(JSON.stringify(a));
    assert.equal(validateLayout(copy,bounds,a),copy);
    assert.deepEqual(copy,a);
  }
  const t=scenes.tray.make();
  for(const corrupt of [
    a=>a[1].support=null,a=>a[1].support='missing',a=>a[1].z=15,
    a=>a[0].support='cup0',a=>a[2].x=Infinity,a=>a[0].angle=10,
    a=>a[3].id=a[1].id,a=>a[2].x=60,a=>a[0].depth=4,a=>a[2].type='book',
    a=>a[2].w*=.9,a=>a[1].model='unknown',a=>a[1].x=120,
    a=>Object.assign(a[2],{x:151,y:222,support:'tray0',z:14}),a=>a.pop()
  ]){
    const a=structuredClone(t);corrupt(a);
    assert.throws(()=>validateLayout(a,bounds,t));
  }
});

test('拿取跨越不推开下层，无效候选包含手上物件。取消和非法松手都不留记录',()=>{
  const d=fresh('glass'), original=structuredClone(d.items);
  assert.ok(d.begin('cup0',165+21,272-15,presets.A,'lift'));
  const over=d.move(430+21,272-15);
  assert.equal(over.valid,false);assert.ok(over.reason);
  assert.deepEqual(over.carried,['cup0']);assert.deepEqual(over.contacts,[]);
  assert.equal(over.hover,original[1].depth+presets.A.lift);
  assert.equal(get(d,'cup0').x,430);assert.equal(get(d,'cup0').y,272);
  assert.deepEqual(d.items.slice(1),original.slice(1));
  assert.equal(d.end(true),false);assert.deepEqual(d.items,original);
  const invalid=preview(d,'cup0',20,90);
  assert.equal(invalid.valid,false);assert.match(invalid.reason,/桌面/);
  assert.equal(d.end(true),false);assert.deepEqual(d.items,original);
  const valid=preview(d,'cup0',430,115);
  assert.equal(valid.valid,false); // two cups still overlap by 4 units
  assert.ok(d.move(430,108).valid);
  assert.equal(d.end(false),false);assert.deepEqual(d.items,original);assert.equal(d.history.length,0);
});

test('叠书允许不同尺寸，放笔后整体移动，单取顶部不改变底层，一步撤销整组',()=>{
  const d=fresh('stack'),start=structuredClone(d.items);
  const bad=preview(d,'book0',627,187);
  assert.equal(bad.valid,false);assert.ok(!d.end(true));
  move(d,'book1',193,237,'lift',presets.A);
  move(d,'book2',193,237,'lift',presets.A);
  move(d,'pencil0',193,237,'lift',presets.A);
  assert.deepEqual(d.items.map(a=>a.z),[0,50,100,150]);
  assert.deepEqual(d.items.map(a=>a.support),[null,'book0','book1','book2']);
  const stack=structuredClone(d.items);
  const pushed=move(d,'book0',900,230,'push');
  assert.ok(pushed.contacts.some(q=>q.a==='pencil0'&&q.b==='wall'&&q.nx===1));
  for(const o of d.items)near(o.x,736);
  assert.ok(d.undo());assert.deepEqual(d.items,stack);
  const lifted=move(d,'book1',528,189);
  assert.deepEqual(lifted.carried,['book1','book2','pencil0']);
  assert.deepEqual(d.items.map(q=>q.z),[0,0,50,100]);
  assert.equal(lifted.raise,lifted.hover);
  assert.ok(d.undo());assert.deepEqual(d.items,stack);
  move(d,'pencil0',696,271);
  assert.equal(get(d,'pencil0').support,null);
  assert.deepEqual(d.items.slice(0,3),stack.slice(0,3));
  while(d.undo())validateLayout(d.items);
  assert.deepEqual(d.items,start);
});

test('托盘可承两只杯子。已装杯与后放杯跟随托盘，取出或放弃改摆不改变另一只',()=>{
  const d=fresh('tray');
  const rim=preview(d,'cup1',355,222);assert.ok(!rim.valid);assert.ok(!d.end(true));
  move(d,'cup1',326,222);
  const loaded=structuredClone(d.items);
  const pushed=move(d,'tray0',340,260,'push');
  assert.deepEqual(pushed.carried,['tray0','cup0','cup1']);
  for(let i=0;i<3;i++){
    near(d.items[i].x-loaded[i].x,99);near(d.items[i].y-loaded[i].y,6);
  }
  const shifted=structuredClone(d.items);
  const placed=preview(d,'tray0',20,345);
  assert.equal(placed.valid,false);assert.equal(d.end(true),false);
  assert.deepEqual(d.items,shifted);
  move(d,'cup1',738,153);
  assert.deepEqual(get(d,'cup0'),shifted[1]);assert.equal(get(d,'cup1').z,0);
  assert.ok(d.undo());assert.ok(d.undo());assert.deepEqual(d.items,loaded);
});

test('上下分层碰撞。悬出部分推动同高物件，可从矮件上方经过，拿整组不能压穿高件',()=>{
  const [base,wide,tall,low]=scenes.stack.make();
  Object.assign(base,{x:188,y:196,w:105,h:215,depth:50});
  Object.assign(wide,{x:188,y:196,w:155,h:148,z:50,support:base.id});
  Object.assign(tall,{x:452,y:196,w:100,h:184,depth:79});
  Object.assign(low,{x:610,y:196,w:95,h:39,depth:28});
  const d=new Desk([base,wide,tall,low]);
  validateLayout(d.committed);
  const invalid=preview(d,base.id,340,196);
  assert.ok(!invalid.valid);assert.equal(d.end(true),false);
  const pushed=move(d,base.id,341,196,'push');
  assert.ok(pushed.contacts.some(c=>c.a===wide.id&&c.b===tall.id&&c.nx===1));
  assert.equal(get(d,tall.id).x,468.5);
  assert.equal(get(d,low.id).x,610);
  const lowScene=new Desk([base,wide,{...tall,depth:42}]);
  move(lowScene,base.id,341,196,'push');
  assert.equal(get(lowScene,tall.id).x,452);
});

test('软垫叠软垫，拒绝悬在边缘。可在全桌和书册上下移动与真正叠三层',()=>{
  const cloth=fresh('cloth');
  const unstable=preview(cloth,'cloth0',480,266);assert.equal(unstable.valid,false);cloth.end(false);
  move(cloth,'cloth0',607,266);
  assert.equal(get(cloth,'cloth0').z,get(cloth,'cloth1').depth);
  for(const k of ['books','mix']){
    const d=fresh(k), a=get(d,'book1'),desired=a.y+25;
    move(d,'book1',a.x,desired,'push');
    assert.equal(get(d,'book1').y,desired);
    move(d,'book0',a.x,desired);
    move(d,'book2',a.x,desired);
    assert.equal(get(d,'book2').z,100);
  }
});

test('自定义线的边、中心和锚点准确。可禁用普通吸附，锁定仍可吸，隐藏后可自由移动',()=>{
  for(const axis of ['x','y'])for(const anchor of [-1,0,1])for(const mode of ['push','lift']){
    const a={...scenes.stack.make()[0],x:161,y:135,w:93,h:73};
    const line={id:'L1',value:310,anchor,axis,locked:true,hidden:false};
    const p={...still,lines:[line]};
    const drag=createDrag([a],a.id,bounds,p,mode);
    const dest=310-anchor*a[axis==='x'?'w':'h']/2;
    const step=t=>axis==='x'?drag.move(dest+t,a.y):drag.move(a.x,dest+t);
    let f=step(-5);near(f.items[0][axis],dest);
    assert.deepEqual(f.guides,[{axis,value:310,kind:'line',lineId:'L1'}]);
    near(step(10).items[0][axis],dest);
    near(step(15).items[0][axis],dest+15);
    line.hidden=true;near(step(5).items[0][axis],dest+5);
    p.snap=0;line.hidden=false;near(step(4).items[0][axis],dest+4);
  }
});

test('自定义线优先于距离更近的普通中心对齐。相邻端面对齐线位于真实共边',()=>{
  const [a,b]=scenes.glass.make();
  const lines=[{id:'x6',value:436,axis:'x',anchor:0}];
  const snap=createDrag([a,b],a.id,bounds,{...presets.A,lines},'lift').move(431,108);
  assert.equal(snap.items[0].x,436);
  const row=scenes.books.make();
  const f=createDrag(row,'book0',bounds,presets.A).move(186,270);
  assert.deepEqual(f.guides,[{axis:'x',kind:'align',value:235}]);
});

test('二维与高度随机混合拖动，持续检查悬空、穿透、壁障、重载与撤销',()=>{
  let seed=95;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(const k of ['stack','tray','books','cloth','mix']){
    const scene=scenes[k],start=scene.make(),d=new Desk(start);
    for(let i=0;i<240;i++){
      const pre=structuredClone(d.items),pick=()=>pre[Math.floor(rand()*pre.length)];
      const a=pick(),b=pick(),mode=i%3===0?'push':'lift',params=i%2?presets.A:presets.B;
      d.begin(a.id,a.x,a.y,params,mode);
      for(let j=0;j<5;j++){
        const v=j===4&&i%2?d.move(b.x,b.y):d.move(rand()*905,rand()*510);
        if(v.valid)validateLayout(v.items,bounds,start);
        if(mode==='lift')assert.equal(v.contacts.length,0);
      }
      if(!d.end(i%7!==0)){assert.deepEqual(d.items,pre);continue}
      validateLayout(JSON.parse(JSON.stringify(d.items)),bounds,start);
      if(i%6===0){assert.ok(d.undo());assert.deepEqual(d.items,pre)}
    }
  }
});
