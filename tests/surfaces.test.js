import test from 'node:test';
import assert from 'node:assert/strict';
import {shelf} from '../src/shelf/definition.js';
import {bookBox,penetration} from '../src/reading/physicsShape.js';
import {bounds,centerBounds,placement,pushSurface,checkSurface,canLift} from '../src/reading/surfaces.js';

const fresh=()=>shelf.make().map(a=>({...a,zone:'shelf'}));
const desk=(x=450,y=710,angle=90)=>({zone:'desk',x,y,angle});
const rack=(x,y=218,angle=0)=>({zone:'shelf',x,y,angle});
const id=i=>'book'+i;
const by=(items,i)=>items.find(a=>a.id===id(i));
const sorted=items=>items.slice().sort((a,b)=>a.id.localeCompare(b.id));
const freeze=items=>Object.freeze(items.map(a=>Object.freeze(a)));
function valid(items){
  const result=checkSurface(items);
  assert.ok(result.valid,result.reason);
  for(const [i,b] of items.entries()){
    const area=bounds[b.zone],box=bookBox(b);
    assert.ok(box.left>=area.left-1e-5&&box.right<=area.right+1e-5);
    assert.ok(b.y-b.h/2>=area.top-1e-5&&b.y+b.h/2<=area.bottom+1e-5);
    assert.ok(b.z>=area.floor-1e-5&&box.top<=area.ceiling+1e-5);
    for(let j=0;j<i;j++){
      const a=items[j];
      if(a.zone===b.zone&&Math.abs(a.y-b.y)<(a.h+b.h)/2-1e-5)
        assert.ok(penetration(a,b)<1e-5,a.id+' 穿过 '+b.id);
    }
  }
}
function place(items,i,pose){
  const r=placement(freeze(items),id(i),pose);
  assert.ok(r.valid,r.reason);
  assert.deepEqual(r.target,by(r.items,i));
  valid(r.items);
  return r.items;
}
function denied(items,i,pose){
  const r=placement(freeze(items),id(i),pose);
  assert.equal(r.valid,false);
  assert.ok(r.reason);
  assert.deepEqual(r.items,items);
}
function pile(n){
  let items=fresh();
  for(let i=0;i<n;i++)items=place(items,i,desk());
  return items;
}
test('跨面搬运七本，在桌上逐层堆放，逆序拿回原始架位',()=>{
  const initial=fresh();
  let items=initial,z=-72;
  for(let i=0;i<7;i++){
    items=place(items,i,desk(450,710,i%2===0?90:-90));
    const a=by(items,i);
    assert.equal(a.z,z);
    assert.equal(a.support,i?id(i-1):null);
    assert.equal(a.angle,i%2===0?90:-90);
    assert.ok(canLift(items,id(i)));
    if(i)assert.ok(!canLift(items,id(i-1)));
    z+=a.w;
  }
  assert.equal(z,544);
  for(let i=6;i>=0;i--){
    const b=initial[i];
    items=place(items,i,rack(b.x,b.y));
    if(i)assert.ok(canLift(items,id(i-1)));
  }
  assert.deepEqual(items,initial);
});
test('桌面两摞可独立挪动，也可从任意层带动整摞推至相邻书堆',()=>{
  let items=fresh();
  for(let i=0;i<7;i++)items=place(items,i,desk(i<4?240:665));
  const engine=pushSurface(freeze(items),id(2));
  const first=engine.move(277,709);
  valid(first.items);
  assert.deepEqual(first.items.map(a=>a.x),[277,277,277,277,665,665,665]);
  assert.equal(first.carried.length,4);
  const atWall=engine.move(1900,709);
  valid(atWall.items);
  assert.ok(atWall.contacts.some(c=>c.b==='wall'));
  assert.ok(atWall.contacts.some(c=>c.b!=='wall'));
  assert.equal(Math.max(...atWall.items.map(a=>bookBox(a).right)),880);
  assert.ok(by(atWall.items,5).x>665);
  const pulled=engine.move(1850,709);
  valid(pulled.items);
  assert.equal(by(pulled.items,2).x,by(atWall.items,2).x-50);
  assert.equal(by(pulled.items,6).x,by(atWall.items,6).x);
  assert.deepEqual(first.items.map(a=>a.x),[277,277,277,277,665,665,665]);
});
test('推动顶层带走底层，桌沿以最宽一册为准，书架原位不受影响',()=>{
  const start=pile(3),engine=pushSurface(freeze(start),id(2));
  const v=engine.move(-300,1700);
  valid(v.items);
  assert.equal(by(v.items,0).x,20+338/2);
  assert.equal(by(v.items,0).y,895);
  assert.deepEqual(v.items.slice(3),start.slice(3));
  assert.deepEqual(v.items.map(a=>a.z),start.map(a=>a.z));
  assert.deepEqual(v.items.map(a=>a.angle),start.map(a=>a.angle));
  assert.ok(!engine.move(NaN,1).valid);
});
test('从实际重叠和高度恢复支撑，忽略过期、缺失或循环的支撑编号',()=>{
  const source=pile(3);
  const stale=source.map((a,i)=>({...a,support:i===0?id(0):i===1?'missing':null})).reverse();
  assert.ok(checkSurface(stale).valid);
  assert.ok(!canLift(stale,id(0))&&!canLift(stale,id(1))&&canLift(stale,id(2)));
  denied(stale,0,rack(141));
  denied(stale,1,desk(680,855));
  const moved=pushSurface(stale,id(1)).move(400,710);
  assert.deepEqual(sorted(moved.items).slice(0,3).map(a=>a.support),[null,id(0),id(1)]);
  assert.deepEqual(sorted(moved.items).slice(0,3).map(a=>a.x),[400,400,400]);
  const restored=place(stale,2,rack(346));
  assert.equal(by(restored,1).support,id(0));
  assert.equal(by(restored,2).support,null);
});
test('近中心吸附，保留稳定的错位摆法，半搭和越界均回退',()=>{
  const first=pile(1);
  const centered=place(first,1,desk(488,740,0));
  assert.deepEqual([by(centered,1).x,by(centered,1).y,by(centered,1).angle],[450,710,90]);
  const off=place(first,1,desk(541,710));
  assert.equal(by(off,1).x,541);
  assert.equal(by(off,1).z,12);
  denied(first,1,desk(600,710));
  denied(first,1,desk(450,812));
  denied(first,1,desk(170,722));
  denied(first,1,desk(450,570));
  denied(first,1,desk(450,900));
  denied(first,1,desk(Infinity,724));
  denied(first,1,{...desk(),zone:'other'});
});
test('同排前后独立，接触边不误判成叠放或上层遮压',()=>{
  let items=fresh();
  items=place(items,0,desk(220,625));
  items=place(items,1,desk(540,625));
  items=place(items,2,desk(540,625));
  items=place(items,3,desk(220,805));
  assert.ok(canLift(items,id(0)));
  assert.equal(by(items,3).z,-72);
  assert.equal(by(items,1).z,-72);
  assert.equal(by(items,2).z,20);
  valid(pushSurface(items,id(3)).move(400,850).items);
});
test('架面四本合厚 352 可平叠，越过 355 的第四本或第五本不允许',()=>{
  // Use different natural thicknesses so height, not book count, decides.
  const source=pile(7);
  let items=source;
  for(const i of [6,5,4])items=place(items,i,rack(450,218,90));
  assert.equal(bookBox(by(items,4)).top,256);
  // 84 + 90 + 82 + 96 = 352 fits. A fifth volume would exceed the shelf.
  items=place(items,3,rack(450,218,-90));
  assert.equal(bookBox(by(items,3)).top,352);
  denied(items,2,rack(450,218,90));
  const push=pushSurface(items,id(3)).move(910,354);
  valid(push.items);
  assert.equal(Math.max(...push.items.filter(a=>a.zone==='shelf').map(a=>bookBox(a).right)),872);
  assert.deepEqual(push.items.filter(a=>a.zone==='desk'),items.filter(a=>a.zone==='desk'));
  let also=fresh().slice(0,4).map(a=>({...a,...desk(),z:0}));
  let z=-72;
  // Place the heaviest fourth volume on top last.
  also=also.reverse().map(a=>{const p={...a,z};z+=a.w;return p});
  for(const i of [0,1,2])also=place(also,i,rack(400,218,90));
  denied(also,3,rack(400,218,90));
});
test('轴向书与斜书使用实际旋转轮廓，不把外包矩形当作实心',()=>{
  const [a,b]=fresh();
  const leaning={...a,x:290,angle:31};
  const horizontal={...b,x:550,angle:90};
  assert.ok(bookBox(leaning).right>bookBox(horizontal).left);
  assert.ok(penetration(leaning,horizontal)<0);
  valid([leaning,horizontal]);
  const pressed={...horizontal,x:445};
  assert.ok(penetration(leaning,pressed)>0);
  assert.ok(!checkSurface([leaning,pressed]).valid);
  const source=[leaning,{...b,...desk(),z:-72}];
  denied(source,1,rack(445,218,90));
  valid(place(source,1,rack(550,218,90)));
});
test('浮空、漏底、非横放、穿插、重复 ID、无效坐标校验与极小物理误差',()=>{
  const [a,b]=pile(2);
  for(const broken of [
    [{...a,z:-73}],[{...a,z:-68}],[{...a,angle:0}],[{...a,angle:NaN}],
    [a,{...b,z:b.z+.2}],[a,{...b,z:b.z-1}],[a,{...b,id:a.id}],[a,{...b,x:Infinity}],
    [a,{...b,x:609}],[{...a,y:611}]
  ])assert.ok(!checkSurface(broken).valid);
  const lower={...a,...rack(450,218,90),z:0};
  const upper={...b,...rack(450,218,90),z:a.w-.03};
  assert.ok(checkSurface([upper,lower]).valid);
  assert.ok(!checkSurface([lower,{...upper,z:a.w-1}]).valid);
  assert.ok(!canLift([a,b],'unknown'));
  denied([a,b],6,desk());
});
test('旋转后的中心活动范围与桌面边沿、书架高度一致',()=>{
  const [a]=fresh();
  assert.deepEqual(centerBounds(a,'desk',90),{left:171,right:729,top:625,bottom:895});
  assert.deepEqual(centerBounds(a,'desk'),centerBounds(a,'desk',90));
  assert.deepEqual(centerBounds(a,'shelf',0),{left:70,right:830,top:208,bottom:370});
  const ext=centerBounds(a,'shelf',-31);
  assert.equal(ext.left,28+bookBox({...a,angle:31}).halfX);
  assert.equal(ext.right,872-bookBox({...a,angle:31}).halfX);
});
test('七册从桌面转为架面两摞，物理沉降后支撑可复原并再次拆摞',async()=>{
  const {initPhysics,simulate,checkStability}=await import('../src/reading/physics.js');
  await initPhysics();
  let items=pile(7);
  for(let i=6;i>=0;i--)items=place(items,i,rack(i>2?249:652,218,i%2?-90:90));
  const released=simulate(items,{}, {type:'drop',id:id(3),power:.2});
  assert.ok(released.settled);
  items=released.items;
  assert.ok(checkStability(items).valid);
  assert.ok(checkSurface(items).valid);
  for(let i=0;i<7;i++)assert.equal(canLift(items,id(i)),i===0||i===3);
  // A physics frame does not need to carry the previous support ids.
  const pushed=pushSurface(items.map(a=>({...a,support:null})),id(6)).move(320,240);
  assert.ok(pushed.valid);
  assert.equal(pushed.carried.length,4);
  for(let i=0;i<7;i++)items=place(items,i,desk(i>2?245:650));
  assert.deepEqual(items.map(a=>a.zone),Array(7).fill('desk'));
  assert.deepEqual(items.map(a=>a.z),[-72,12,104,-72,24,106,196]);
});
test('两摞同桌连续斜推与转向，边沿不漏出，层高与支撑不漂移',()=>{
  let items=fresh();
  for(let i=0;i<7;i++)items=place(items,i,desk(i>2?245:650,i>2?652:836));
  const source=freeze(items),push=pushSurface(source,id(6));
  for(let n=0;n<80;n++){
    const v=push.move(450+540*Math.sin(n*.32),780+255*Math.cos(n*.49));
    assert.ok(v.valid,v.reason);
    valid(v.items);
    for(const a of v.items){
      const prior=source.find(b=>b.id===a.id);
      assert.equal(a.z,prior.z);assert.equal(a.support,prior.support);
      if(a.support){
        const b=v.items.find(o=>o.id===a.support);
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6);
      }
    }
  }
});

