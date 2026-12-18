import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PlaySession} from '../src/session.js';
import {studioScene} from '../src/studio/scene.js';
import {contactSound} from '../src/studio/sound.js';
import {drawingScene} from '../src/drawing/scene.js';
import {defaults} from '../src/drawing/settings.js';
import {pairGap,pairSweep,pairVisits} from '../src/drawing/pairs.js';
import {effort,travel} from '../src/manipulation/approach.js';

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`);
const five=[[600,100],[530,132],[710,360],[165,180],[250,410]];
function trace(scene,points,dx,dy,n){
 const session=new PlaySession(scene);
 const poses=scene.make().map((p,i)=>({...p,x:points[i][0],y:points[i][1],angle:0}));
 assert.ok(session.apply(poses));
 const original=session.committed;
 const {id,x,y}=original[0];
 assert.ok(session.begin(id,x,y));
 const sounds=[];
 const audio={motion(){},rest(){},trigger:e=>sounds.push(e.other)};
 let view=session.hand.view;
 for(let i=1;i<=n;i++){
  const before=view;
  view=session.move(x+dx*i/n,y+dy*i/n);
  assert.ok(view.valid&&session.goal.valid);
  contactSound({view,before,id,dx:dx/n,dy:dy/n,dt:16,frame:i,audio});
 }
 assert.ok(session.end());
 assert.deepEqual(session.items,view.items);
 assert.ok(session.undo());
 assert.equal(session.items,original);
 return {...view,sounds};
}

test('S2.2.2 · 制动行程与输入消耗互为逆，进入制动区、分段和停住均无重复计费',()=>{
 for(const brake of [0,18,42])for(const resistance of [0,.55,1])for(const gap of [1,27,165]){
  const p={brake,resistance};
  for(const d of [0,gap/3,gap]){
   const input=effort(d,gap,p);
   near(travel(input,gap,p),d);
   near(effort(d/2,gap,p)+effort(d/2,gap-d/2,p),input);
  }
 }
});

test('S2.2.2 · 同时推笔和接近卷笔刀，1、10、100 点轨迹具有相同首撞、位移和压力',()=>{
 for(const passive of [true,false])for(const dy of [84,105]){
  const scene=studioScene({passive});
  const first=trace(scene,five,0,dy,1);
  assert.equal(first.effect.blocked,dy===105);
  assert.deepEqual(first.sounds,dy===105?['pencil','case']:['pencil']);
  near(first.items[0].y,dy===105?166.3189964:162.3563321);
  for(const count of [10,100]){
   const other=trace(scene,five,0,dy,count);
   assert.deepEqual(other.sounds,first.sounds);
   for(const k of ['obstacle','blocked','contact'])assert.deepEqual(other.effect[k],first.effect[k]);
   // At a hard stop the last pointer sample may transfer no force at all.
   // The hit sequence above covers every sample, including that first push.
   if(!first.effect.blocked)assert.deepEqual(other.effect.peers,first.effect.peers);
   near(other.effect.pressure,first.effect.pressure);
   for(const [i,p] of other.items.entries()){
    for(const k of ['x','y','angle'])near(p[k],first.items[i][k]);
    assert.equal(p.parked,first.items[i].parked);
   }
  }
 }
});

test('S2.2.2 · 擦过的邻笔只响一次，最终已经分离时接触和压力清零',()=>{
 const scene=drawingScene(defaults,'parallel');
 for(const n of [1,5]){
  const v=trace(scene,[[200,100],[200,132]],350,30,n);
  assert.ok(pairGap(...v.items).gap>95);
  assert.deepEqual(v.sounds,['pencil']);
  if(n===1)assert.deepEqual(v.effect.hits,['pencil1']);
  assert.deepEqual(v.effect.peers,[]);
  assert.deepEqual(v.contacts,[]);
  assert.equal(v.effect.obstacle,null);
  assert.equal(v.effect.pressure,0);
  assert.equal(v.effect.contact,false);
 }
 const continued=trace(scene,[[200,100],[200,132]],0,80,16);
 assert.deepEqual(continued.sounds,['pencil']);
 assert.deepEqual(continued.effect.peers,['pencil1']);
 assert.ok(continued.effect.pressure>0&&continued.effect.contact);
});

test('S2.2.2 · 悬空禁放预览和运动碰撞分开，提起跨过刀座不产生接触',()=>{
 const s=new PlaySession(studioScene());
 const q=s.items[0];
 s.begin(q.id,q.x,q.y);s.lift();
 const blocked=s.move(719,222);
 assert.ok(blocked.effect.dropBlocked&&!blocked.effect.blocked&&!blocked.valid);
 assert.ok(blocked.reason);
 assert.deepEqual(blocked.contacts,[]);
 const clear=s.move(700,440);
 assert.ok(!clear.effect.dropBlocked&&!clear.effect.blocked&&clear.valid);
 assert.ok(s.end()&&s.steps===1&&s.undo());
});

test('S2.2.2 · 固定种子 210412 中的贴合转动，沿旋转面脱离；反向则首碰即止',()=>{
 // chain, yawPower=1, yawLimit=24, yawDead=0, yawChain=1, g=11, k=5
 const a={x:137.8123467149957,y:19.052488309753286,w:228,h:32,angle:-9.38972685897028};
 const b={x:250.74269505975448,y:42.34440780462849,w:228,h:32,angle:-2.6322976677881775};
 const angle=-9.41548360487923-a.angle,length=.05174984756386853;
 const at=t=>({...a,angle:a.angle+angle*t});
 near(pairGap(a,b).gap,0);
 const before=pairVisits();
 assert.equal(pairSweep(at,length,b),null);
 assert.ok(pairVisits()-before<64,'贴合弧段重复细分');
 const reverse=pairSweep(t=>at(-t),length,b);
 near(reverse.t,0,1e-5);
 assert.ok(pairGap(at(-1),b).gap<0);
});
