// A second, non-rendering consumer. No studio, drawing, pencil or Three.js imports.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PlaySession} from '../src/session.js';
import {rodGrip,anchor,angleStep,slidePath,turnPath} from '../src/manipulation/rod.js';
import {approach} from '../src/manipulation/approach.js';
import {axes,clusters,span,intervals} from '../src/geometry/layout.js';
import {chooseSnap,snapCost} from '../src/manipulation/snap.js';
import {createPairSolver} from '../src/geometry/pairSolver.js';
import {onSurface,supportExit} from '../src/geometry/support.js';
import {depth,linearHit} from '../src/geometry/convex.js';

const table={x:220,y:180,w:440,h:360,r:20};
const rulers=[
 {id:'long',type:'ruler',w:204,h:26,x:200,y:90,angle:0},
 {id:'short',type:'ruler',w:164,h:18,x:230,y:160,angle:0}
];
const rect=p=>[[anchor(p,0,-1),anchor(p,1,-1),anchor(p,1,1),anchor(p,0,1)]];
const {pairGap,pairSweep}=createPairSolver(rect);
const near=(a,b,t=1e-5)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
const grip={end:.2,slop:3.5,turnStart:9,ratio:1.25};
const clear=items=>items.every(p=>onSurface(p,table))&&pairGap(...items).gap>=-1e-6;

// The second ruler is fixed. The same session can commit and undo either
// a translation or a swept turn without knowing the shape of the object.
function rulerScene(){
 return {make:()=>rulers,validate(items){assert.ok(clear(items));return items},
  evaluate:items=>({valid:clear(items)}),
  drag([first,other],id,point){
   if(id!==first.id)return null;
   const {hit,pivot,decide,beyondSlop}=rodGrip(first,point,null,grip);
   const from=anchor(first,hit.u,hit.v);
   let kind='pending',previous=from,held=first;
   return {beyondSlop,move(x,y){
    if(kind==='pending')kind=decide(x-first.x,y-first.y);
    const to={x:from.x+x-first.x,y:from.y+y-first.y};
    const path=kind==='turn'?turnPath(held,pivot,angleStep(pivot,previous,to,10)):
     slidePath(held,previous,kind==='pending'?previous:to);
    const result=approach(path,(at,length)=>{
     const h=pairSweep(at,length,other);
     return h?{...h,pose:at(h.t),blocked:other.id}:{blocked:null};
    },{resistance:.55,brake:18});
    held=result.pose;
    if(kind!=='pending')previous=to;
    const items=[held,other];
    return {items,valid:clear(items),effect:{kind,blocked:result.blocked}};
   }};
  }};
}

test('直尺 · 抓尺身平推，长尺在窄尺的上沿停住，反推一格立即脱离，撤销复原',()=>{
 for(const n of [1,10,100]){
  const s=new PlaySession(rulerScene()),before=s.items;
  assert.ok(s.begin('long',174,90));
  for(let k=1;k<=n;k++)s.move(174,90+160*k/n);
  assert.equal(s.hand.view.effect.kind,'push');
  assert.ok(s.hand.view.effect.blocked);
  near(s.items[0].x,200);near(s.items[0].y,138);
  near(pairGap(...s.items).gap,0);
  s.move(174,249);near(s.items[0].y,137);
  assert.ok(s.end()&&s.steps===1&&s.undo());
  assert.equal(s.items,before);
 }
});
test('直尺 · 手拨尺端绕另一端转，扫掠在首次触及短尺时停住，弧中不能穿透',()=>{
 const s=new PlaySession(rulerScene()),before=s.items;
 assert.ok(s.begin('long',302,90));
 assert.equal(s.move(302,104).effect.kind,'turn');
 const v=s.move(98,294),p=v.items[0];
 assert.ok(v.valid&&v.effect.kind==='turn'&&v.effect.blocked);
 assert.ok(p.angle>10&&p.angle<30);
 near(anchor(p,0).x,98);near(anchor(p,0).y,90);
 near(pairGap(...v.items).gap,0);
 assert.ok(s.end()&&s.undo());assert.equal(s.items,before);
});
test('直尺 · 真实矩形贴纸相切不覆盖，连续平移检测禁区，越桌沿只按重心失去支撑',()=>{
 const a=rulers[0],paper={x:352,y:90,w:100,h:40};
 near(depth(rect(a),paper),0);near(depth(rect({...a,x:202}),paper),2);
 const stop=linearHit(rect(a),300,0,{block:{...paper,x:392}});
 near(stop.t,40/300);assert.equal(stop.blocked,'block');
 const path=slidePath(a,a,{x:500,y:90});
 assert.ok(onSurface(path.at(200),table)&&!onSurface(anchor(path.at(200),1),table));
 near(supportExit(t=>path.at(t*path.length),path.length,table),.8);
});
test('直尺 · 长短不一时以左端为基准，复用投影、分组、候选评分及释放范围',()=>{
 const [a,b]=rulers,raw={...b,x:185,y:132,angle:3};
 const {along,across}=axes(a.angle),end=p=>along(anchor(p,0));
 const left={...raw,x:end(a)+b.w/2,y:130,angle:0};
 const limits={snapDistance:15,snapAngle:7,snapSide:10};
 const choices=[left,{...left,x:a.x}].map((pose,i)=>({key:String(i),pose,priority:0,score:snapCost(raw,pose,limits)}));
 const chosen=chooseSnap(choices).pose;
 const [group]=clusters([a,chosen],60);
 assert.equal(group.length,2);
 near(span(group.map(end)),0);near(span(group.map(along)),20);
 near(intervals(group,across)[0],40);
 assert.ok(clear(group));
 assert.equal(snapCost({...raw,y:148},left,limits),Infinity);
});
