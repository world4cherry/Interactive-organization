import test from 'node:test';
import assert from 'node:assert/strict';
import {shelf,createShelf} from '../src/shelf/definition.js';
import {PlaySession} from '../src/session.js';

const fresh=()=>new PlaySession(shelf);
const poses=a=>a.map(v=>[v.x,v.y,v.z,v.angle]);
const begin=(s,i)=>{
  const a=s.items[i];
  // Exercise the original continuous-push solver explicitly. Direct book
  // manipulation and the bookend path are covered by shelf-order.test.js.
  assert.ok(s.begin(a.id,a.x,a.y,{kind:'push'}));
};
function push(s,i,x,y=s.items[i].y){
  begin(s,i);
  const preview=s.move(x,y);
  assert.ok(preview.valid);
  assert.ok(s.end(true));
  assert.deepEqual(poses(s.items),poses(preview.items));
}
const tidy=s=>push(s,3,450,218);

test('S1 TEC-05　开局只提示凸出的一本，接受不同间隔、不同顺序及参考带两端',()=>{
  const books=shelf.make();
  assert.equal(shelf.id,'S1');
  assert.deepEqual(shelf.evaluate(books),{valid:true,ready:false,focus:'book3',left:99,right:801});
  books[3].y=228;
  books[6].y=208;
  assert.ok(shelf.evaluate(books).ready);
  [books[0].x,books[6].x]=[books[6].x,books[0].x];
  assert.ok(shelf.evaluate(books).ready);
  books[0].x+=38;
  assert.equal(shelf.evaluate(books).right,839);
  books[1].y=228.001;
  assert.equal(shelf.evaluate(books).focus,'book1');
  books[5].y=290;
  assert.equal(shelf.evaluate(books).focus,'book5');
  assert.equal(createShelf({tolerance:71}).evaluate(books).ready,false);
  assert.equal(createShelf({tolerance:72}).evaluate(books).ready,true);
  books[5].y=228;
  assert.ok(createShelf({tolerance:11}).evaluate(books).ready);
  assert.throws(()=>createShelf({snap:12,release:11}));
  assert.throws(()=>createShelf({tolerance:-1}));
  assert.equal(shelf.make()[3].y,342);
});

test('S1 LV-01　偏心快推与缓推都能齐平，后挡板受力、反向拉出和再次归位',()=>{
  for(const route of [[100],[300,260,241,226,212,190,100]]){
    const s=fresh();
    const baseline=s.committed;
    assert.ok(s.begin('book3',463,374));
    assert.deepEqual(s.items,baseline);
    for(const y of route)s.move(463,y+32);
    assert.deepEqual(poses(s.items),baseline.map(a=>[a.x,218,0,0]));
    assert.ok(s.hand.view.contacts.some(c=>c.a==='book3'&&c.b==='wall'&&c.ny===-1));
    assert.ok(s.goal.ready);
    assert.equal(s.steps,0);
    assert.equal(s.committed,baseline);
    s.move(463,133);
    assert.equal(s.items[3].y,219);
    s.move(463,163);
    assert.equal(s.goal.ready,false);
    assert.ok(s.end());
    assert.equal(s.items[3].y,249);
    assert.equal(s.steps,1);
    tidy(s);
    assert.ok(s.goal.ready);
    assert.equal(s.steps,2);
  }
});

test('S1 TEC-02　辅助可脱离、过线可继续摆、关吸附仍可用参考带',()=>{
  const s=fresh();
  begin(s,3);
  const trace=[227,225,232,235];
  const ys=trace.map(y=>s.move(450,y).items[3].y);
  assert.deepEqual(ys,[227,218,218,235]);
  assert.equal(s.goal.ready,false);
  s.cancel();
  const loose=new PlaySession(createShelf({snap:0}));
  push(loose,3,450,225);
  assert.equal(loose.items[3].y,225);
  assert.ok(loose.goal.ready);
});

test('S1 UX-03　可以先推邻书再收齐。左右连推到两端，单步撤销恢复整组',()=>{
  const s=fresh();
  const initial=s.items;
  push(s,0,815);
  assert.equal(s.goal.ready,false);
  assert.deepEqual(s.items.map(a=>a.y),initial.map(a=>a.y));
  assert.equal(s.goal.right,872);
  assert.ok(s.items.every((a,i)=>!i||a.x-a.w/2===s.items[i-1].x+s.items[i-1].w/2));
  push(s,3,s.items[3].x,180);
  assert.ok(s.goal.ready);
  const right=s.committed;
  push(s,6,40);
  assert.ok(s.goal.ready);
  assert.equal(s.goal.left,28);
  assert.notDeepEqual(right,s.items);
  assert.equal(s.steps,3);
  assert.ok(s.undo());
  assert.deepEqual(s.items,right);
  assert.ok(s.undo());
  assert.equal(s.items[3].y,342);
  assert.ok(s.undo());
  assert.deepEqual(s.items,initial);
  assert.equal(s.dirty,false);
  assert.equal(s.undo(),false);
});

test('S1 UX-02　越界松手、取消、异常坐标与无位移不计步，副指不覆盖已有手势',()=>{
  const s=fresh();
  assert.equal(s.begin('missing',0,0),false);
  assert.equal(s.begin('book0',NaN,1),false);
  assert.equal(s.move(0,0),null);
  tidy(s);
  const baseline=s.committed;
  begin(s,0);
  assert.equal(s.begin('book2',346,218),false);
  assert.equal(s.end(true),false);
  for(const action of ['outside','cancel','badInput','badPreview']){
    begin(s,0);
    const view=s.move(1400,390);
    assert.notDeepEqual(view.items,baseline);
    assert.equal(s.undo(),false);
    if(action==='cancel')assert.ok(s.cancel());
    if(action==='outside')assert.equal(s.end(false),false);
    if(action==='badInput')assert.equal(s.move(Infinity,9),null);
    if(action==='badPreview'){
      view.items[3].x=view.items[2].x;
      assert.equal(s.end(true),false);
    }
    assert.equal(s.hand,null);
    assert.equal(s.committed,baseline);
    assert.deepEqual(s.items,baseline);
    assert.equal(s.steps,1);
  }
});

test('S1 UX-05　未达标不能收尾，欣赏、跳过、重播、再摆均不代替确认',()=>{
  const s=fresh();
  assert.equal(s.phase,'edit');
  assert.equal(s.watch(),false);
  assert.equal(s.save(),false);
  assert.equal(s.review(),false);
  assert.equal(s.restoreSaved(),false);
  begin(s,3);
  s.move(450,218);
  assert.ok(s.goal.ready);
  assert.equal(s.watch(),false);
  assert.equal(s.save(),false);
  assert.ok(s.end());
  const arrangement=s.items;
  for(let n=0;n<3;n++){
    assert.ok(s.watch());
    assert.equal(s.phase,'watch');
    assert.equal(s.watch(),false);
    assert.equal(s.begin('book2',346,218),false);
    assert.equal(s.undo(),false);
    assert.equal(s.reset(),false);
    assert.equal(s.save(),false);
    assert.ok(s.review());
    assert.equal(s.phase,'review');
    assert.equal(s.items,arrangement);
    assert.equal(s.steps,1);
    assert.equal(s.saved,null);
  }
  assert.ok(s.edit());
  assert.ok(s.undo());
  assert.equal(s.goal.ready,false);
  assert.equal(s.save(),false);
  tidy(s);
  assert.ok(s.watch());
  assert.ok(s.review());
  assert.ok(s.save());
  assert.equal(s.steps,0);
  assert.equal(s.phase,'saved');
  assert.equal(s.save(),false);
  assert.equal(s.dirty,false);
  assert.deepEqual(s.saved,arrangement);
});

test('S1 UX-03　直接确认、改摆放弃、试摆重置、再次确认保持作品隔离',()=>{
  const s=fresh();
  tidy(s);
  assert.ok(s.dirty);
  assert.ok(s.save());
  const A=s.saved;
  assert.throws(()=>{A[0].x=55},TypeError);
  assert.ok(s.edit());
  push(s,0,815);
  assert.ok(s.dirty);
  assert.equal(s.saved,A);
  assert.ok(s.reset());
  assert.equal(s.goal.ready,false);
  assert.equal(s.saved,A);
  assert.ok(s.dirty);
  assert.ok(s.restoreSaved());
  assert.equal(s.items,A);
  assert.equal(s.dirty,false);
  assert.ok(s.edit());
  push(s,6,35);
  const B=s.items;
  assert.notDeepEqual(A,B);
  assert.ok(s.save());
  assert.equal(s.saved,B);
  assert.ok(s.watch());
  assert.ok(s.review());
  assert.ok(s.edit());
  begin(s,1);
  s.move(311,357);
  assert.ok(s.restoreSaved());
  assert.equal(s.hand,null);
  assert.equal(s.items,B);
});

test('S1 TEC-05　只恢复完整可收尾作品，损坏、穿插、无支撑、叠放与越界保留当前状态',()=>{
  const src=fresh();
  tidy(src);
  src.save();
  const s=fresh();
  const data=JSON.parse(JSON.stringify(src.saved)).reverse();
  data[1].decoration='unused';
  assert.ok(s.loadSaved(data));
  data[1].x=7;
  assert.deepEqual(s.saved,src.saved);
  const saved=s.saved;
  s.edit();
  push(s,4,552,365);
  const trial=s.items;
  const corrupt=[
    a=>a.pop(),a=>a[0].x=0,a=>a[0].x=244,a=>a[0].y=371,a=>a[0].angle=.1,
    a=>a[0].id=a[1].id,a=>a[0].model='wrong',a=>a[0].w=7,a=>a[0].z=5,
    a=>a[0].x=NaN,a=>a[0].depth=0,a=>a[1].support=a[1].id,
    a=>Object.assign(a[0],{x:a[1].x,z:a[1].depth,support:a[1].id})
  ];
  for(const mutate of corrupt){
    const bad=structuredClone(saved);
    mutate(bad);
    assert.throws(()=>shelf.validate(bad));
    assert.equal(shelf.evaluate(bad).valid,false);
    assert.equal(s.loadSaved(bad),false);
  }
  for(const bad of [null,{},[],shelf.make()])assert.equal(s.loadSaved(bad),false);
  assert.equal(s.saved,saved);
  assert.equal(s.items,trial);
  assert.equal(s.phase,'edit');
  assert.equal(s.steps,1);
});

test('S1 TEC-01　连续斜推和反向快推，任一高度差都无法绕过邻书、穿过边界',()=>{
  let seed=43;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const s=fresh();
  for(let turn=0;turn<80;turn++){
    begin(s,Math.floor(random()*7));
    for(let i=0;i<8;i++){
      const view=s.move(random()*1020-60,random()*560);
      assert.ok(shelf.evaluate(view.items).valid);
      for(let k=1;k<view.items.length;k++){
        const a=view.items[k-1],b=view.items[k];
        assert.ok(a.x+a.w/2<=b.x-b.w/2+1e-7);
        assert.ok(Math.abs(a.y-b.y)<a.h);
      }
    }
    s.end();
  }
});

test('TEC-05　会话不依赖书架模型，纯旋转手势同样可计步、撤销、确认',()=>{
  const scene={
    make:()=>[{id:'pen',x:50,y:0,angle:0}],
    validate:items=>items,
    drag:([item],id,point)=>({move:x=>({valid:true,items:[{...item,id,angle:(x-item.x)/point.x}]})}),
    evaluate:([item])=>({ready:item.angle!==0})
  };
  const s=new PlaySession(scene);
  begin(s,0);
  s.move(75,0);
  assert.ok(s.end());
  assert.equal(s.steps,1);
  assert.equal(s.items[0].angle,.5);
  assert.ok(s.undo());
  assert.equal(s.items[0].angle,0);
  push(s,0,100);
  assert.ok(s.save());
  assert.equal(s.saved[0].angle,1);
});
