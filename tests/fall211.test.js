import test from 'node:test';
import assert from 'node:assert/strict';
import {kit} from '../src/kit.js';
import {deskHeight} from '../src/camera.js';
import {deskView,makePencilLayer} from '../src/drawing/stage.js';
import {supported} from '../src/drawing/surface.js';

const red={id:'pencil0',x:174,y:255,w:228,h:32,angle:0,model:'coral'};
const left={...red,x:0,parked:true};
const gold={...red,id:'pencil1',model:'gold',x:430};
const push={kind:'push',id:gold.id};
const carry={kind:'carry',id:red.id,z:75};
const drop={id:red.id,height:72,weight:.95};

function rig(){
 const K=kit(),{T}=K,scene=new T.Scene();
 const mat=new T.MeshBasicMaterial({transparent:true,opacity:.34});
 K.shade=(node,x,y,z)=>K.mesh(node,new T.PlaneGeometry(240,40),mat,x,y,z);
 const layer=makePencilLayer(K,scene,{padding:12,roll:.48});
 const view=deskView({width:944,height:666,left:22,top:78},90);
 const camera=new T.OrthographicCamera(-1,1,1,-1,10,5000);
 view.apply(camera);
 const pick=(items,x,y)=>layer.hit(items,...view.xy(x,y,17.25),10,view,camera);
 return {...layer,T,scene,pick};
}

test('S2.1.1 · 侧落、斜落、首尾落在四条边上均贴合桌沿，不穿过桌板或下方台布',()=>{
 const {T,scene,update,falling}=rig();
 const point=new T.Vector3();
 const a=Math.SQRT1_2,q=39*(1-a);
 for(const [x,y,nx,ny] of [[0,255,-1,0],[900,255,1,0],[450,0,0,1],[450,510,0,-1],
   [q,q,-a,a],[900-q,q,a,a],[q,510-q,-a,-a],[900-q,510-q,a,-a]]){
  for(const angle of [0,34,90,145,180]){
   const p={...red,x,y,angle,parked:true};
   update([{...p,x:x-12*nx,y:y+12*ny,parked:false}]);
   const node=scene.children[0];
   let last=-1;
   for(let ms=0;ms<320;ms+=16){
    update([p],push,false,null,ms);
    assert.ok(falling()&&node.visible);
    const shift=(node.position.x-x+450)*nx+(node.position.y+y-255)*ny;
    assert.ok(shift>last);last=shift;
    node.updateWorldMatrix(true,true);
    let inside=Infinity,bottom=Infinity;
    node.children[0].traverse(o=>{
     if(!o.isMesh)return;
     const vertices=o.geometry.attributes.position;
     for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(o.matrixWorld);
      if(supported({x:450+point.x,y:255-point.y}))inside=Math.min(inside,point.z);
      bottom=Math.min(bottom,point.z);
     }
    });
    assert.ok(inside>=deskHeight-.01,'intersects desk at '+ms);
    assert.ok(bottom>=deskHeight-42.01,'intersects cloth at '+ms);
   }
   update([p],null,false,null,320);
   assert.ok(!falling()&&!node.visible);
  }
 }
});

test('S2.1.1 · 暂存即排除实体和扩区拾取，取消或撤销能恢复模型、滚动、阴影和材质',()=>{
 const {scene,pick,update,falling}=rig();
 update([red,gold]);
 const [node,other]=scene.children,[model,shadow]=node.children;
 function materials(root){
  const list=[];root.traverse(o=>{if(o.isMesh)list.push(o.material)});
  return list;
 }
 const before=materials(model),peer=materials(other);
 update([left,gold],push,false,null,40);
 assert.ok(falling());
 assert.equal(pick([left,gold],60,255),null);
 assert.equal(pick([left,gold],60,276),null);
 assert.equal(pick([left,gold],430,255).id,gold.id);
 update([left,gold],null,false,null,300);
 assert.ok(!shadow.visible);
 assert.ok(materials(model).every(m=>m.opacity<1));
 assert.deepEqual(materials(other),peer);
 assert.equal(pick([red,gold],174,255).id,red.id); // before the undo frame
 update([red,gold]);
 assert.ok(!falling()&&node.visible&&shadow.visible);
 assert.equal(model.position.z,17.25);
 assert.deepEqual(materials(model),before);
 assert.equal(model.quaternion.w,1);
});

test('S2.1.1 · 拿到桌外后松手衔接抬笔高度，停稳后不随其他手势重播',()=>{
 const {update,falling,scene}=rig();
 update([red,gold]);
 const airborne={...left,x:-52};
 update([{...airborne,parked:false},gold],carry,false,null,50);
 assert.equal(falling(),false);
 const model=scene.children[0].children[0];
 assert.equal(model.position.z,92.25);
 update([airborne,gold],null,false,drop,100);
 assert.ok(falling());
 assert.equal(model.position.z,92.25);
 update([airborne,gold],null,false,null,240);
 assert.ok(model.position.z<92.25);
 update([left,gold],null,false,null,421);
 for(const ms of [440,800,1200]){
  update([{...left},gold],push,false,null,ms);
  assert.ok(!falling()&&!scene.children[0].visible);
 }
});

test('S2.1.1 · 读入历史、减动效、撤销归还与重置不重播落笔',()=>{
 const {scene,update,stopFalls,falling}=rig();
 update([left,gold]);
 assert.ok(!falling()&&!scene.children[0].visible);
 update([red,gold]);
 update([left,gold],push,true,null,20);
 update([left,gold],push,false,null,30);
 assert.ok(!falling()&&!scene.children[0].visible);
 update([red,gold]);
 update([left,gold],null,false,null,40);
 assert.ok(!falling());
 update([red,gold]);
 update([left,gold],push,false,null,50);
 assert.ok(falling());
 stopFalls();
 assert.ok(!falling()&&!scene.children[0].visible);
 update([left,gold],push,false,null,60);
 assert.ok(!falling());
 update([red,gold]);
 assert.ok(scene.children[0].visible);
 update([left,gold],push,false,null,70);
 assert.ok(falling());
 update([left,gold],push,true,null,90);
 assert.ok(!falling()&&!scene.children[0].visible);
});
