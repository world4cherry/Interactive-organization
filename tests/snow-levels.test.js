import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {createScene} from '../src/snow/scene.js';
import {loadPhysics} from '../src/snow/physics.js';
import {TRACK,HALF,PARK,PREFABS,TOYS} from '../src/snow/spec.js';
import {ORIGINAL,AURORA,parseLevel,expandLevel,inspectLevel,MAX_ITEMS} from '../src/snow/levels.js';

await loadPhysics();

const single=(patch={})=>({...ORIGINAL,items:[{id:'instance',kind:'deer',x:4.2,y:0,angle:0,...patch}]});

test('工坊 · 空稿、暂时越界可继续编辑，位置与旋转精度往返一致，尺寸由预制体提供',()=>{
  const empty={...ORIGINAL,items:[]};
  assert.deepEqual(parseLevel(empty),empty);
  assert.ok(inspectLevel(empty).errors.length);
  const draft=parseLevel(single({x:6.550002,y:-3.00129,angle:179.99999}));
  assert.deepEqual(draft,single({x:6.55,y:-3.0013,angle:-180}));
  assert.deepEqual(parseLevel(JSON.parse(JSON.stringify(draft))),draft);
  assert.deepEqual(expandLevel(draft)[0],{...PREFABS.deer,...draft.items[0]});
  assert.deepEqual(expandLevel(ORIGINAL),TOYS);
});

test('工坊 · 拒绝未知协议、非法名称、重复或保留 ID、嵌入字段及非数值',()=>{
  for(const patch of [{id:''},{id:'9x'},{id:'train'},{id:'rim'},{id:'constructor'},
    {kind:'unknown'},{kind:'__proto__'},{kind:['gift']},{w:0},{x:Infinity},{y:null},{angle:'25'}])
    assert.throws(()=>parseLevel(single(patch)));
  for(const raw of [null,[],{...ORIGINAL,version:2},{...ORIGINAL,theme:'ice'},{...ORIGINAL,title:' '},
    {...ORIGINAL,title:'a'.repeat(25)},{...ORIGINAL,script:'unknown'},
    {...ORIGINAL,items:[ORIGINAL.items[0],ORIGINAL.items[0]]},
    {...ORIGINAL,items:Array.from({length:MAX_ITEMS+1},(_,i)=>single({id:'x'+i}).items[0])}])
    assert.throws(()=>parseLevel(raw));
});

test('工坊 · 草稿与运行时共用真实碰撞，矩形侧边相切、旋转压轨、停靠列车与边界',async()=>{
  const tangent=TRACK+HALF+PREFABS.deer.h/2;
  const clear=single({x:tangent,angle:90});
  assert.deepEqual(inspectLevel(clear).blocked,[]);
  assert.deepEqual(inspectLevel(clear).invalid,[]);
  await assert.rejects(createScene(clear),/铁轨/);
  const onRail=single({x:tangent,angle:50});
  assert.deepEqual(inspectLevel(onRail),{errors:[],blocked:['instance'],invalid:[]});
  const scene=await createScene(onRail);
  assert.equal(scene.evaluate(scene.make()).focus,'instance');
  for(const [draft,reason] of [
    [single({x:TRACK*Math.cos(PARK),y:TRACK*Math.sin(PARK)}),/列车/],
    [single({x:6.4}),/台面/],
    [{...ORIGINAL,items:[single().items[0],single({id:'second'}).items[0]]},/重叠/]
  ]){
    assert.deepEqual(inspectLevel(draft).invalid,draft.items.map(p=>p.id));
    await assert.rejects(createScene(draft),reason);
  }
});

test('工坊 · 兼容原关旧存档，复制改动后的同名关卡进度独立，运行中不能偷换模型',async()=>{
  const base=await createScene(ORIGINAL);
  assert.equal(base.id,'snow');
  const initial=base.make();
  assert.deepEqual(base.reopen({scene:'snow',version:1,items:initial.map(({id,x,y,angle})=>
    ({id,x,y,angle}))}),initial);
  const draft=structuredClone(ORIGINAL);
  draft.items[1].x+=.1;
  const other=await createScene(draft);
  assert.notEqual(other.id,base.id);
  assert.throws(()=>other.reopen(base.archive(initial)));
  assert.equal(other.id,(await createScene(parseLevel(draft))).id);
  initial[0].kind='pine';
  assert.throws(()=>base.validate(initial));
});

test('极光快递 · 两套九次平推路线，最后一件占轨仍不可发车，撤销、发车、收好及读档',async()=>{
  const scene=await createScene(AURORA);
  assert.deepEqual(inspectLevel(AURORA).errors,[]);
  for(const [x,y] of [[2.85,1],[5.82,-.53]]){
    const game=new PlaySession(scene);
    assert.equal(game.items.length,12);
    assert.equal(game.goal.blocked.length,9);
    const moves=[['cottage',-1.6,-2.3],['pine',-2.54,.78],['snowman',2.98,-.63],
      ['cottage2',1.74,-1.88],['pine2',.18,-2.77],['snowman2',1.44,5.62],['gift2',-2.88,-.63],
      ['gift3',2.18,2.36],['deer2',x,y]];
    for(const [index,[id,tx,ty]] of moves.entries()){
      assert.ok(!game.goal.ready&&!game.watch()&&!game.save());
      const p=game.items.find(q=>q.id===id);
      assert.ok(game.begin(id,p.x,p.y));
      for(let i=1;i<=24;i++)assert.ok(game.move(p.x+(tx-p.x)*i/24,p.y+(ty-p.y)*i/24).valid);
      assert.ok(game.end());
      assert.equal(game.goal.blocked.length,8-index);
      assert.equal(game.steps,index+1);
    }
    const settled=game.items;
    assert.ok(game.goal.ready&&game.undo());
    assert.equal(game.goal.focus,'deer2');
    assert.ok(game.apply(settled)&&game.watch()&&game.review()&&game.save());
    assert.deepEqual(scene.reopen(scene.archive(game.saved),true),settled);
  }
});
