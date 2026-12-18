import test from 'node:test';
import assert from 'node:assert/strict';
import {createDrag} from '../src/motion.js';

const bounds={left:0,top:0,right:760,bottom:450};
const magnet={snap:10,release:19,align:true,even:true};
const item=(id,x,y=180,w=90,h=86)=>({id,x,y,w,h});
const rail=(xs,widths=[])=>xs.map((x,i)=>({...item('r'+i,x,170,widths[i],210),rail:true}));
const xs=frame=>frame.items.map(o=>o.x);
const held=frame=>frame.items[0];
function verify(poses,b=bounds){
  for(const a of poses){
    assert.ok(a.x-a.w/2>=b.left-1e-6&&a.x+a.w/2<=b.right+1e-6);
    assert.ok(a.y-a.h/2>=b.top-1e-6&&a.y+a.h/2<=b.bottom+1e-6);
    for(const o of poses)if(a!==o){
      const dx=Math.abs(a.x-o.x)-(a.w+o.w)/2;
      const dy=Math.abs(a.y-o.y)-(a.h+o.h)/2;
      assert.ok(dx>=-1e-6||dy>=-1e-6,'interpenetration '+JSON.stringify([a,o]));
    }
  }
}

test('TEC-01 逐个接触后才推动，顶墙时整列停住。丢弃超额行程后下一帧可立即拉离',()=>{
  const start=rail([80,240,370,480]);
  const g=createDrag(start,'r0',bounds);
  assert.deepEqual(xs(g.move(149,305)),[149,240,370,480]);
  assert.deepEqual(xs(g.move(150,374)),[150,240,370,480]);
  assert.deepEqual(xs(g.move(174,331)),[174,264,370,480]);
  assert.deepEqual(xs(g.move(219,310)),[219,309,399,489]);
  const jam=g.move(900,380);
  assert.deepEqual(xs(jam),[445,535,625,715]);
  assert.deepEqual(jam.contacts.map(c=>[c.a,c.b,c.nx,c.ny]),
    [['r0','r1',1,0],['r1','r2',1,0],['r2','r3',1,0],['r3','wall',1,0]]);
  assert.ok(jam.items.every(a=>a.y===170));
  assert.deepEqual(g.move(900,380),jam);
  const reverse=g.move(899,380);
  assert.deepEqual(xs(reverse),[444,535,625,715]);assert.equal(reverse.contacts.length,0);
});

test('TEC-01 不同宽度的书与等宽笔盒，左右两向缓推快推结果一致',()=>{
  for(const widths of [[102,74,109,63],[75,75,75,75]]){
    const start=rail([70,237,377,550],widths);
    for(const k of [0,3]){
      const d=k===0?1:-1,p=start[k];
      const slow=createDrag(start,p.id,bounds,magnet),fast=createDrag(start,p.id,bounds,magnet);
      let state;
      for(let i=0;i<=720;i++){
        state=slow.move(p.x+i*d,p.y);
        verify(state.items);
        for(let j=1;j<4;j++)assert.ok(state.items[j-1].x<state.items[j].x);
      }
      assert.deepEqual(state.items,fast.move(p.x+720*d,p.y).items);
      const away=slow.move(p.x+719*d,p.y);
      assert.equal(away.items[k].x,state.items[k].x-d);
    }
  }
});

test('TEC-01 二维分支推挤，最早被挡住的支路限制整组，远端未接触物件留在原位',()=>{
  const start=[item('driver',180,180,130,210),item('upper',340,115),item('lower',310,235),
    item('u2',610,100),item('l2',696,220),item('loose',310,380)];
  const g=createDrag(start,'driver',bounds),end=g.move(760,180);
  verify(end.items);
  assert.deepEqual(xs(end),[515,625,625,715,715,310]);
  assert.deepEqual(end.items.at(-1),start.at(-1));
  assert.equal(end.contacts.length,6);
});

test('TEC-01 纵向运动遇到只能横移的物体时停止，反向可脱离',()=>{
  const start=[item('glass',200,73),{...item('box',240,220),rail:true}];
  const g=createDrag(start,'glass',bounds,magnet);
  const f=g.move(200,340);
  assert.equal(held(f).y,134);assert.equal(f.contacts[0].ny,1);
  assert.equal(f.items[1].y,220);assert.equal(held(g.move(200,335)).y,129);
});

test('TEC-02 邻边吸附只在靠近时触发，能继续推动，反向拉出阈值后释放',()=>{
  const start=rail([120,320]);
  const g=createDrag(start,'r0',bounds,magnet);
  assert.equal(held(g.move(219,190)).x,219);
  const snap=g.move(220,190);
  assert.equal(held(snap).x,230);
  assert.deepEqual(snap.guides,[{axis:'x',kind:'align',value:230}]);
  for(let i=0;i<40;i++)assert.deepEqual(g.move(220,190),snap);
  assert.equal(held(g.move(211,190)).x,230);
  assert.equal(held(g.move(210,190)).x,210);
  assert.equal(held(g.move(220,190)).x,230);
  assert.deepEqual(xs(g.move(241,190)),[241,331]);
  assert.equal(held(g.move(238,190)).x,238);
});

test('TEC-02 等距可按两侧空隙取中、向尾部或头部补位。关闭后保留自由位置',()=>{
  const p={...magnet,align:false};
  const g=createDrag(rail([130,280,500,650]),'r2',bounds,p);
  let f=g.move(474,174);
  assert.deepEqual(xs(f),[130,280,465,650]);
  assert.deepEqual(f.guides,[{axis:'x',kind:'even',value:465}]);
  assert.deepEqual(xs(g.move(483,174)),[130,280,465,650]);
  assert.deepEqual(xs(g.move(485,174)),[130,280,485,650]);
  f=createDrag(rail([90,235,490]),'r2',bounds,p).move(383,170);
  assert.deepEqual(xs(f),[90,235,380]);
  f=createDrag(rail([60,310,450]),'r0',bounds,p).move(163,170);
  assert.deepEqual(xs(f),[170,310,450]);
  f=createDrag(rail([90,235,490]),'r2',bounds,{...p,even:false}).move(383,170);
  assert.deepEqual(xs(f),[90,235,383]);
});

test('TEC-02 靠近杯身的中心线对齐，关闭辅助时不吸附',()=>{
  const start=[item('a',90,75),item('b',250,220)];
  const a=createDrag(start,'a',bounds,magnet).move(246,100);
  const b=createDrag(start,'a',bounds,{...magnet,snap:0}).move(246,100);
  assert.equal(held(a).x,250);assert.equal(held(b).x,246);
});

test('TEC-01/02 邻边磁吸恰好将整排靠墙，反转一单位就可拉离，未触碰的书不跟随',()=>{
  const g=createDrag(rail([350,535,625,715]),'r0',bounds,magnet);
  const seated=g.move(440,170);
  assert.deepEqual(xs(seated),[445,535,625,715]);
  assert.deepEqual(g.move(440,170),seated);
  assert.deepEqual(xs(g.move(439,170)),[444,535,625,715]);
});

test('TEC-03 交换总是按原位置命中，失败保留原布局。连续预览没有累计重复交换',()=>{
  const start=rail([125,254,369]);
  const g=createDrag(start,'r0',bounds,magnet,'swap');
  const ok=g.move(244,175);
  assert.ok(ok.valid);assert.deepEqual(xs(ok),[254,125,369]);
  assert.deepEqual(g.move(244,175),ok);
  assert.deepEqual(xs(g.move(380,180)),[369,254,125]);
  const bad=g.move(555,170);assert.ok(!bad.valid);assert.deepEqual(bad.items,start);
  const incompatible=createDrag(rail([100,350,430],[140,50,90]),'r0',bounds,magnet,'swap');
  assert.equal(incompatible.move(350,170).valid,false);
});

test('TEC-03 预览副本、历史快照独立。无效输入无法污染后续布局',()=>{
  const start=Object.freeze(rail([100,290,425]).map(a=>Object.freeze(a)));
  const g=createDrag(start,'r0',bounds,magnet);
  const initial=g.move(100,170), f=g.move(255,170);
  const committed=structuredClone(f.items);
  f.items[1].x=0;
  assert.deepEqual(g.move(255,170).items,committed);
  assert.equal(g.move(NaN,40).valid,false);
  assert.deepEqual(g.move(255,170).items,committed);
  assert.deepEqual(initial.items,start);
});

test('TEC-01/03 边界、斜向、反向与墙角随机轨迹共 8,000 帧无越界、穿透，重复位置保持稳定',()=>{
  let seed=42;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for(const assisted of [true,false]){
    let items=Array.from({length:8},(_,i)=>item('p'+i,120+i%4*160,120+Math.floor(i/4)*185,88+random()*46,92+random()*60));
    for(let j=0;j<80;j++){
      const p=items[Math.floor(random()*8)];
      const g=createDrag(items,p.id,bounds,assisted?magnet:{});
      for(let k=0;k<50;k++){
        const x=random()*930-85,y=random()*580-65;
        const f=g.move(x,y);
        verify(f.items);assert.deepEqual(g.move(x,y),f);
        items=f.items;
      }
    }
  }
});
