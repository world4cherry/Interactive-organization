import test from 'node:test';
import assert from 'node:assert/strict';
import {pairGap,pairSweep} from '../src/drawing/pairs.js';
import {anchor,turnPath} from '../src/manipulation/rod.js';

const pencil=(x,y,angle=0)=>({x,y,w:228,h:32,angle});
const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<=tolerance,a+' vs '+b);
const shift=(a,dx,dy)=>({...a,x:a.x+dx,y:a.y+dy});
const slide=(a,dx,dy,b)=>pairSweep(t=>shift(a,t*dx,t*dy),Math.hypot(dx,dy),b);
function rotated(p,angle){
  const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
  return {...p,x:450+c*p.x-s*p.y,y:250+s*p.x+c*p.y,angle:p.angle+angle};
}

test('S2.1 双笔 · 并排笔杆接触，推进方向垂直于笔，平移和反向均自由',()=>{
  for(const angle of [0,19,73,90,-160,310]){
    const n=angle*Math.PI/180,dx=-Math.sin(n),dy=Math.cos(n);
    const a=rotated(pencil(0,-20),angle),b=rotated(pencil(0,20),angle);
    const hit=slide(a,dx*32,dy*32,b);
    near(hit.t,.25);near(hit.normal.x,-dx);near(hit.normal.y,-dy);
    const p=shift(a,dx*8,dy*8);
    near(pairGap(p,b).gap,0);
    near(pairGap(shift(p,dx,dy),b).gap,-1);
    assert.equal(slide(p,dx,dy,b).t,0);
    assert.equal(slide(p,-dx,-dy,b),null);
    assert.equal(slide(p,dy*240,-dx*240,b),null);
    // Transferring the remaining normal displacement keeps contact.
    const movedB=shift(b,-hit.normal.x*24,-hit.normal.y*24);
    near(pairGap(shift(a,32*dx,32*dy),movedB).gap,0);
  }
});

test('S2.1 双笔 · 尖端和橡皮接触，两端反向放置时削木细部保留空隙',()=>{
  const a=pencil(0,0),b=pencil(228,0);
  const touch=pairGap(a,b);
  near(touch.gap,0);near(touch.normal.x,-1);near(touch.normal.y,0);
  assert.equal(slide(a,-3,0,b),null);
  assert.equal(slide(a,0,55,b),null);
  near(slide(a,200,0,b).t,0);
  assert.ok(pairGap(a,pencil(220,5,180)).gap>0);
  assert.ok(pairGap(a,pencil(220,4,180)).gap<0);
  const hit=slide(a,32,0,pencil(220,5,180));
  assert.ok(hit.t>0&&hit.t<1&&hit.normal.x<0&&hit.normal.y<0);
  near(Math.hypot(hit.normal.x,hit.normal.y),1);
  near(pairGap(shift(a,32*hit.t,0),pencil(220,5,180)).gap,0);
});

test('S2.1 双笔 · 一次跨过整个桌面，返回首个真实接触，停下后立即可反向',()=>{
  const a=pencil(-1600,-10,12);
  for(const angle of [0,24,70,90,-117,163,180]){
    const b=pencil(10,0,angle);
    const at=t=>shift(a,3200*t,20*t);
    const hit=pairSweep(at,Math.hypot(3200,20),b);
    assert.ok(hit.t>.3&&hit.t<.5);
    near(pairGap(at(hit.t),b).gap,0);
    assert.ok(hit.normal.x*3200+hit.normal.y*20<0);
    assert.ok(pairGap(at(hit.t+.000001),b).gap<0);
    assert.equal(slide(at(hit.t),-1600,-10,b),null);
  }
});

test('S2.1 双笔 · 快速侧旋越过另一支，首尾都合法仍停在中途，相切即退',()=>{
  const a=pencil(0,0),b=pencil(190,120);
  const path=turnPath(a,anchor(a,0),Math.PI);
  const at=t=>path.at(path.length*t);
  assert.ok(pairGap(a,b).gap>0&&pairGap(at(1),b).gap>0);
  const hit=pairSweep(at,path.length,b);
  assert.ok(hit.t>.1&&hit.t<.2);
  near(pairGap(at(hit.t),b).gap,0);
  assert.ok(pairGap(at(hit.t+.000001),b).gap<0);
  near(hit.normal.y,-1);
  assert.equal(pairSweep(t=>at(hit.t*(1-t)),path.length*hit.t,b),null);
  const next=t=>at(hit.t+t*.01);
  near(pairSweep(next,path.length*.01,b).t,0);
});

test('S2.1 双笔 · 固定另一支的相对坐标中，端头转动可叠加匀速推移',()=>{
  const a=pencil(0,0,140),b=pencil(-40,-170);
  const path=turnPath(a,anchor(a,0),2.1);
  const at=t=>shift(path.at(path.length*t),0,-15*t);
  const hit=pairSweep(at,path.length+15,b);
  assert.ok(hit&&hit.t>0&&hit.t<1);
  near(pairGap(at(hit.t),b).gap,0);
  assert.ok(pairGap(at(hit.t+.000001),b).gap<0);
});

test('S2.1 双笔 · 同一对象改姿态时不沿用旧缓存，进给容差不积累',()=>{
  const a=pencil(0,0),b=pencil(260,0);
  near(pairGap(a,b).gap,32);
  b.x=228;
  near(pairGap(a,b).gap,0);
  b.angle=90;
  assert.ok(pairGap(a,b).gap>90);
  b.angle=0;b.x=228-.8e-6;
  assert.equal(slide(a,.8e-6,0,b).t,0);
  assert.equal(slide(a,-1,0,b),null);
  assert.throws(()=>pairSweep(()=>a,NaN,b));
});

test('S2.1 双笔 · 旋转的橡皮角与金属凸纹相切可通过，偏入万分之一格即停',()=>{
  const radius=Math.hypot(114,15*32/55.8);
  const b=pencil(114-43*32/55.8,-radius-16);
  const at=t=>pencil(0,0,180*t),travel=116*Math.PI;
  assert.equal(pairSweep(at,travel,b),null);
  const obstacle=shift(b,0,.0001);
  const hit=pairSweep(at,travel,obstacle);
  assert.ok(hit&&hit.t>.47&&hit.t<.48);
  near(pairGap(at(hit.t),obstacle).gap,0);
});

test('S2.1 五笔 · 短行程跳过远笔，长行程沿实际先后顺序给出四个碰撞点',()=>{
  const pens=Array.from({length:5},(_,i)=>pencil(435,105+i*62));
  let samples=0;
  const path=t=>{samples++;return shift(pens[0],0,10*t)};
  for(const b of pens.slice(1))assert.equal(pairSweep(path,10,b),null);
  assert.equal(samples,4);
  const hits=pens.slice(1).reverse().map(b=>slide(pens[0],0,350,b)).sort((a,b)=>a.t-b.t);
  for(const [i,hit] of hits.entries()){
    near(hit.t*350,(i+1)*62-32);near(hit.normal.y,-1);
  }
});
