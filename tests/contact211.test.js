import test from 'node:test';
import assert from 'node:assert/strict';
import {pencilContact} from '../src/drawing/contact.js';
import {outline} from '../src/drawing/footprint.js';
import {pairSweep} from '../src/drawing/pairs.js';
import {anchor,turnPath} from '../src/manipulation/rod.js';

const pen=(x,y,angle=0)=>({x,y,w:228,h:32,angle});
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,a+' vs '+b);

// Check the visible rim independently of the supporting-face projection.
function rimDistance(point,pose){
  const polygon=outline(pose);
  let best=Infinity,u=polygon.at(-1);
  for(const v of polygon){
    const x=point.x-u.x,y=point.y-u.y,dx=v.x-u.x,dy=v.y-u.y;
    const t=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,Math.hypot(x-t*dx,y-t*dy));
    u=v;
  }
  return best;
}
function check(at,travel,b){
  const hit=pairSweep(at,travel,b);
  assert.ok(hit);
  const a=at(hit.t),result=pencilContact(a,b,hit.normal);
  const {point,force,lever}=result;
  near(rimDistance(point,a),0);
  near(rimDistance(point,b),0);
  near(Math.hypot(force.x,force.y),1);
  near(force.x,-hit.normal.x);near(force.y,-hit.normal.y);
  const moment=(point.x-b.x)*force.y-(point.y-b.y)*force.x;
  near(lever,Math.max(-1,Math.min(1,moment/(b.w/2))));
  return result;
}
function down(offset,angle=90,rotation=0){
  const theta=rotation*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  const at=t=>pen(450+offset*c-(180*t-136)*s,390+offset*s+(180*t-136)*c,angle+rotation);
  return check(at,180,pen(450,390,rotation));
}

test('S2.1.1 接触 · 正中下压力臂为零，左右偏移 42 格产生相反等量转矩',()=>{
  for(const offset of [0,42,-42]){
    const p=down(offset);
    assert.equal(p.flat,false);
    near(p.point.x,450+offset);near(p.point.y,390-25.6*32/55.8);
    near(p.force.x,0);near(p.force.y,1);
    near(p.lever,offset/114);
  }
});

test('S2.1.1 接触 · 偏移 78 格时，木锥斜面与橡皮端金属箍产生不同的法向和力臂',()=>{
  const right=down(78),left=down(-78);
  assert.ok(right.point.x<528&&right.force.x<-.25&&right.force.y>.96);
  near(right.lever,.62916029);
  near(left.force.x,0);near(left.force.y,1);
  near(left.lever,-.68339307);
});

test('S2.1.1 接触 · 旋转整副布局不改变力臂，笔尖与橡皮都按实际接触面计算',()=>{
  for(const angle of [90,-90,72,117]){
    const p=down(35,angle);
    for(const rotation of [90,180,-90,32,-155]){
      const r=down(35,angle,rotation);
      assert.equal(r.flat,false);
      near(r.lever,p.lever);
    }
  }
});

test('S2.1.1 接触 · 平行宽面相推保护同向与反向笔杆，单端擦碰仍能转动',()=>{
  for(const angle of [0,180]){
    for(const offset of [0,42,-78]){
      const c=down(offset,angle);
      assert.ok(c.flat);
    }
    assert.ok(!down(160,angle).flat);
  }
  // Aligned ferrules touch on a real ridge away from either centre.
  const c=down(0,0);
  near(c.point.y,374);
  assert.ok(c.point.x<390);
});

test('S2.1.1 接触 · 拨动两端分别命中笔杆与橡皮，旋转接触点落在双笔外边界',()=>{
  const start=pen(338,191),b=pen(442,262);
  for(const pivot of [0,1]){
    const path=turnPath(start,anchor(start,pivot),pivot?-Math.PI:Math.PI);
    const c=check(t=>path.at(t*path.length),path.length,b);
    assert.ok(!c.flat&&c.lever<0);
    if(pivot)assert.ok(c.point.x<331&&c.force.x>.3);
    else assert.ok(c.point.x>390&&c.point.x<400);
  }
});

test('S2.1.1 接触 · 长边在旋转首撞的微小角差下仍使用同一接触面',()=>{
  const a=pen(65.8196562115675,6.033085142424625,-118.66567288744022);
  const b=pen(143.23633103859558,-97.79328678265964,125.70000000001164);
  const c=pencilContact(a,b,{x:-.877433713565589,y:.4796979031625008});
  near(rimDistance(c.point,a),0);near(rimDistance(c.point,b),0);
  near(c.lever,-.427637);
});
