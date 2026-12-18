import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {drawingScene,tableGoal} from '../src/drawing/scene.js';
import {sets,palette} from '../src/drawing/examples.js';
import {defaults,groups,parsePreset} from '../src/drawing/settings.js';

test('S2.1.1 · 全部 20 起点可按极值画纸重建，身份、数量与顺序固定',()=>{
 let count=0;
 for(const [group,entries] of Object.entries(sets)){
  const n={single:1,pair:2,five:5,impact:2}[group];
  for(const key in entries){
   count++;
   for(const paperW of [226,300,364])for(const paperH of [154,216,272]){
    const p={...defaults,paperW,paperH},session=new PlaySession(drawingScene(p,key));
    assert.deepEqual(session.items.map(q=>q.model),palette.slice(0,n));
    assert.ok(session.goal.valid&&session.steps===0,key);
    if(key==='last')assert.equal(session.goal.details[0].overlap,2);
   }
  }
 }
 assert.equal(count,20);
});
test('S2.1 · 身份伪造、丢笔、换序、碰撞及落在障碍上均被拒绝',()=>{
 const s=new PlaySession(drawingScene(defaults,'studio')),a=s.items;
 const mutate=patch=>[{...a[0],...patch},...a.slice(1)];
 for(const bad of [a.slice(1),[...a].reverse(),[...a,a[0]],mutate({id:a[1].id}),mutate({index:3}),
   mutate({angle:Infinity}),mutate({w:88}),mutate({model:'lilac'}),mutate({x:719,y:222}),
   mutate({x:a[2].x,y:a[2].y}),mutate({x:2000})]){
  assert.equal(s.apply(bad),false);
  assert.equal(s.items,a);
 }
 assert.equal(s.steps,0);
});
test('S2.1 · 全桌合规与最深压纸分别计算，容差不容许笔间穿插',()=>{
 const p={...defaults},s=new PlaySession(drawingScene(p,'studio'));
 assert.deepEqual(s.goal.coveredIds,['pencil0','pencil1','pencil2']);
 assert.ok(s.goal.viewable&&!s.goal.ready);
 assert.equal(s.goal.overlap,Math.max(...s.goal.details.map(q=>q.overlap)));
 p.tolerance=2;
 assert.deepEqual(s.goal.coveredIds,['pencil0','pencil1']);
 const a=new PlaySession(drawingScene(p,'last'));
 assert.ok(a.goal.ready&&a.goal.pressed);
 p.tolerance=1.9;
 assert.ok(!a.goal.ready&&a.goal.covered&&a.steps===0);
 const packed=new PlaySession(drawingScene(p,'tight'));
 const overlap=packed.items.map((q,i)=>i? q : {...q,y:q.y+.01});
 p.tolerance=8;
 const g=tableGoal(overlap,p);
 assert.equal(g.blocked,'pencil');
 assert.deepEqual(g.clashes,[['pencil1','pencil0']]);
 assert.ok(!g.valid&&!g.ready&&!g.viewable);
});
test('S2.1 · 竖排、扇形、两簇、自由构图均可腾空，任一笔压回纸上立刻撤回',()=>{
 const s=new PlaySession(drawingScene(defaults,'studio'));
 const layouts=[
  [90,132,174,216,258].map((x,i)=>[x,253,i%2?90:-90]),
  [-20,-10,0,10,20].map((angle,i)=>[158,93+i*76,angle]),
  [[166,174,0],[166,215,180],[166,260,0],[722,333,0],[722,380,180]],
  [[161,216,78],[346,91,6],[643,74,-172],[757,357,-28],[342,426,-4]]
 ];
 for(const layout of layouts){
  const poses=s.items.map((q,i)=>({...q,x:layout[i][0],y:layout[i][1],angle:layout[i][2]}));
  assert.ok(s.apply(poses));assert.ok(s.goal.ready);
  for(const q of s.items){
   assert.ok(s.apply(s.items.map(b=>b===q?{...b,x:450,y:255,angle:0}:b)));
   assert.deepEqual(s.goal.coveredIds,[q.id]);
   assert.ok(!s.goal.ready&&s.undo()&&s.goal.ready);
  }
 }
});
test('S2.1 · 自由摆首局不依赖特定摆法，三笔移动后仍可旋转、改摆和撤销',()=>{
 const s=new PlaySession(drawingScene(defaults,'studio'));
 const first=s.items;
 for(const [index,dx,dy] of [[0,-218,0],[1,0,-114],[2,25,0]]){
  const p=s.items[index];
  assert.ok(s.begin(p.id,p.x,p.y));
  s.move(p.x+dx,p.y+dy);
  assert.ok(s.end());
  assert.equal(s.goal.coveredIds.length,2-index);
 }
 assert.ok(s.goal.ready&&s.steps===3);
 assert.ok(s.apply(s.items.map((q,i)=>i===3?{...q,angle:-12}:q)));
 assert.ok(s.goal.ready&&s.steps===4);
 while(s.steps)assert.ok(s.undo());
 assert.equal(s.items,first);
});
test('S2.1.1 · 新版 JSON 回读全部参数，旧版只取原 16 或 20 项，错误文件整体拒绝',()=>{
 const display={elevation:45,debug:true,muted:false};
 const params={...defaults,transfer:.76,chainResistance:.33,turnPush:.71,pushLimit:2,slop:5};
 const modern={format:'tidy-drawing-3',params,...display};
 assert.deepEqual(parsePreset(modern),{params,display});
 const old={...modern,format:'tidy-drawing-1',params:{...params}};
 for(const [k] of groups.find(g=>g.id==='chain').rows)delete old.params[k];
 assert.deepEqual(parsePreset(old).params,{...defaults,slop:5,passive:false});
 const v2={...modern,format:'tidy-drawing-2',params:{...params}};
 for(const [k] of groups.find(g=>g.id==='impact').rows)delete v2.params[k];
 delete v2.params.passive;
 assert.deepEqual(parsePreset(v2).params,{...params,passive:false});
 assert.throws(()=>parsePreset({...old,format:modern.format}));
 assert.throws(()=>parsePreset({...modern,elevation:0}));
 assert.throws(()=>parsePreset({...modern,params:{...params,transfer:null}}));
 assert.throws(()=>parsePreset(null));
});
