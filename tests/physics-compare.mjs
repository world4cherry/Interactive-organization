// Compare identical row subsets and user intentions without loading Three.
// The old controller has no impulse input. Preserve that limitation rather
// than giving the baseline a new, undocumented physical response.
import {mkdir,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier2d-compat';
import {shelf} from '../src/shelf/definition.js';
import {leanController} from '../src/shelf/lean.js';
import {initPhysics,simulate,bookBox,penetration,checkStability} from '../src/reading/physics.js';

await initPhysics();
const out=new URL('../evidence/s13/engine/',import.meta.url);
await mkdir(out,{recursive:true});
const all=shelf.make().map(p=>({...p,zone:'shelf'}));
const gap=all.filter(p=>p.index!==3);
const params={gravity:9.8,friction:.55,damping:1.5,allowFall:true,chain:true};
const data={node:process.version,rapier:R.version(),params,cases:[]};
const round=v=>+v.toFixed(5);
const pose=a=>({id:a.id,x:round(a.x),z:round(a.z),angle:round(a.angle)});
function clipping(items){
  return Math.max(0,...items.flatMap((p,i)=>[
    -p.z,bookBox(p).top-355,28-bookBox(p).left,bookBox(p).right-872,
    ...items.slice(i+1).map(q=>penetration(p,q))
  ]));
}
function compare(name,items,id,type='release',power=0){
  const event={type,id,side:1,power};
  const baseline=leanController(),trajectory=[];
  for(let i=0;i<=120;i++){
    const angles=baseline.sample(i*1000/60,items);
    if(i%6===0)trajectory.push(round(angles[id]));
  }
  const result=simulate(items,params,event);
  const stability=checkStability(result.items,params);
  assert.ok(stability.valid,name+' '+stability.reason);
  const identical=Array.from({length:4},()=>isDeepStrictEqual(simulate(items,params,event),result)).every(Boolean);
  const maxPenetration=Math.max(...result.frames.map(f=>clipping(f.items)));
  const samples=result.frames.map(f=>({t:f.t,items:f.items.map(pose)}));
  const final=result.items.find(p=>p.id===id);
  data.cases.push({name,event,initial:items.map(pose),legacyDegreesEvery100ms:trajectory,
    legacyAngle:trajectory.at(-1),angle:round(final.angle),x:round(final.x),z:round(final.z),
    peak:round(Math.max(...samples.map(f=>Math.abs(f.items.find(b=>b.id===id).angle)))),
    settled:result.settled,stability,duration:result.duration,maxPenetration:round(maxPenetration),
    identical,contacts:result.contacts,samples});
  return result.items;
}
compare('完整书架静置',all,'book2');
compare('扶正小角度',gap.map(p=>p.id==='book2'?{...p,x:p.x+16,angle:6}:p),'book2');
compare('轻推回弹',gap,'book2','tip',.18);
const supported=compare('推向空隙并靠住邻书',gap,'book2','tip',.26);
compare('松手后仍有支撑',supported,'book2');
compare('撤去右侧书后失去支撑',supported.filter(p=>p.index<3),'book2');
compare('整排七册连锁碰撞',all,'book0','tip',.95);
compare('只留两册，推倒第二册',all.filter(p=>[3,4].includes(p.index)).map((p,i)=>({...p,x:[200,423][i]})),'book3','tip',.65);
const cases=data.cases;
const report=[
  '# S1.3　书架物理对照',
  '',
  '同一套七本书，按场景移走部分书，保留书的厚度、高度与前后坐标。旧版读取同一行布局，以默认设置采样两秒。旧接口只根据空隙生成展示角度，不能接收推力、初始角度和重力。新方案由 Rapier 求解横截面的运动，Three.js 仍负责显示，玩家的前后摆放由交互层保留。',
  '',
  '| 情况 | 目标书 | 施力 | 旧版终角 | 新版最大倾角 | 新版终角 | 停稳毫秒 |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...cases.map(c=>'| '+[c.name,c.event.id,c.event.power,c.legacyAngle+'°',c.peak+'°',c.angle+'°',c.duration].join(' | ')+' |'),
  '',
  '抽走第四本后，第三本向右轻推可自行回正。增加推力后，它靠到第五本。再移去右侧支点，它会倒在架面。七册挤在一起时，首册受到强推发生连锁接触，空隙不足时没有强行横放。最后一组单独留出倒书空间。',
  '',
  '所列 '+cases.length+' 组中，'+cases.filter(c=>c.settled).length+' 组停稳并通过独立的支撑复验，'+cases.filter(c=>c.identical).length+' 组连续五次逐帧一致。输出帧用旋转矩形分离轴测量，最大穿插为 '+Math.max(...cases.map(c=>c.maxPenetration))+' 格。引擎允许少量误差，出帧时使用接触法线修正。这里只验证横向与高度的刚体剖面，不模拟书从架前滑落。',
  '',
  '环境为 Node '+data.node+'、Rapier 2D '+data.rapier+'，重力 9.8、摩擦 0.55、阻尼 1.5。执行 `node tests/physics-compare.mjs` 复测。`comparison.json` 记录初态、推力、角度、碰撞时刻和逐帧坐标。未测真机帧率。',
  ''
].join('\n');
await writeFile(new URL('comparison.json',out),JSON.stringify(data,null,2));
await writeFile(new URL('对照记录.md',out),report);
console.log(report);
