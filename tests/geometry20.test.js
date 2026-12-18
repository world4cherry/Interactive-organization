import test from 'node:test';
import assert from 'node:assert/strict';
import {kit} from '../src/kit.js';
import {pencilMaker} from '../src/pencil.js';
import {footprint,outline,inspect,sweep} from '../src/drawing/footprint.js';

const pose=(x,y,angle=0)=>({type:'pencil',model:'coral',w:228,h:32,x,y,angle});
const bounds={left:-1000,right:1000,top:-1000,bottom:1000};
const paper={x:150,y:0,w:300,h:216};
const field={bounds,paper};
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
const cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(p.x-a.x)*(b.y-a.y);
const line=(p,dx,dy,layout)=>sweep(t=>({...p,x:p.x+dx*t,y:p.y+dy*t}),Math.hypot(dx,dy),layout);

test('S2.0 几何 · 投影各片为凸形，笔尖与橡皮两端准确，角度顺时针',()=>{
  const origin=pose(0,0),pieces=footprint(origin),flat=pieces.flat();
  assert.ok(pieces.length>=3);
  for(const poly of pieces)for(const [i,p] of poly.entries())
    assert.ok(cross(p,poly[(i+1)%poly.length],poly[(i+2)%poly.length])>=-1e-8);
  near(Math.max(...flat.map(p=>p.x)),114);
  near(Math.min(...flat.map(p=>p.x)),-114);
  near(Math.max(...flat.map(p=>p.y)),16);
  near(Math.min(...flat.map(p=>p.y)),-16);
  const rim=outline(origin),rotated=outline(pose(110,98,450));
  assert.notDeepEqual(rim[0],rim.at(-1));
  rim.forEach(({x,y},i)=>{near(rotated[i].x,110-y);near(rotated[i].y,98+x)});
  near(Math.max(...rim.filter(p=>p.x===114).map(p=>p.y)),1.1*32/55.8);
  near(Math.max(...rim.filter(p=>p.x===-114).map(p=>p.y)),15*32/55.8);
  flat[0].x=900;
  assert.notEqual(footprint(origin)[0][0].x,900);
});

test('S2.0 几何 · 真实铅笔模型全部网格顶点投影都落在凸片内，外边界各端点可查',()=>{
  const K=kit(),model=pose(0,0),mesh=pencilMaker(K,K.group())(model);
  mesh.updateMatrixWorld(true);
  const parts=footprint(model),point=new K.T.Vector3(),visible=outline(model);
  let count=0;
  mesh.traverse(obj=>{
    if(!obj.isMesh)return;
    const attr=obj.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
      point.fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld);
      assert.ok(parts.some(poly=>poly.every((a,k)=>{
        const b=poly[(k+1)%poly.length];
        return cross(a,b,point)>=-1e-4*Math.hypot(b.x-a.x,b.y-a.y);
      })));
      count++;
    }
  });
  assert.ok(count>1000);
  for(const p of visible)assert.ok(parts.some(poly=>poly.every((a,i)=>
    cross(a,poly[(i+1)%poly.length],p)>=-1e-7)));
});

test('S2.0 几何 · 尖端压纸深度、数值噪声、纸边相切，纸不构成障碍',()=>{
  for(const delta of [-1,0,1e-9,1e-6,2e-5,.1,2,7]){
    const p=pose(-114+delta,0),r=inspect(p,field);
    assert.ok(r.valid&&!r.blocked);
    assert.equal(r.pressed,delta>1e-5);
    near(r.overlap,Math.max(0,delta));
  }
  const across=line(pose(-260,0),720,0,field);
  assert.ok(!across.blocked&&across.t===1);
  const blocked=inspect(pose(-112,0),{...field,block:{x:0,y:0,w:10,h:8}});
  assert.equal(blocked.blocked,'block');near(blocked.overlap,2);
  assert.ok(blocked.pressed&&!blocked.valid);
});

test('S2.0 几何 · 外接矩形盖住纸角，笔尖、木锥与橡皮按真实轮廓判断',()=>{
  const corner={bounds,paper:{x:70,y:70,w:140,h:140}};
  for(const [x,y] of [[-104,-5],[-90,-10]]){
    assert.equal(inspect(pose(x,y),corner).overlap,0);
    assert.ok(inspect(pose(x,y+2),corner).pressed);
  }
  assert.ok(inspect(pose(-104,-5,180),corner).pressed);
  const standard={bounds,paper:{x:450,y:255,w:300,h:216}};
  assert.equal(inspect(pose(224,391,34),standard).pressed,false);
});

test('S2.0 扫掠 · 一次横穿极薄挡板，近擦无阻、贴边滑行、反向立即解开',()=>{
  const area={...field,block:{x:0,y:20,w:.001,h:40}};
  const r=line(pose(-700,0),1500,0,area);
  assert.equal(r.blocked,'block');
  near(r.pose.x,-114.0005);near(r.normal.x,-1);
  assert.ok(inspect(r.pose,area).valid);
  assert.equal(line(r.pose,80,0,area).t,0);
  assert.equal(line(r.pose,-5,0,area).t,1);
  assert.equal(line(r.pose,0,75,area).t,1);
  for(const y of [-16,-16.00001])assert.equal(line(pose(-700,y),1500,0,area).blocked,null);
  assert.equal(line(pose(-700,-15.999),1500,0,area).blocked,'block');
});

test('S2.0 扫掠 · 侧旋中途越过桌沿，即使终点也合法仍需停在最早接触处',()=>{
  const area={bounds:{...bounds,top:0}};
  const path=t=>pose(0,75,180*t);
  assert.ok(inspect(path(0),area).valid&&inspect(path(1),area).valid);
  const hit=sweep(path,116*Math.PI,area);
  assert.equal(hit.blocked,'wall');
  assert.ok(hit.t>0&&hit.t<.5&&inspect(hit.pose,area).valid);
  near(Math.min(...outline(hit.pose).map(q=>q.y)),0,2e-6);
  assert.ok(!inspect(path(hit.t+.00001),area).valid);
  assert.equal(sweep(t=>path(hit.t*(1-t)),116*Math.PI*hit.t,area).blocked,null);
  const tangent=Math.hypot(114,15*32/55.8);
  assert.equal(sweep(t=>pose(0,tangent,180*t),116*Math.PI,area).blocked,null);
  assert.equal(sweep(t=>pose(0,tangent-.001,180*t),116*Math.PI,area).blocked,'wall');
});

test('S2.0 扫掠 · 以端头为支点划弧，越过角度回绕仍命中小挡块',()=>{
  const area={bounds,block:{x:-180,y:0,w:10,h:8}};
  const at=t=>{
    const degrees=120+t*125,angle=degrees*Math.PI/180;
    return pose(114*Math.cos(angle),114*Math.sin(angle),degrees>=180?degrees-360:degrees);
  };
  const hit=sweep(at,231*125*Math.PI/180,area);
  assert.ok(inspect(at(0),area).valid&&inspect(at(1),area).valid);
  assert.equal(hit.blocked,'block');
  assert.ok(hit.t>0&&hit.t<.48&&inspect(hit.pose,area).valid);
  assert.ok(!inspect(at(hit.t+.00001),area).valid);
  near(Math.hypot(hit.normal.x,hit.normal.y),1);
});

test('S2.0 扫掠 · 非直线路径和闭合轨迹不能被起终点的连线替代',()=>{
  const area={bounds,block:{x:180,y:10,w:2,h:8}};
  const path=t=>pose(100*Math.sin(8*Math.PI*t),10);
  const r=sweep(path,800*Math.PI,area);
  assert.equal(r.blocked,'block');near(r.pose.x,65,2e-6);
  const slow=t=>pose(120*t*t,10);
  near(sweep(slow,240,area).t,Math.sqrt(65/120),1e-6);
  const invalid=pose(120,10);
  assert.equal(line(invalid,-60,0,area).t,0);
  assert.throws(()=>sweep(path,NaN,area));
});

test('S2.0 扫掠 · 极短折返也不能越界，匀加速贴边移动不粘住',()=>{
  const area={bounds:{...bounds,top:0}};
  const tiny=t=>pose(0,16.002-.004*Math.sin(t*Math.PI));
  const hit=sweep(tiny,.016,area);
  assert.equal(hit.blocked,'wall');near(hit.pose.y,16,1e-6);
  const slide=sweep(t=>pose(100*t*t,16),200,area);
  assert.ok(!slide.blocked&&slide.t===1);
});

test('S2.0 扫掠 · 有角度的笔高速掠过挡块，首个接触始终可合法落定',()=>{
  const area={bounds,block:{x:18,y:0,w:3,h:42}};
  for(let angle=-180;angle<=180;angle+=7){
    const start=pose(-600,-5,angle);
    const result=line(start,1200,10,area);
    assert.equal(result.blocked,'block');
    assert.ok(inspect(result.pose,area).valid);
    const after=pose(result.pose.x+.001,result.pose.y+.001/120,angle);
    assert.equal(inspect(after,area).blocked,'block');
    assert.equal(line(result.pose,-120,-1,area).blocked,null);
  }
});
