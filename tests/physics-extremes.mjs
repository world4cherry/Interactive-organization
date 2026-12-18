import {mkdir,writeFile} from 'node:fs/promises';
import {shelf} from '../src/shelf/definition.js';
import {initPhysics,simulate,checkStability,bookBox,penetration} from '../src/reading/physics.js';

await initPhysics();
const out=new URL('../evidence/s13/engine/',import.meta.url);
await mkdir(out,{recursive:true});
const all=shelf.make().map(p=>({...p,zone:'shelf'}));
const solo={...all[3],x:200};
const sets=[
  [all,'book0'],
  [all.filter(p=>p.index!==3),'book2'],
  [[solo],'book3'],
  [[solo,{...all[4],x:423}],'book3']
];
const runs=[];
function run(items,params,event){
  const result=simulate(items,params,event);
  const tested=checkStability(result.items,params);
  let error=0;
  for(const {items} of result.frames)for(const [i,p] of items.entries()){
    const b=bookBox(p);
    error=Math.max(error,-p.z,b.top-355,28-b.left,b.right-872);
    for(let j=0;j<i;j++)error=Math.max(error,penetration(p,items[j]));
  }
  runs.push({books:items.map(a=>[a.id,a.x]),params,event,duration:result.duration,
    settled:result.settled,tested,maxPenetration:+error.toFixed(6)});
}
for(const gravity of [2,20])for(const friction of [.15,1.2])for(const damping of [.2,6]){
  for(const power of [.15,.26,1])for(const [items,id] of sets){
    run(items,{gravity,friction,damping},{id,type:'tip',side:1,power});
  }
}
const extremes=runs.length;
let seed=14577;
const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
for(let i=0;i<180;i++){
  const items=all.filter(()=>rnd()>.4);
  if(!items.length)continue;
  const params={gravity:2+18*rnd(),friction:.15+1.05*rnd(),damping:.2+5.8*rnd()};
  run(items,params,{type:rnd()>.2?'tip':'push',id:items[Math.floor(rnd()*items.length)].id,
    side:rnd()>.5?1:-1,power:.15+.85*rnd()});
}
const summary={extremes,random:runs.length-extremes,settled:runs.filter(r=>r.settled).length,
  stable:runs.filter(r=>r.tested.valid).length,maxPenetration:Math.max(...runs.map(r=>r.maxPenetration)),
  longestSimulationMs:Math.max(...runs.map(r=>r.duration))};
await writeFile(new URL('extremes.json',out),JSON.stringify({summary,runs},null,2));
console.log(summary);
if(runs.some(r=>!r.settled||!r.tested.valid||r.maxPenetration>.1))process.exitCode=1;
