import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {shelf} from '../src/shelf/definition.js';

const ordered=items=>items.slice().sort((a,b)=>a.x-b.x);
const ids=items=>ordered(items).map(p=>p.index).join('');
const aligned=()=>shelf.make().map(p=>({...p,y:218}));
const spacing=items=>{
  const r=ordered(items);
  return [r[0].x-r[0].w/2,...r.slice(1).map((b,i)=>b.x-b.w/2-r[i].x-r[i].w/2),r.at(-1).x+r.at(-1).w/2];
};

test('换序 · 七本书经拿起、对缝、插入与最后一推能到达全部 5040 种排列，边界和支撑始终合法',()=>{
  const initial=aligned(),seen=new Set();
  function walk(items,first){
    if(first===6){
      const key=ids(items);
      assert.ok(shelf.evaluate(items).ready,key);
      const edges=spacing(items);
      assert.ok(edges[0]>=28&&edges.at(-1)<=872);
      assert.ok(edges.slice(1,-1).every(gap=>gap>=-1e-7));
      seen.add(key);
      return;
    }
    const row=ordered(items);
    for(let index=first;index<row.length;index++){
      if(index===first){walk(items,first+1);continue}
      const moving=row[index],target=row[first];
      const drag=shelf.drag(items,moving.id);
      assert.equal(drag.lift().effect.kind,'carry');
      const prev=row[first-1];
      const x=prev?(prev.x+prev.w/2+target.x-target.w/2)/2:28+moving.w/2;
      const hold=drag.move(x,moving.y);
      assert.equal(hold.effect.contact,false);
      const view=drag.move(x,moving.y-100);
      assert.equal(view.effect.slot,first);
      assert.equal(view.effect.progress,1);
      const inserted=shelf.validate(view.items);
      const book=inserted.find(a=>a.id===moving.id);
      assert.equal(book.y,254);
      assert.equal(shelf.evaluate(inserted).ready,false);
      const done=shelf.drag(inserted,book.id).move(book.x,218);
      walk(shelf.validate(done.items),first+1);
    }
  }
  walk(initial,0);
  assert.equal(seen.size,5040);
});

test('换序 · 偏心拿起，多次反向和退回不累积位移，取消不留记录',()=>{
  const s=new PlaySession(shelf);
  const initial=s.committed;
  s.begin('book3',421,397);
  s.hand.view=s.hand.engine.lift();
  for(let i=0;i<8;i++){
    assert.equal(ids(s.move(795,273).items),'0124563');
    assert.equal(ids(s.move(47,273).items),'3012456');
    assert.equal(ids(s.move(421,273).items),'0123456');
    const carried=s.move(421,397);
    assert.deepEqual(carried.items.filter(a=>!a.parked),initial.filter(a=>a.id!=='book3'));
    assert.equal(carried.effect.x,450);
    assert.equal(carried.effect.y,342);
    assert.equal(s.committed,initial);
  }
  assert.equal(s.end(false),false);
  assert.deepEqual(s.items,initial);
  assert.equal(s.steps,0);
});

test('换序 · 书脊中心小抖动不反复换位，足够远才切缝，横移没有接触',()=>{
  const s=new PlaySession(shelf);
  s.begin('book0',141,218);
  s.hand.view=s.hand.engine.lift();
  const i=x=>{
    const {effect,contacts}=s.move(x,218);
    assert.equal(effect.kind,'carry');
    assert.deepEqual(contacts,[]);
    return effect.slot;
  };
  assert.equal(i(237),0);
  assert.equal(i(255),1);
  for(const x of [244,245,247,242,244])assert.equal(i(x),1);
  assert.equal(i(231),0);
  assert.ok(s.cancel());
});

test('换序 · 接缝处挤紧后仍能反向插入，不自动整理其他未推齐的书',()=>{
  const s=new PlaySession(shelf);
  s.begin('book0',141,218,{kind:'press',side:-1});
  s.move(1040,218);
  assert.ok(s.end());
  assert.equal(s.goal.right,872);
  const base=s.committed;
  const last=ordered(base).at(-1);
  s.begin(last.id,last.x,last.y);
  s.hand.view=s.hand.engine.lift();
  s.move(70,218);s.move(70,112);assert.ok(s.end());
  assert.equal(ids(s.items),'6012345');
  assert.equal(s.items[3].y,342);
  assert.ok(!s.goal.ready&&!s.save());
  assert.equal(s.items[6].y,254);
  assert.ok(shelf.evaluate(s.items).valid);
  s.undo();
  assert.deepEqual(s.items,base);
});

test('换序 · 一次跨六本，欣赏与收好使用同一摆法，重新载入保留新顺序',()=>{
  const s=new PlaySession(shelf);
  s.begin('book3',450,342);s.move(450,218);s.end();
  s.begin('book0',141,218);
  s.hand.view=s.hand.engine.lift();
  s.move(830,218);s.move(830,118);s.end();
  assert.equal(ids(s.items),'1234560');
  assert.equal(s.watch(),false);
  const b=s.items[0];
  s.begin(b.id,b.x,b.y);s.move(b.x,218);s.end();
  assert.ok(s.watch()&&s.review()&&s.save());
  const other=new PlaySession(shelf);
  assert.ok(other.loadSaved(structuredClone(s.saved)));
  assert.deepEqual(other.items,s.saved);
  assert.equal(ids(other.items),'1234560');
});

test('换序 · 向后推时少量左右偏移不会改序，书挡只推不拉',()=>{
  const s=new PlaySession(shelf);
  s.begin('book3',450,342);
  s.move(472,216);
  assert.equal(ids(s.items),'0123456');
  assert.ok(s.end()&&s.goal.ready);
  s.begin('book6',759,218,{kind:'press',side:1});
  const start=s.committed;
  s.move(830,218);
  assert.deepEqual(s.items,start);
  s.move(735,218);
  assert.equal(s.end(),false);
});
