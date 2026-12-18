import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {drawingScene,layoutFor} from '../src/drawing/scene.js';
import {retrieve} from '../src/drawing/surface.js';
import {defaults} from '../src/drawing/settings.js';

function begin(s){
 const p=s.items[0];
 assert.ok(s.begin(p.id,p.x,p.y,{hit:{u:.5,v:0}}));
}
test('S2.1.1 · 提起越界暂存可预览、撤回或释放，拾回后重新按压纸判定',()=>{
 const s=new PlaySession(drawingScene(defaults,'pivot'));
 const initial=s.items,p=initial[0];
 begin(s);s.lift();
 const outside=s.hand.engine.commitOutside;
 assert.ok(outside(s.move(-30,p.y)));
 assert.equal(s.hand.view.effect.blocked,false);
 assert.ok(!s.goal.ready&&!s.goal.viewable&&s.goal.valid);
 assert.equal(outside(s.move(450,p.y)),false);
 assert.ok(s.goal.covered);
 s.move(-30,p.y);
 assert.ok(s.end());
 const parked=s.items;
 assert.deepEqual(s.goal.parked,[p.id]);
 assert.ok(!s.goal.covered&&!s.goal.ready);
 assert.ok(!s.begin(p.id,p.x,p.y));
 assert.ok(s.apply(retrieve(s.items,p.id,layoutFor(defaults))));
 assert.ok(s.goal.ready);
 assert.equal(s.items[0].angle,p.angle);
 assert.ok(s.undo());assert.equal(s.items,parked);
 assert.ok(s.undo());assert.equal(s.items,initial);
});

test('S2.1.1 · 只要有暂存就不能过关，外部松手策略只提交本次离桌',()=>{
 const s=new PlaySession(drawingScene(defaults,'chain'));
 begin(s);
 const h=s.hand.engine;
 assert.ok(h.commitOutside(s.move(416,612)));
 assert.ok(s.end());
 assert.equal(s.goal.parked.length,2);
 assert.ok(!s.goal.ready);
 begin(s);
 assert.ok(!s.hand.engine.commitOutside(s.move(416,335)));
 s.cancel();
 const initial=s.items;
 const id=s.goal.parked[1];
 assert.ok(s.apply(retrieve(initial,id,layoutFor(defaults))));
 assert.equal(s.goal.parked.length,1);
 for(let i=0;i<initial.length;i++)if(initial[i].id!==id)assert.deepEqual(s.items[i],initial[i]);
 assert.ok(!s.goal.ready);
});

test('S2.1.1 · 处在桌面的笔端可悬空，中心悬空的普通姿态和伪造的暂存标记不可提交',()=>{
 const s=new PlaySession(drawingScene(defaults,'pivot')),p=s.items[0];
 assert.ok(s.apply([{...p,x:8}]));
 assert.ok(!s.apply([{...p,x:-1}]));
 assert.ok(!s.apply([{...p,parked:'yes'}]));
 assert.equal(s.steps,1);
});
