import test from 'node:test';
import assert from 'node:assert/strict';
import {OrthographicCamera,Vector3} from 'three';
import {shelf} from '../src/shelf/definition.js';
import {centreX,centreY} from '../src/shelf/projection.js';
import {cameraTrack,readingView,outerBooks} from '../src/reading/viewCamera.js';
import {movingBooks} from '../src/reading/viewMotion.js';
import {bookBox} from '../src/reading/physicsShape.js';

const windows=[[1280,780],[1440,900],[1024,768],[390,844],[320,568],[844,390],[640,360]];
const row=()=>shelf.make().map(b=>({...b,zone:'shelf'}));
const desk={x:244,y:641,zone:'desk',angle:90,z:-72};
function near(a,b){assert.ok(Math.abs(a-b)<1e-6,`${a} and ${b}`)}

test('双区投影 · 近景、全景、动画三维坐标对齐真实镜头，含负高度',()=>{
 const camera=new OrthographicCamera(-1,1,1,-1,5,5200);
 for(const [width,height] of windows)for(const blend of [0,.43,1])for(const progress of [null,.28,.5,.73]){
  const v=readingView({width,height,left:58,top:21},blend,progress);
  v.apply(camera);
  for(const [x,y,z] of [[450,218,332],[28,118,0],[858,459,91],[20,535,-72],[880,985,-72],[244,641,270]]){
   const p=v.xy(x,y,z),[nx,ny]=v.ndc(...p);
   const projected=new Vector3(x-centreX,centreY-y,z).project(camera);
   near(nx,projected.x);near(ny,projected.y);
   const reverse=v.point(...p,z);
   near(reverse.x,x);near(reverse.y,y);
  }
 }
});

test('双区可操作范围 · 近景能拖至桌垫，远景能触达整张桌面和架上两角',()=>{
 for(const [width,height] of windows)for(const b of [0,1]){
  const view=readingView({width,height},b);
  const y=b?985:650,margin=height<525?66:89;
  for(const x of [20,880]){
   const [u,v]=view.xy(x,y,-72);
   assert.ok(u>0&&u<width&&v<=height-margin,`${width}×${height} ${u} ${v}`);
   assert.ok(view.xy(x,118,350)[1]>35);
  }
 }
});

test('动态取景 · 拖动期间冻结，松手续接，反向无跳变，减少动态时直达',()=>{
 const track=cameraTrack();
 assert.equal(track(0,false,false).blend,0);
 assert.equal(track(50,true,true).blend,0);
 assert.equal(track(299,true,true).blend,0);
 assert.equal(track(300,true,false).blend,0);
 const a=track(500,true,false);
 assert.ok(a.moving&&a.blend>0&&a.blend<1);
 near(track(1800,false,true).blend,a.blend);
 near(track(1810,false,false).blend,a.blend);
 near(track(2150,true,false).blend,a.blend);
 assert.equal(track(2620,true,false).blend,1);
 assert.equal(track(2640,false,false,true).blend,0);
});

test('双区书挡 · 排除桌上与手中书，按旋转外廓计算边缘，空书架无目标',()=>{
 const books=row();
 Object.assign(books[0],desk);
 books[1].angle=-47;
 books[5].angle=72;
 const [left,right]=outerBooks(books,'book6');
 assert.equal(left.book.id,'book1');
 near(left.edge,bookBox(books[1]).left);
 assert.equal(right.book.id,'book5');
 near(right.edge,bookBox(books[5]).right);
 for(const h of outerBooks(books.map(p=>({...p,...desk})))){
  assert.equal(h.book,null);assert.ok(Number.isFinite(h.edge));
 }
});

test('拿放过渡 · 朝向在 125ms 内归位，指针横移实时响应，绝不改输入姿态',()=>{
 const motion=movingBooks(),book=Object.freeze(row()[3]);
 motion(0,[book]);
 const hand={...desk,id:book.id,z:28,kind:'carry'};
 near(motion(10,[book],{gesture:hand})[0].angle,0);
 const half=motion(72.5,[book],{gesture:{...hand,x:653}})[0];
 near(half.angle,45);near(half.x,653);
 near(motion(135,[book],{gesture:hand})[0].angle,90);
 const target={...book,...desk},drop={id:book.id,at:150};
 near(motion(150,[target],{drop})[0].z,28);
 assert.deepEqual(motion(275,[target],{drop})[0],target);
 assert.equal(book.zone,'shelf');
});

test('跨区动作 · 指令可双向过渡；物理帧、撤回和减少动态时跟随权威姿态',()=>{
 const motion=movingBooks(),book=row()[3],flat={...book,...desk};
 motion(0,[book]);
 const drop={id:book.id,at:20};
 const transition=motion(162,[flat],{drop})[0];
 assert.ok(transition.z>0&&transition.angle>0&&transition.angle<90);
 assert.deepEqual(motion(305,[flat],{drop})[0],flat);
 const reverse={id:book.id,at:320};
 const back=motion(440,[book],{drop:reverse})[0];
 assert.ok(back.z>0&&back.angle>0&&back.angle<90);
 const falling={...book,angle:-47,z:33};
 const active={id:book.id,kind:'carry',...desk};
 assert.deepEqual(motion(445,[falling],{drop:reverse,gesture:active,physics:true})[0],falling);
 assert.deepEqual(motion(455,[book])[0],book);
 assert.deepEqual(motion(470,[flat],{drop:{id:book.id,at:470},reduced:true})[0],flat);
});
