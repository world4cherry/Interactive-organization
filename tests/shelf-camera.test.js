import test from 'node:test';
import assert from 'node:assert/strict';
import {OrthographicCamera,Vector3} from 'three';
import {shelf} from '../src/shelf/definition.js';
import {shelfView,centreX,centreY,edgeDistance} from '../src/shelf/projection.js';

const windows=[[1280,780],[1440,900],[1024,768],[390,844],[320,568],[844,390],[640,360]];
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} != ${expected}`);

test('书架相机 · 正面、低机位、斜侧欣赏的投影及反算与 Three.js 一致',()=>{
 const camera=new OrthographicCamera(-1,1,1,-1,5,5200);
 for(const [width,height] of windows)for(const elevation of [30,34.5,40,45])for(const yaw of [0,-9,9]){
  const v=shelfView({width,height,left:37,top:18},elevation,1,yaw);
  v.apply(camera);
  for(const p of shelf.make())for(const [x,y,z] of [[p.x,p.y,p.depth],[p.x,p.y+90,p.depth/2],[p.x,p.y+90,0]]){
   const [a,b]=v.xy(x,y,z),q=v.point(a,b,z);
   near(q.x,x);near(q.y,y);
   const n=new Vector3(x-centreX,centreY-y,z).project(camera);
   const [nx,ny]=v.ndc(a,b);near(nx,n.x);near(ny,n.y);
  }
 }
});

test('书架相机 · 最远台面与最高书脊均在控件留白以内',()=>{
 for(const [width,height] of windows)for(const elevation of [30,40,45]){
  const v=shelfView({width,height},elevation);
  for(const x of [28,872])for(const [y,z] of [[118,346],[460,0]]){
   const [a,b]=v.xy(x,y,z);
   assert.ok(a>0&&a<width&&b>=64&&b<=height-90,`${width}×${height} ${elevation}° (${a},${b})`);
  }
  const [x,y]=v.xy(450,432,0),[u,w]=v.xy(450,308,0);
  near(x,u);assert.ok(y-w>18);
  for(const plane of [0,170,345])near(v.point(x,y,plane).y-v.point(u,w,plane).y,124);
 }
});

test('书架相机 · 凸出书脊和顶面可抓取，周边扩展按屏幕像素计',()=>{
 const p=shelf.make()[3];
 for(const [width,height] of windows){
  const v=shelfView({width,height});
  for(const z of [0,p.depth/2,p.depth])near(edgeDistance(v,p,...v.xy(p.x,p.y+p.h/2,z)),0);
  const [x,y]=v.xy(p.x-p.w/2,p.y,p.depth);
  near(edgeDistance(v,p,x-12,y),12);
 }
});
