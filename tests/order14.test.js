import test from 'node:test';
import assert from 'node:assert/strict';
import {shelf} from '../src/shelf/definition.js';
import {bookBox} from '../src/reading/physicsShape.js';
import {checkSurface} from '../src/reading/surfaces.js';
import {judgeOrder,orderDefaults,orderSettings} from '../src/arrange/order.js';

const editions=shelf.make();
const book=(i,pose={})=>({...editions[i],zone:'shelf',y:218,...pose});
const row=()=>editions.map((_,i)=>book(i));
function pile(indices,x,y,zone='desk'){
  let z=zone==='desk'?-72:0;
  return indices.map((i,j)=>{
    const b=book(i,{zone,x,y,z,angle:j%2?-90:90});
    z+=b.w;
    return b;
  });
}
function check(items,tidy=true,params){
  const legal=checkSurface(items);
  assert.ok(legal.valid,legal.reason);
  const snapshot=structuredClone(items),result=judgeOrder(items,params);
  assert.deepEqual(items,snapshot);
  assert.equal(result.tidy,tidy,JSON.stringify(result));
  assert.equal(result.focus,result.issues[0]?.id??null);
  assert.equal(result.groups.every(g=>g.tidy),tidy);
  assert.deepEqual(result.groups.flatMap(g=>g.ids).sort(),items.map(b=>b.id).sort());
  assert.ok(result.issues.every(i=>i.id&&i.kind&&i.reason));
  return result;
}
const kinds=r=>r.issues.map(i=>i.kind);
function pair(angle,x=300){
  const a=book(0,{angle,x});
  const b=book(1,{x:x+Math.sign(angle)*(bookBox(a).halfX+editions[1].w/2)});
  return [a,b];
}

test('S1.4 整齐 · 开局一册凸出，整排后推、整排前移或换序都能通过',()=>{
  const start=shelf.make();
  const initial=check(start,false);
  assert.equal(initial.focus,'book3');
  assert.deepEqual(kinds(initial),['front']);
  check(row());
  const shuffled=[3,0,4,6,1,2,5].map((id,i)=>book(id,{x:120+105*i,y:279}));
  check(shuffled.reverse());
});

test('S1.4 整齐 · 复现左二凸出、右侧孤立大斜书，两处都要解决',()=>{
  let x=30;
  const books=row();
  for(const b of books.slice(0,6)){b.x=x+b.w/2;x+=b.w+6}
  const right=books.at(-1);
  right.angle=29;right.x=872-bookBox(right).halfX;
  books[1].y+=65;
  const result=check(books,false);
  assert.deepEqual(result.issues.map(i=>[i.id,i.kind]),[['book1','front'],['book6','lean']]);
  assert.equal(result.groups.length,2);
  books[1].y=218;
  assert.equal(check(books,false).focus,'book6');
  right.angle=0;
  check(books);
});

test('S1.4 整齐 · 自由留白，前沿跨组校验极差，不能靠拆成单册绕过',()=>{
  const separated=[book(0,{x:100}),book(1,{x:405}),book(2,{x:760})];
  assert.equal(check(separated).groups.length,3);
  separated[0].y-=4;separated[2].y+=4;
  check(separated);
  separated[2].y+=.01;
  assert.deepEqual(kinds(check(separated,false)),['front']);
  check(separated,true,{front:9});
  separated[0].y=208;separated[1].y=239;separated[2].y=281;
  assert.deepEqual(kinds(check(separated,false)),['front','front']);
  const two=[book(0),book(1),book(5),book(6)];
  assert.equal(check(two).groups.length,2);
  two[0].y+=20;two[1].y+=20;
  assert.deepEqual(check(two,false).groups.map(g=>g.tidy),[false,true]);
});

test('S1.4 整齐 · 轻靠必须真接触倾斜方向的邻书，间隙、反向和大角度都拒绝',()=>{
  for(const sign of [-1,1]){
    check([book(0,{angle:sign*3})]);
    assert.deepEqual(kinds(check([book(0,{angle:sign*3.01})],false)),['support']);
    check(pair(sign*12));
    check(pair(sign*15));
    assert.deepEqual(kinds(check(pair(sign*15.01),false)),['lean']);
    check(pair(sign*16),true,{lean:16});
    const apart=pair(sign*9);apart[1].x+=sign;
    assert.deepEqual(kinds(check(apart,false)),['support']);
    const behind=pair(sign*8);behind[0].angle*=-1;
    assert.deepEqual(kinds(check(behind,false)),['support']);
  }
});

test('S1.4 整齐 · 同组不允许对向夹靠，分成两组时各自协调即可',()=>{
  const [a,b]=pair(10,155);
  const c=book(2,{angle:-10});
  c.x=bookBox(b).right+bookBox(c).halfX;
  assert.deepEqual(kinds(check([a,b,c],false)),['direction']);
  const d=book(5,{x:578});
  c.x=bookBox(d).right+bookBox(c).halfX;
  assert.equal(check([a,b,c,d]).groups.length,2);
});

test('S1.4 整齐 · 书脚踩在另一册上不能替代侧向支撑',()=>{
  const base=book(3,{x:405,angle:90,w:25});
  const leaning=book(0,{x:395,angle:11,z:25});
  assert.deepEqual(kinds(check([base,leaning],false)),['support']);
});

test('S1.4 整齐 · 架上立放、平放与成摞可以混排，平书也要和立书齐边',()=>{
  const mixed=[book(0),book(1),book(2),...pile([3,4,5],572,218,'shelf'),book(6,{x:810})];
  check(mixed);
  mixed[5].x+=13;
  assert.deepEqual(kinds(check(mixed,false)),['stack']);
  mixed[5].x-=13;
  for(const b of mixed.slice(3,6))b.y+=18;
  assert.deepEqual(kinds(check(mixed,false)),['front','front','front']);
});

test('S1.4 整齐 · 桌上一册或七册叠放均可，不依赖旧支撑编号、颜色顺序和封面朝向',()=>{
  check([...row().slice(0,6),...pile([6],527,721)]);
  const seven=pile([6,2,0,4,1,5,3],450,730);
  assert.equal(check(seven.reverse()).groups.length,1);
  seven[0].x+=12;
  check(seven);
  seven[0].x+=.1;
  assert.deepEqual(kinds(check(seven,false)),['stack']);
  check(seven,true,{stack:13});
  const stairs=pile([0,1,2,3],475,730);
  stairs.forEach((b,i)=>b.y+=5*i);
  assert.equal(check(stairs,false).focus,'book3');
});

test('S1.4 整齐 · 桌面每摞都要有同行或同列的邻摞，斜对角孤摞、两排中的散书拒绝',()=>{
  const left=pile([2,3],242,650),right=pile([5],658,662);
  check([...left,...right]);
  right[0].y+=.1;
  assert.ok(kinds(check([...left,...right],false)).includes('row'));
  check([...left,...right],true,{row:13});
  right[0].y=650;
  const front=pile([6],242,865);
  check([...left,...front]);
  check([...left,...front,...right,...pile([0,1,4],658,865)]);
  front[0].x=472;
  assert.equal(check([...left,...front,...right],false).focus,'book6');
  const diagonal=[...left,...pile([0,4],638,865)];
  assert.ok(kinds(check(diagonal,false)).every(k=>k==='row'));
});

test('S1.4 整齐 · 相邻两摞等高，较宽的上册跨过接缝时，以重心所在的一摞为准',()=>{
  const piles=[...pile([0],240,650),...pile([6,5],552,650)];
  check(piles);check(piles.reverse());
});

test('S1.4 整齐 · 只有六项参数，边界与无效输入不改变默认值，非法场景不能通过',()=>{
  assert.deepEqual(orderDefaults,{front:8,upright:3,lean:15,gap:40,stack:12,row:12});
  assert.deepEqual(orderSettings({extra:true,lean:NaN,front:null}),orderDefaults);
  assert.deepEqual(orderSettings({front:0,upright:42,lean:4,gap:-100,stack:60,row:99}),
    {front:2,upright:5,lean:6,gap:10,stack:30,row:30});
  const wide=[book(0),book(1,{x:285})];
  assert.equal(check(wide).groups.length,2);
  assert.equal(check(wide,true,{gap:60}).groups.length,1);
  for(const items of [[],null,[book(0,{angle:NaN})],[book(0,{x:0})],[book(0),book(0)]])
    assert.equal(judgeOrder(items).tidy,false);
  const desk=book(0,{zone:'desk',y:650,x:370,z:-72});
  assert.deepEqual(kinds(judgeOrder([desk])),['flat']);
});
