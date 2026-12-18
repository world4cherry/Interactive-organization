import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ORIGINAL,AURORA,MAX_ITEMS,parseLevel,inspectLevel,labels} from '../src/snow/levels.js';
import {loadPhysics} from '../src/snow/physics.js';
import {createScene} from '../src/snow/scene.js';
import {publish} from '../src/snow/publication.js';
import {makePiece,findSpace,position} from '../src/snow-editor/placement.js';
import {library,importDraft} from '../src/snow-editor/files.js';

await loadPhysics();

test('工坊 · 导出仅写入 JSON，标题里的标点能原样往返，试玩和正式文件分离',()=>{
  const player='<script id="snow-level" type="application/json">null</script><script>play()</script>';
  for(const title of ['小镇 $& $1 $$','小站 <雪>','小站 </script>']){
    const level=parseLevel({...ORIGINAL,title});
    for(const preview of [true,false]){
      const html=publish(player,level,preview);
      assert.equal(html.split('</script>').length,3);
      assert.deepEqual(JSON.parse(html.match(/json">([^<]+)</)[1]),{level,preview});
      assert.ok(html.endsWith('<script>play()</script>'));
    }
  }
  assert.throws(()=>publish('',AURORA),/播放器/);
});

test('工坊 · 临时草稿在无本机存储时可切换，删除副本不会清除当前工程',()=>{
  const store=library();
  assert.equal(store.save(ORIGINAL),false);
  const a=store.current().key;
  store.open();
  store.save(AURORA);
  const b=store.current().key;
  assert.notEqual(a,b);
  assert.equal(store.recent().length,2);
  store.open(a);
  assert.deepEqual(store.current().level,ORIGINAL);
  assert.equal(store.remove(a),false);
  assert.equal(store.remove(b),true);
  assert.equal(store.recent().length,1);
});

test('工坊 · 文件验证支持空稿，拒绝超大、损坏、未知版本',async()=>{
  const level={...ORIGINAL,items:[]};
  assert.deepEqual(await importDraft(new Blob([JSON.stringify(level)])),level);
  await assert.rejects(importDraft(new Blob([' '.repeat(65537)])),/64 KB/);
  await assert.rejects(importDraft(new Blob(['{'])),/无法读取/);
  await assert.rejects(importDraft(new Blob(['{"version":2}'])),/版本/);
});

test('工坊 · 自动放入 16 个同种摆件，重复编号、位置、初始碰撞和上限都受约束',async()=>{
  const level={...AURORA,items:[]};
  for(let i=0;i<MAX_ITEMS;i++){
    const piece=makePiece(level,'gift',i*8);
    level.items.push(findSpace(level,piece,level.items.at(-1)));
    assert.deepEqual(inspectLevel(level).errors,[]);
  }
  const names=labels(level.items);
  assert.equal(names.get('gift2'),'礼物盒 2');
  assert.equal(new Set(names.values()).size,MAX_ITEMS);
  assert.throws(()=>makePiece(level,'pine'),/最多/);
  const scene=await createScene(level);
  assert.deepEqual(scene.evaluate(scene.make()).blocked.map(p=>p.id),inspectLevel(level).blocked);
  assert.deepEqual(position(15,0),{x:6.55,y:0});
});
