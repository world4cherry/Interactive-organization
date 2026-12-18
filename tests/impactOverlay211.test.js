import test from 'node:test';
import assert from 'node:assert/strict';
import {deskView} from '../src/drawing/stage.js';
import {impactMarkup} from '../src/drawing/impactOverlay.js';

const pose={id:'pencil1',x:442,y:262,angle:14.25,w:228,h:32};
const hit={id:pose.id,point:{x:520,y:264},force:{x:-.6,y:.8},lever:.7,
 delta:.2,total:14.25,blocked:false,origin:{...pose,x:412,y:222,angle:0}};
function projection(width,height,elevation){
 const rect={left:22,top:78,width,height};
 return {...deskView(rect,elevation),rect:()=>rect};
}

test('S2.1.1 偏转标记 · 三种视角，接触点和来力按笔轴高投影到局部 SVG',()=>{
 for(const angle of [45,69,90]){
  const stage=projection(944,666,angle);
  const html=impactMarkup(stage,pose,hit,false);
  const [x,y]=stage.xy(hit.point.x,hit.point.y,17.25);
  const [,cx,cy]=html.match(/<circle cx="([^"]+)" cy="([^"]+)"/);
  assert.ok(Math.abs(+cx-x+22)<.006&&Math.abs(+cy-y+78)<.006);
  const [,ax,ay,bx,by]=html.match(/d="M([\d.]+) ([\d.]+) L([\d.]+) ([\d.]+) M[^"]+" stroke="#bd501b"/);
  const [fx,fy]=stage.xy(hit.point.x+hit.force.x,hit.point.y+hit.force.y,17.25);
  assert.ok(Math.abs((by-ay)/(bx-ax)-(fy-y)/(fx-x))<.003);
  assert.ok(bx-ax<0&&by-ay>0);
  assert.match(html,/stroke-dasharray="3 4"/);
  assert.match(html,/>14.3°</);
 }
});

test('S2.1.1 偏转标记 · 顺逆时针、角度跨界、正碰与受阻均不夸大转角',()=>{
 const stage=projection(374,430,69);
 const turn=total=>impactMarkup(stage,{...pose,angle:total>0?-177:177},
  {...hit,total,origin:{...pose,angle:total>0?179:-179}},true);
 assert.match(turn(4),/scale\(1 1\)/);
 assert.match(turn(-4),/scale\(-1 1\)/);
 for(const html of [turn(4),turn(-4)])assert.match(html,/>4°</);
 const centered=impactMarkup(stage,pose,{...hit,origin:pose,total:0,lever:0,blocked:true},true);
 assert.match(centered,/>0°</);
 assert.doesNotMatch(centered,/scale\(|stroke-dasharray/);
 assert.match(centered,/#b73722/);
});

test('S2.1.1 偏转标记 · 窄屏靠边仍可读，坏坐标及字符串不写入标记',()=>{
 const stage=projection(374,430,45);
 for(const x of [142,758])for(const y of [46,467]){
  const html=impactMarkup(stage,{...pose,x,y},hit,true);
  const [,a,b]=html.match(/<g transform="translate\(([-\d.]+) ([-\d.]+)\)">/);
  assert.ok(+a>=26&&+a<=374-26&&+b>=58&&+b<=430-58);
  assert.doesNotMatch(html,/NaN|Infinity|undefined/);
 }
 for(const broken of [null,{...hit,point:{x:NaN,y:0}},{...hit,force:{x:0,y:0}},
   {...hit,total:'"><script/>'},{...hit,id:'other'}]){
  assert.equal(impactMarkup(stage,pose,broken,true),'');
 }
 const id='"><script/>';
 assert.doesNotMatch(impactMarkup(stage,{...pose,id},{...hit,id},true),/script/);
});
