import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {createShelf,shelf} from '../src/shelf/definition.js';

const fresh=()=>new PlaySession(shelf);
const rest=items=>items.filter(p=>p.id!=='book3');
const insert=(s,x=190,y=220)=>s.move(x,y);
function take(s,i=3){
  const p=s.items[i];
  assert.ok(s.begin(p.id,p.x,p.y));
  s.hand.view=s.hand.engine.lift();
  assert.equal(s.hand.view.effect.kind,'carry');
}
function check(view){
  assert.ok(view.valid);
  assert.deepEqual(shelf.validate(view.items),view.items);
  if(view.effect?.kind==='insert')assert.equal(view.effect.contact,view.contacts.length>0);
}

test('S1.2 · 直接横拖只连推，单纯前后推不换序。足够向外拉出后横移不挤邻书',()=>{
  const s=fresh(),initial=s.items;
  s.begin('book0',141,218);
  const pushed=s.move(777,218);
  assert.equal(pushed.effect,undefined);
  assert.ok(pushed.items[6].x>initial[6].x);
  assert.ok(pushed.contacts.some(c=>c.a==='book0'&&c.b==='book1'));
  assert.ok(s.end());
  assert.ok(s.undo());
  s.begin('book3',450,342);
  assert.equal(s.move(450,399).effect,undefined);
  assert.equal(s.move(450,401).effect,undefined);
  assert.equal(s.move(450,402).effect.kind,'carry');
  for(const x of [74,650,140,774,452]){
    const v=s.move(x,402);
    assert.deepEqual(rest(v.items),rest(initial));
    assert.deepEqual(v.contacts,[]);
    check(v);
  }
  assert.ok(s.cancel());
  assert.deepEqual(s.items,initial);
  s.begin('book0',141,218);
  assert.equal(s.move(141,400).effect.kind,'carry');
  s.cancel();
});

test('S1.2 · 直顶书脊受阻，挤缝达到实际接触之前不触发声效，挤开量渐增且退回可逆',()=>{
  const s=fresh(),initial=s.items;
  take(s);
  const block=s.move(141,215);
  assert.ok(block.effect.blocked);
  assert.equal(block.effect.contact,false);
  assert.deepEqual(block.contacts,[]);
  assert.deepEqual(rest(block.items),rest(initial));
  let last=0;
  for(const y of [342,324,320,315,305,291,276,263,254]){
    const v=s.move(190,y);
    check(v);
    assert.equal(v.effect.slot,1);
    const dx=initial[0].x-v.items[0].x;
    assert.ok(dx>=last);
    assert.ok(Math.abs(v.items[1].x-initial[1].x-dx)<1e-7);
    if(y>=315){
      assert.equal(dx,0);
      assert.equal(v.effect.contact,false);
    }else{
      assert.ok(dx>last);
      assert.ok(v.effect.contact);
      assert.deepEqual(v.contacts.filter(c=>c.a==='book3').map(c=>c.b),['book0','book1']);
    }
    last=dx;
  }
  assert.equal(last,40.5);
  assert.equal(s.items[3].y,254);
  assert.equal(s.goal.ready,false);
  assert.deepEqual(rest(s.move(190,342).items),rest(initial));
  assert.ok(s.cancel());
  assert.equal(s.steps,0);
});

test('S1.2 · 已有宽缝时任意选位，保留未触及书的原始间隙和前后位置',()=>{
  const items=shelf.make();
  items[1].y=248;
  for(const x of [441,450,460]){
    const drag=shelf.drag(items,'book3');
    drag.lift();
    const v=drag.move(x,220);
    check(v);
    assert.equal(v.effect.progress,1);
    assert.equal(v.effect.contact,false);
    assert.deepEqual(v.contacts,[]);
    assert.equal(v.items[3].x,x);
    assert.deepEqual(rest(v.items),rest(items));
  }
});

test('S1.2 · 书靠到边界时由另一侧承担剩余位移，左右两端均可插入',()=>{
  for(const side of [-1,1]){
    const s=fresh(),i=side<0?6:0;
    s.begin('book'+i,s.items[i].x,218);
    s.move(side<0?0:900,218);
    assert.ok(s.end());
    const edge=side<0?0:6,next=side<0?1:5;
    const a=s.items[edge],b=s.items[next];
    const seam=a.x-side*a.w/2;
    take(s);
    const v=s.move(seam,209);
    check(v);
    assert.equal(v.effect.progress,1);
    assert.equal(v.items[edge].x,a.x);
    assert.equal(v.items[next].x,b.x-side*96);
    const end=s.move(side<0?76:824,209);
    check(end);
    assert.equal(end.effect.slot,side<0?0:6);
    assert.equal(end.items[3].x,side<0?76:824);
    assert.equal(end.items[3].y,254);
    assert.ok(s.end());
    assert.ok(s.undo());
    assert.equal(s.items[edge].x,a.x);
  }
});

test('S1.2 · 挤开一半松手保留实际间隙，暂放和挤开的整排一步可撤销',()=>{
  const s=fresh(),initial=s.items;
  take(s);
  const partial=insert(s,190,289);
  assert.equal(partial.effect.progress,.5);
  assert.equal(partial.items[3].parked,true);
  assert.notDeepEqual(rest(partial.items),rest(initial));
  check(partial);
  assert.ok(s.end());
  assert.deepEqual(s.committed,partial.items);
  assert.equal(s.steps,1);
  assert.equal(s.goal.focus,'book3');
  assert.ok(!s.watch()&&!s.save());
  assert.ok(s.undo());
  assert.deepEqual(s.items,initial);
  assert.equal(s.steps,0);
});

test('S1.2 · 架前暂放一册，其余可推开、可用书挡。未回架不能确认，停放位不能重叠',()=>{
  const s=fresh();
  s.begin('book3',450,342);
  s.move(447,455);
  assert.ok(s.end());
  const parked=s.items,p=parked[3];
  assert.deepEqual({x:p.x,y:p.y,parked:p.parked},shelf.parking);
  assert.equal(s.steps,1);
  assert.equal(s.goal.focus,p.id);
  assert.equal(createShelf({tolerance:800}).evaluate(s.items).ready,false);
  assert.equal(fresh().loadSaved(s.items),false);
  for(const mut of [
    a=>Object.assign(a[1],shelf.parking),a=>a[3].x+=1,a=>a[3].y=342,
    a=>delete a[3].parked,a=>a[3].parked=1,a=>a[1].y=401
  ]){
    const a=structuredClone(parked);mut(a);
    assert.throws(()=>shelf.validate(a));
  }
  s.begin('book1',244,218);
  assert.equal(s.hand.engine.lift(),null);
  assert.equal(s.move(244,466).effect,undefined);
  s.cancel();
  s.begin('book0',141,218,{kind:'press',side:-1});
  const pressed=s.move(831,218);
  assert.equal(pressed.effect.kind,'press');
  assert.equal(pressed.effect.contact,true);
  assert.deepEqual(pressed.items[3],p);
  assert.ok(!pressed.contacts.some(c=>[c.a,c.b].includes(p.id)));
  assert.ok(s.end());
  assert.ok(s.undo());
  assert.deepEqual(s.items,parked);
  s.begin('book1',244,218);
  s.move(340,218);
  assert.ok(s.end());
  const shifted=s.items;
  // The first 12 units are free. The next 84 carry a single neighbour.
  assert.ok(Math.abs(shifted[1].x-(256+84/1.065))<1e-6);
  assert.ok(Math.abs(shifted[2].x-shifted[1].x-90)<1e-6);
  assert.deepEqual(shifted[3],p);
  s.begin(p.id,p.x,p.y);
  const v=s.move(240,320);
  assert.equal(v.effect.contact,false);
  assert.equal(v.effect.progress,1);
  assert.equal(v.items[3].x,240);
  assert.deepEqual(rest(v.items),rest(shifted));
  assert.ok(s.end());
  assert.equal(s.steps,3);
  s.begin('book3',240,254);
  s.move(240,218);
  assert.ok(s.end()&&s.goal.ready);
  assert.ok(s.undo()&&s.undo());
  assert.deepEqual(s.items,shifted);
  assert.ok(s.undo()&&s.undo());
  assert.deepEqual(s.items,shelf.make());
});

test('S1.2 · 从暂放中心斜向目标缝，跨过架前空间不预先挤开中部，取消保留暂放结果',()=>{
  const s=fresh();
  take(s);
  s.move(141,342);
  s.end();
  const parked=s.items;
  s.begin('book3',450,600);
  for(let i=1;i<=32;i++){
    const y=600-i*10;
    const v=s.move(450-260*i/32,y);
    check(v);
    assert.ok(v.effect.parked);
    if(y>=410){
      assert.equal(v.effect.kind,'carry');
      assert.deepEqual(v.items,parked);
      assert.deepEqual(v.contacts,[]);
    }
  }
  assert.equal(s.hand.view.effect.slot,1);
  assert.equal(s.hand.view.effect.progress,1);
  const direct=shelf.drag(parked,'book3').move(190,280);
  assert.deepEqual(s.items,direct.items);
  s.end(false);
  assert.deepEqual(s.items,parked);
  assert.equal(s.steps,1);
});

test('S1.2 · 暂放、编辑和放弃均不覆盖已保存的书架',()=>{
  const s=fresh();
  s.begin('book3',450,342);s.move(450,218);s.end();
  assert.ok(s.save());
  const saved=s.saved;
  s.edit();
  take(s,0);
  s.move(211,218);
  assert.ok(s.end());
  assert.equal(s.goal.left,198);
  assert.equal(s.goal.ready,false);
  assert.ok(s.restoreSaved());
  assert.deepEqual(s.items,saved);
  assert.equal(s.steps,0);
  assert.equal(s.dirty,false);
});
