import test from 'node:test';
import assert from 'node:assert/strict';
import {worktop,supported,exitFraction,retrieve} from '../src/drawing/surface.js';
import {outline,inspect} from '../src/drawing/footprint.js';
import {pairGap} from '../src/drawing/pairs.js';
import {turnPath,anchor} from '../src/manipulation/rod.js';

const pencil=(x,y,angle=0,id='red')=>({id,type:'pencil',model:'coral',x,y,z:0,angle,w:228,h:32});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y);
const line=(x,y,dx,dy,s)=>exitFraction(t=>({x:x+t*dx,y:y+t*dy}),Math.hypot(dx,dy),s);
const layout={surface:worktop,block:{x:719,y:222,w:132,h:82},paper:{x:450,y:255,w:300,h:216}};

test('S2.1.1 桌面 · 以中心承托，笔尖和橡皮都可以伸出台面，圆角外无支撑',()=>{
  assert.deepEqual(worktop,{x:450,y:255,w:900,h:510,r:39});
  for(const x of [0,900])for(const a of [0,90,180,-65])assert.ok(supported(pencil(x,250,a)));
  assert.ok(!supported(pencil(-.001,250)));
  assert.ok(!supported(pencil(900.001,250)));
  const edge=39-39/Math.SQRT2;
  for(const x of [edge,900-edge])for(const y of [edge,510-edge])assert.ok(supported({x,y}));
  assert.ok(!supported(pencil(10,10)));
  assert.ok(!supported(pencil(890,500)));
  assert.ok(supported({x:10,y:10},{x:15,y:15,w:10,h:10,r:0}));
});

test('S2.1.1 桌面 · 高速越界精确停在桌沿，沿边平移不掉落，贴边反向能横穿全桌',()=>{
  near(line(100,200,3000,0),800/3000);
  near(line(100,200,0,-1000),.2);
  near(line(900,100,-901,0),900/901);
  near(line(0,100,901,0),900/901);
  assert.equal(line(900,100,5,0),0);
  assert.equal(line(901,100,-5,0),0);
  assert.equal(line(900,100,0,300),null);
  assert.equal(line(450,255,450,0),null);
  assert.equal(line(0,255,0,0),null);
  near(line(200,200,-200,-200),(200-39+39/Math.SQRT2)/200);
});

test('S2.1.1 桌面 · 两端都在桌上的 270° 圆弧，左右镜像均命中第一次越界',()=>{
  for(const side of [-1,1]){
    const p=pencil(450+side*350,255,90);
    const arc=turnPath(p,anchor(p,0),-side*1.5*Math.PI);
    const at=t=>arc.at(t*arc.length);
    assert.ok(supported(at(0))&&supported(at(1)));
    const t=exitFraction(at,arc.length,worktop,true);
    near(t,Math.asin(100/114)/(1.5*Math.PI));
    near(at(t).x,side>0?900:0);
    assert.ok(!supported(at(t+.0001)));
  }
});

test('S2.1.1 桌面 · 端头旋转正好擦边不掉，向外偏移千分之一格则掉落',()=>{
  for(const x of [785.999,786,786.001]){
    const p=pencil(x,255,90);
    const arc=turnPath(p,anchor(p,0),-1.5*Math.PI);
    const at=t=>arc.at(t*arc.length);
    const t=exitFraction(at,arc.length,worktop,true);
    if(x>786){assert.ok(t>0&&t<.34);near(at(t).x,900)}
    else assert.equal(t,null);
  }
});

test('S2.1.1 拾回 · 从掉落处就近收回整笔，保留姿态、次序，不动其他笔或原记录',()=>{
  const out=Object.freeze({...pencil(-55,255),parked:true});
  const aside=Object.freeze({...pencil(114,255,0,'blue'),parked:true});
  const items=Object.freeze([aside,out]);
  const next=retrieve(items,out.id,layout);
  assert.notEqual(next,items);
  assert.deepEqual(next[0],aside);
  assert.deepEqual(next[1],pencil(114,255));
  assert.ok(out.parked&&out.x===-55);
  for(const angle of [-45,0,90,135,180]){
    const result=retrieve([{...pencil(0,0,angle),parked:true}],'red',layout);
    assert.equal(result[0].angle,angle);
    assert.ok(outline(result[0]).every(p=>supported(p)));
    assert.ok(inspect(result[0],layout).valid);
  }
});

test('S2.1.1 拾回 · 躲开卷笔刀和已在桌上的笔，纸面允许压住',()=>{
  const out={...pencil(900,222),parked:true};
  const first=retrieve([out],out.id,layout)[0];
  near(first.x,786);near(Math.abs(first.y-222),57);
  const second=retrieve([first,{...out,id:'gold'}],'gold',layout);
  assert.deepEqual(second[0],first);
  assert.ok(second.every(p=>!p.parked&&inspect(p,layout).valid&&outline(p).every(v=>supported(v))));
  assert.ok(pairGap(...second).gap>=-1e-6);
  const onSheet=retrieve([{...pencil(450,255),parked:true}],'red',layout);
  assert.ok(inspect(onSheet[0],layout).pressed);
});

test('S2.1.1 拾回 · 小桌只容纳中心时仍可取回，完全没有合法空位则返回空',()=>{
  const surface={x:50,y:50,w:80,h:80,r:10};
  const out={...pencil(400,50),parked:true};
  const placed=retrieve([out],out.id,{surface});
  assert.ok(supported(placed[0],surface));
  assert.ok(!outline(placed[0]).every(p=>supported(p,surface)));
  assert.equal(retrieve([out],out.id,{surface,block:{x:50,y:50,w:500,h:500}}),null);
  assert.equal(retrieve(placed,out.id,{surface}),null);
  assert.equal(retrieve([out],'unknown',{surface}),null);
});
