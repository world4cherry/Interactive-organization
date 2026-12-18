import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {shelf} from '../src/shelf/definition.js';
import {arrangeView} from '../src/shelf/arrangeView.js';
import {defaultLean,leanController,leanSettings,footPivot,radians} from '../src/shelf/lean.js';
import {centreX,centreY,shelfView,paddedDistance} from '../src/shelf/projection.js';

function parked(){
 const row=shelf.make();
 Object.assign(row[3],shelf.parking);
 return row;
}
const upright=values=>Object.values(values).every(a=>Math.abs(a)<.001);
function near(a,b){assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)}

test('倾斜 · 参数按范围防护，局部调整保留其他值',()=>{
 assert.deepEqual(leanSettings({angle:-9,gap:0,delay:1300}),{enabled:true,angle:0,gap:4,delay:1200});
 assert.deepEqual(leanSettings({angle:25,gap:192,delay:-300}),{enabled:true,angle:12,gap:160,delay:0});
 assert.deepEqual(leanSettings({angle:Infinity,gap:'85',delay:NaN,enabled:'no'}),defaultLean);
 const c=leanController();
 c.setLean({gap:56});
 assert.deepEqual(c.setLean({enabled:false}),{...defaultLean,gap:56,enabled:false});
});

test('倾斜 · 抽出一册后只动两侧邻书，延时生效，扶正不改摆法',()=>{
 const c=leanController(),row=parked(),initial=structuredClone(row);
 assert.ok(upright(c.sample(0,shelf.make())));
 assert.ok(upright(c.sample(100,row)));
 assert.ok(upright(c.sample(349,row)));
 const a=c.sample(1100,row);
 near(a.book2,7);near(a.book4,-7);
 assert.deepEqual(Object.keys(a).filter(id=>a[id]),['book2','book4']);
 const held=c.sample(1500,row,{held:'book2'});
 near(held.book2,0);near(held.book4,-7);
 c.setLean({gap:150});
 assert.ok(upright(c.sample(2000,row)));
 c.setLean({gap:40,angle:4,delay:0});
 near(c.sample(2100,row,{reduced:true}).book2,4);
 c.setLean({enabled:false});
 assert.ok(upright(c.sample(2101,row)));
 assert.deepEqual(row,initial);
});

test('倾斜 · 书脚绕接触边转动，大角度也不会穿进架面',()=>{
 for(const {w} of shelf.make())for(const deg of [-12,-7,-.5,0,.5,7,12]){
  const a=deg*radians;
  const pivot=footPivot(w,a),contact=(deg<0?-1:1)*w/2;
  near(pivot.x+contact*Math.cos(a),contact);
  near(pivot.z-contact*Math.sin(a),0);
  assert.ok(pivot.z+contact*Math.sin(a)>=0);
 }
});

test('倾斜 · 连续合拢、突然反向时任意相邻上沿都不会交叉',()=>{
 const c=leanController(),row=parked().filter(b=>!b.parked);
 c.setLean({angle:12,gap:4,delay:0});
 for(let f=1;f<=280;f++){
  let x=35;
  for(const [i,b] of row.entries()){
   b.x=x+b.w/2;
   x+=b.w+(i===f%5?95:Math.round(17*Math.abs(Math.sin(f/14+i))));
  }
  const angles=c.sample(f*18,row,{reduced:f%7===0});
  for(let i=1;i<row.length;i++){
   const a=row[i-1],b=row[i];
   const u=angles[a.id]*radians,v=angles[b.id]*radians;
   const right=a.x+a.w/2+Math.max(0,a.depth*Math.sin(u));
   const left=b.x-b.w/2+Math.min(0,b.depth*Math.sin(v));
   assert.ok(right<=left+1e-6);
  }
 }
});

test('倾斜 · 放回原空隙时逐步扶直，半途取消可恢复',()=>{
 const row=parked(),c=leanController();
 c.setLean({angle:12,delay:0});
 const base=c.sample(0,row,{reduced:true});
 assert.ok(base.book2>7&&base.book2<12);
 const drag=shelf.drag(row,'book3');
 drag.move(450,600);
 let before=base.book2;
 for(const y of [400,383,366,340]){
  const result=drag.move(450,y);
  const angle=c.sample(650-y,result.items,{gesture:result.effect,held:'book3',reduced:true});
  assert.ok(angle.book2<before);
  before=angle.book2;
 }
 near(before,0);
 near(c.sample(600,row,{reduced:true}).book2,base.book2);
});

test('倾斜 · 横放后的拾取轮廓随实体旋转，前景让开书架和底栏',()=>{
 const items=parked(),p=items[3],m=arrangeView()(0,items,{}).poses.get(p.id);
 const body=new Group();
 body.rotation.y=m.turn*Math.PI/2;
 body.position.set(m.x-centreX-p.depth/2,centreY-m.y,m.lift+p.w/2);
 body.updateMatrixWorld();
 for(const [width,height] of [[390,844],[844,390],[640,360],[1280,780],[1440,900]]){
  const view=shelfView({width,height});
  const top=view.xy(p.x,p.y-p.h/2,m.lift+p.w)[1];
  const bottom=view.xy(p.x,p.y+p.h/2,m.lift)[1];
  assert.ok(top>view.xy(p.x,460)[1]);
  assert.ok(bottom<=height-90);
  near(paddedDistance(view,p,body,...view.xy(p.x,p.y)),0);
  const [x,y]=view.xy(p.x+p.depth/2,p.y,m.lift);
  near(paddedDistance(view,p,body,x+9,y),9);
 }
});
