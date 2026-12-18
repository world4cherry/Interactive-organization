import assert from 'node:assert/strict';
import test from 'node:test';
import {shelf} from '../src/shelf/definition.js';
import {initPhysics,simulate,bookBox,penetration,checkStability} from '../src/reading/physics.js';

await Promise.all([initPhysics(),initPhysics()]);
const row=shelf.make().map(a=>({...a,zone:'shelf'}));
const open=row.filter(a=>a.index!==3);
const single=[{...row[3],x:200}];
const pair=[...single,{...row[4],x:423}];
const tip=(id,power,side=1)=>({type:'tip',id,power,side});
const find=(r,id)=>r.items.find(a=>a.id===id);
function verify(result,params={}){
  assert.equal(result.settled,true);
  assert.deepEqual(checkStability(result.items,params),{valid:true});
  assert.equal(result.frames[0].t,0);
  assert.equal(result.frames.at(-1).t,result.duration);
  assert.deepEqual(result.frames.at(-1).items,result.items);
  let prev=-1;
  for(const {t,items} of result.frames){
    assert.ok(t>prev);
    prev=t;
    for(const [i,p] of items.entries()){
      const box=bookBox(p);
      assert.ok(box.left>=27.9&&box.right<=872.1&&p.z>=-.1&&box.top<=355.1);
      assert.ok(Math.abs(p.angle)<=90);
      for(let j=0;j<i;j++)assert.ok(penetration(p,items[j])<.1);
    }
  }
}

test('S1.3 刚体 · 直立静置无触发，禁推时无角度漂移，深度与外形不变',()=>{
  const initial=structuredClone(row);
  for(const result of [simulate(row),simulate(row,{allowFall:false},tip('book0',1))]){
    verify(result);
    assert.equal(result.duration,0);
    assert.deepEqual(result.items,initial);
    assert.deepEqual(result.contacts,[]);
  }
  const moved=simulate(row,{},tip('book0',1));
  verify(moved);
  for(const [i,p] of moved.items.entries()){
    for(const k of ['id','w','h','depth','y','zone','model'])assert.equal(p[k],row[i][k]);
  }
  assert.deepEqual(row,initial);
});

test('S1.3 刚体 · 抽走第四本，轻晃后扶正，稍强则靠住下一本。移去支点才倒平',()=>{
  const light=simulate(open,{},tip('book2',.18));
  verify(light);
  assert.ok(Math.max(...light.frames.map(f=>find(f,'book2').angle))>5);
  assert.equal(find(light,'book2').angle,0);
  const supported=simulate(open,{},tip('book2',.26));
  verify(supported);
  const a=find(supported,'book2'),b=find(supported,'book4');
  assert.ok(a.angle>18&&a.angle<27);
  assert.ok(Math.abs(penetration(a,b))<.1);
  assert.ok(supported.contacts.some(c=>c.a===a.id&&c.b===b.id));
  assert.deepEqual(simulate(supported.items).items,supported.items);
  const removed=supported.items.filter(p=>p.index<3);
  assert.equal(checkStability(removed).valid,false);
  const fallen=simulate(removed,{}, {type:'release'});
  verify(fallen);
  assert.equal(find(fallen,'book2').angle,90);
  assert.equal(find(fallen,'book2').z,0);
  assert.deepEqual(simulate(fallen.items).items,fallen.items);
});

test('S1.3 刚体 · 强推密排按接触依次传力，关闭传播时其他书保持原位',()=>{
  const event=tip('book0',.95);
  const hit=simulate(row,{},event);
  verify(hit);
  const contacts=hit.contacts.filter(c=>c.a.startsWith('book')&&c.b.startsWith('book'));
  assert.ok(contacts.length>=3);
  for(let i=0;i<3;i++){
    assert.equal(contacts[i].a,'book'+i);
    assert.equal(contacts[i].b,'book'+(i+1));
    if(i)assert.ok(contacts[i].t>contacts[i-1].t);
  }
  const local=simulate(row,{chain:false},event);
  verify(local);
  assert.deepEqual(local.items.slice(1),row.slice(1));
  assert.ok(hit.items[1].x>local.items[1].x);
  assert.deepEqual(simulate(row,{},event),hit);
});

test('S1.3 刚体 · 两书连锁倒下，失去地面接触后从封面受支撑，镜像方向一致',()=>{
  const r=simulate(pair,{},tip('book3',.65));
  verify(r);
  assert.equal(r.items[1].angle,90);
  assert.ok(r.items[0].angle>50&&r.items[0].angle<85);
  assert.ok(Math.abs(penetration(...r.items))<.1);
  const mirror=pair.map(p=>({...p,x:900-p.x}));
  const left=simulate(mirror,{},tip('book3',.65,-1));
  verify(left);
  assert.equal(left.items[1].angle,-90);
  assert.ok(left.items[0].angle<-50);
});

test('S1.3 刚体 · 横书下落和沿架面滑动，2 到 4 层横叠不压穿，超高叠放拒绝',()=>{
  const flat={...row[0],x:450,angle:90,z:130};
  const drop=simulate([flat],{},{type:'drop',id:flat.id,power:.45});
  verify(drop);
  assert.equal(drop.items[0].z,0);
  assert.ok(drop.contacts.some(c=>[c.a,c.b].includes('floor')));
  const slide=simulate(drop.items,{},{type:'push',id:flat.id,side:-1,power:.65});
  verify(slide);
  assert.ok(slide.items[0].x<400);
  let z=0;
  const stack=[4,0,6,2,1].map(i=>{
    const p={...row[i],x:450,z,angle:90};z+=p.w;return p;
  });
  for(const n of [2,3,4]){
    const resting=stack.slice(0,n);
    const result=simulate(resting);
    verify(result);
    assert.deepEqual(result.items,resting);
  }
  assert.equal(checkStability(stack).valid,false);
});

test('S1.3 刚体 · 存档不能伪造悬空、倚靠、交叉或越界角度',()=>{
  const unstable={...single[0],angle:23};
  const high={...unstable,z:6};
  for(const items of [
    null,[{}],[high],[unstable],[{...unstable,x:35}],
    [single[0],{...row[0],x:206}],[{...single[0],x:NaN}],
    [{...row[0],angle:90.2}],[{...row[0],zone:'desk'}]
  ])assert.equal(checkStability(items).valid,false);
  assert.deepEqual(checkStability([]),{valid:true});
});

test('S1.3 刚体 · 低重力强推不翻面，正反两端极限参数的停稳结果可重验',()=>{
  for(const params of [{gravity:2,friction:.15,damping:.2},{gravity:20,friction:1.2,damping:6}]){
    for(const items of [single,pair,open]){
      const event=tip(items.length===6?'book2':'book3',1);
      verify(simulate(items,params,event),params);
    }
  }
});
