import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEditor} from '../src/snow-editor/model.js';
import {ORIGINAL,AURORA,parseLevel} from '../src/snow/levels.js';

const base = ()=>({
  version:1, title:'雪夜试摆', theme:'night',
  items:[
    {id:'a',kind:'gift',x:0,y:4.5,angle:-13.1275},
    {id:'b',kind:'pine',x:-2,y:1,angle:0},
    {id:'c',kind:'gift',x:2,y:-1,angle:15}
  ]
});

test('editor opens a clean snapshot and keeps selection and drafts isolated',()=>{
  const source=base(), a=createEditor(source), b=createEditor(source);
  assert.deepEqual(a.level,source);
  assert.equal(a.canUndo,false);
  assert.equal(a.canRedo,false);
  a.select('c');
  assert.equal(a.selected,'c');
  assert.equal(b.selected,null);
  a.level.items[2].angle=90;
  source.items.reverse();
  assert.deepEqual(a.level,base());
  a.remove('c');
  assert.deepEqual(b.level,base());
  b.select('a');
  b.select(null);
  assert.equal(b.selected,null);
  assert.equal(b.canUndo,false);
});

test('two quick drags on the same object are separate, move and rotation are atomic',()=>{
  const e=createEditor(base());
  e.select('a');
  e.update('a',{x:1.75});
  e.update('a',{x:3.25});
  e.undo();
  assert.equal(e.level.items[0].x,1.75);
  e.undo();
  assert.deepEqual(e.level,base());
  assert.equal(e.canUndo,false);
  e.redo();
  e.redo();
  assert.equal(e.level.items[0].x,3.25);
  const before=e.level;
  e.update('a',{x:1,y:-3.0555,angle:149.1255});
  assert.deepEqual(e.level.items[0],{id:'a',kind:'gift',x:1,y:-3.0555,angle:149.1255});
  e.undo();
  assert.deepEqual(e.level,before);
  e.update('a',{x:3.25,angle:-13.1275});
  assert.ok(e.canRedo);
  e.redo();
  assert.equal(e.level.items[0].angle,149.1255);
  assert.deepEqual(e.level.items[2],base().items[2]);
});

test('remove/undo restores exact order and reference for earlier transforms',()=>{
  const e=createEditor(base());
  e.update('b',{angle:89.05});
  const before=e.level;
  e.remove('b');
  assert.deepEqual(e.level.items.map(p=>p.id),['a','c']);
  assert.equal(e.selected,null);
  e.undo();
  assert.deepEqual(e.level,before);
  assert.equal(e.selected,'b');
  e.undo();
  assert.deepEqual(e.level,base());
  e.redo();
  e.redo();
  assert.equal(e.selected,null);
  assert.deepEqual(e.level.items.map(p=>p.id),['a','c']);
});

test('new instances of the same prefab remain independent and invalid edits are atomic',()=>{
  const e=createEditor(base());
  const repeated={...base().items[0],id:'gift_new'};
  e.add(repeated);
  assert.equal(e.selected,'gift_new');
  repeated.y=-4;
  e.update('gift_new',{x:-3.35});
  e.undo();
  const before=e.level;
  assert.equal(before.items.at(-1).y,4.5);
  assert.throws(()=>e.add(repeated));
  assert.throws(()=>e.update('a',{x:NaN}));
  assert.throws(()=>e.meta({title:''}));
  assert.deepEqual(e.level,before);
  assert.ok(e.canRedo);
  e.redo();
  assert.equal(e.level.items.at(-1).x,-3.35);
  assert.equal(e.level.items[0].x,0);
  e.undo();
  e.undo();
  assert.equal(e.selected,null);
  assert.deepEqual(e.level,base());
  e.redo();
  assert.equal(e.selected,'gift_new');
});

test('metadata edits have independent undo entries and branching drops redo',()=>{
  const e=createEditor(base());
  e.meta({title:'我的小站'});
  e.meta({theme:'aurora'});
  assert.equal(e.level.theme,'aurora');
  e.undo();
  assert.deepEqual(e.level,{...base(),title:'我的小站'});
  e.meta({title:'我的小站'});
  assert.equal(e.canRedo,true);
  e.undo();
  assert.deepEqual(e.level,base());
  e.update('b',{y:2});
  assert.equal(e.canRedo,false);
  e.undo();
  assert.deepEqual(e.level,base());
});

for (const level of [ORIGINAL,AURORA]) {
  test(level.title+' · undo and redo reproduce 400 mixed edits exactly',()=>{
    const e=createEditor(level);
    const states=[level];
    const save=()=>states.push(parseLevel(e.level));
    for(let i=0;i<100;i++){
      const items=e.level.items;
      const item=items[i%items.length];
      e.update(item.id,{angle:i*67.099819,x:item.x===0?1:-item.x,y:-i*.04331});
      save();
      e.meta({title:'工作样本'+i,theme:e.level.theme==='night'?'aurora':'night'});
      save();
      e.remove(item.id);
      save();
      e.add(item);
      save();
    }
    assert.deepEqual(e.level,states.at(-1));
    for(let i=states.length-2;i>=0;i--){
      e.undo();
      assert.deepEqual(e.level,states[i]);
    }
    assert.equal(e.canUndo,false);
    for(let i=1;i<states.length;i++){
      e.redo();
      assert.deepEqual(e.level,states[i]);
    }
    assert.equal(e.canRedo,false);
  });
}
