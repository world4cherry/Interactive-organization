// Deterministic gesture sequences on the normal scene and session API.
import {mkdirSync,writeFileSync} from 'node:fs';
import {drawingScene} from '../src/drawing/scene.js';
import {PlaySession} from '../src/session.js';
import {defaults} from '../src/drawing/settings.js';
import {sets} from '../src/drawing/examples.js';
import {retrieve} from '../src/drawing/surface.js';
import {pairVisits} from '../src/drawing/pairs.js';
import {layoutFor} from '../src/drawing/scene.js';
import {anchor} from '../src/manipulation/rod.js';
import assert from 'node:assert/strict';

let seed=210412;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const choose=a=>a[Math.floor(rnd()*a.length)];
const info={seed,gestures:0,samples:0,rotations:0,passiveSamples:0,contacts:0,carried:0,rollbacks:0,undos:0,checks:0,falls:0,retrieved:0};
const times=[],traces=[];
for(const key of [...Object.keys(sets.pair),...Object.keys(sets.five),...Object.keys(sets.impact)]){
 for(const variations of [{},{transfer:0,turnPush:0,chainResistance:0},{transfer:.42,turnPush:1,pushLimit:2,gain:1.8},
                          {yawPower:1,yawLimit:24,yawDead:0,yawChain:1}]){
  const params={...defaults,...variations},scene=drawingScene(params,key);
  const session=new PlaySession(scene);
  for(let g=0;g<24;g++){
   const waiting=session.items.filter(q=>q.parked);
   if(waiting.length&&(!(g%3)||waiting.length===session.items.length)){
    assert.ok(session.apply(retrieve(session.items,waiting[0].id,layoutFor(params))));
    info.retrieved++;
   }
   const before=session.items;
   const p=choose(before.filter(q=>!q.parked)),u=choose([.05,.5,.5,.96]);
   const point=anchor(p,u);
   const dx=rnd()*600-300,dy=rnd()*530-265;
   assert.ok(session.begin(p.id,point.x,point.y,{hit:{u,v:0}}));
   const lift=g%8===5;
   if(lift){session.lift();info.carried++}
   const count=choose([1,3,5,8]);
   info.gestures++;
   for(let k=1;k<=count;k++){
    const f=k/count;
    const visits=pairVisits(),start=performance.now();
    const v=session.move(point.x+dx*f,point.y+dy*f);
    const elapsed=performance.now()-start;
    times.push(elapsed);info.samples++;
    // Reproduce any sample with seed, fixture, parameter set, gesture and
    // index. Deterministic subdivision counts supplement host-dependent ms.
    traces.push({key,variations,g,k,count,visits:pairVisits()-visits,ms:+elapsed.toFixed(3)});
    if(v.effect.kind==='turn')info.rotations++;
    if(v.effect.contact)info.contacts++;
    if(v.effect.impact?.total)info.passiveSamples++;
    const goal=session.goal;
    if(v.valid!==goal.valid||(!lift&&!goal.valid)){
     console.error(JSON.stringify({key,variations,g,before,p,u,dx,dy,k,count,goal,v}));throw Error('Preview disagrees with table');
    }
    info.checks++;
   }
   const preview=session.items,valid=session.goal.valid,steps=session.steps;
   const cancel=g%9===3;
   const commit=session.end(!cancel);
   if(!valid||cancel){
    assert.equal(session.items,before);assert.equal(session.steps,steps);info.rollbacks++;
   }else if(commit){
    info.falls+=preview.filter((q,i)=>q.parked&&!before[i].parked).length;
    assert.deepEqual(session.items,preview);
    assert.equal(session.steps,steps+1);
    if(g%4===1){assert.ok(session.undo());assert.equal(session.items,before);info.undos++}
   }else{
    assert.ok(preview.every((q,i)=>Math.hypot(q.x-before[i].x,q.y-before[i].y)<2e-6&&Math.abs(q.angle-before[i].angle)<2e-6));
   }
   assert.ok(session.goal.valid);
  }
 }
}
times.sort((a,b)=>a-b);
info.solverP95ms=+times[Math.floor(.95*times.length)].toFixed(3);
info.solverP99ms=+times[Math.floor(.99*times.length)].toFixed(3);
info.solverMaxMs=+times.at(-1).toFixed(3);
traces.sort((a,b)=>b.visits-a.visits);
info.pairVisitsMax=traces[0].visits;
info.pairVisitsP95=traces[Math.floor(.05*traces.length)].visits;
info.mostVisits=traces.slice(0,5);
traces.sort((a,b)=>b.ms-a.ms);
info.slowest=traces.slice(0,5);
info.hotspots=traces.filter(t=>(t.key==='rightEnd'&&t.g===16&&!Object.keys(t.variations).length)||
 (t.key==='chain'&&t.g===11&&t.k===5&&t.variations.yawChain===1));
const folder=new URL('../evidence/s211/',import.meta.url);
mkdirSync(folder,{recursive:true});
writeFileSync(new URL('stress.json',folder),JSON.stringify(info,null,2));
console.log(info);
