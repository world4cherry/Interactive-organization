// Public regression data is pinned to the approved S2.2.1 executable.
// Row = [blocked, pressure, x0, y0, degrees0, ...]. Optional S2.1 source
// verifies the historical open-edge difference, never needed for normal CI.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {drawingScene} from '../src/drawing/scene.js';
import {defaults} from '../src/drawing/settings.js';
import {anchor} from '../src/manipulation/rod.js';

const traces=JSON.parse(readFileSync(new URL('fixtures/drawing-traces.json',import.meta.url)));
const old=process.argv[2];
const baseline=name=>import(pathToFileURL(resolve(old,'src/drawing',name+'.js')).href);
const legacy=old&&(await baseline('scene')).drawingScene;
const prior=old&&(await baseline('settings')).defaults;
const checks=[];
function replay(scene,{i,u,dx,dy,samples}){
 const initial=scene.make(),p=initial[i];
 const engine=scene.drag(initial,p.id,anchor(p,u),{hit:{u,v:0}});
 return Array.from({length:samples},(_,j)=>{
  const v=engine.move(p.x+dx*(j+1)/samples,p.y+dy*(j+1)/samples);
  assert.ok(v.valid);
  return [Number(v.effect.blocked),v.effect.pressure,...v.items.flatMap(q=>[q.x,q.y,q.angle])];
 });
}
function difference(a,b){
 assert.equal(a.length,b.length);
 const diff=a.map((row,k)=>{
  assert.equal(row.length,b[k].length);
  assert.equal(row[0],b[k][0]);
  return row.map((v,i)=>Math.abs(v-b[k][i]));
 });
 return {pose:Math.max(...diff.flatMap(row=>row.slice(2))),pressure:Math.max(...diff.map(row=>row[1]))};
}
for(const {frames,s21Drift,...trial} of traces.cases){
 const {name,passive}=trial;
 const actual=replay(drawingScene({...defaults,passive},name),trial);
 const diff=difference(actual,frames);
 const entry={...trial,...diff};
 if(legacy){
  const former=difference(replay(legacy(prior,name),trial),frames);
  assert.ok(Math.abs(Math.max(former.pose,former.pressure)-s21Drift)<1e-6);
 }
 checks.push(entry);
}
const dir=new URL('../evidence/s222/',import.meta.url);
mkdirSync(dir,{recursive:true});
const summary={sha256:traces.sha256,legacyChecked:!!old,count:checks.length,
 samples:checks.reduce((s,q)=>s+q.samples,0),pose:Math.max(...checks.map(q=>q.pose)),
 pressure:Math.max(...checks.map(q=>q.pressure))};
console.log(summary);
writeFileSync(new URL('comparison.json',dir),JSON.stringify({...summary,checks},null,2));
assert.equal(summary.count,60);
assert.equal(summary.samples,660);
for(const q of checks)assert.ok(q.pose<1e-6&&q.pressure<1e-6,JSON.stringify(q));
