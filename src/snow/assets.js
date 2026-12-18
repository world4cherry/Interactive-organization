import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import deer from './assets/reindeer.glb';
import pine from './assets/tree-snow-a.glb';
import light from './assets/lantern.glb';
import flake from './assets/snowflake-a.glb';
import map from './assets/colormap.png';

// Keep assets offline, including the shared external palette inside Kenney's kit.
export async function loadKit(){
 const manager=new T.LoadingManager();
 manager.setURLModifier(url=>url.endsWith('colormap.png')?map:url);
 const loader=new GLTFLoader(manager);
 const assets={};
 await Promise.all(Object.entries({deer,pine,light,flake}).map(async([name,binary])=>{
   const {scene}=await loader.parseAsync(binary.buffer,'');
   const bounds=new T.Box3().setFromObject(scene),size=bounds.getSize(new T.Vector3());
   const c=bounds.getCenter(new T.Vector3());
   scene.position.set(-c.x,-bounds.min.y,-c.z);
   scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.castShadow=name!=='flake';mesh.receiveShadow=true;
    mesh.material.roughness=.62;
    if(name==='flake')mesh.material=new T.MeshStandardMaterial({color:0xfbd592,roughness:.34,metalness:.42});
   });
   const parent=new T.Group();parent.add(scene);
   parent.scale.setScalar(1/size.y);assets[name]=parent;
 }));
 return (name,height)=>{
   const out=assets[name].clone();
   out.scale.multiplyScalar(height);
   return out;
 };
}
export function reindeer(kit){
 const node=new T.Group(),sculpt=kit('deer',1.45);
 sculpt.rotation.y=-Math.PI/2;node.add(sculpt);
 // A small varnished foot keeps the four feet together as a single toy.
 const foot=new T.Mesh(new T.CylinderGeometry(1,1.02,.075,40),new T.MeshStandardMaterial({color:0x96462a,roughness:.6}));
 foot.scale.set(.67,1,.405);foot.position.y=.037;
 foot.castShadow=foot.receiveShadow=true;node.add(foot);sculpt.position.y=.055;
 node.userData.animate=(t,glow,reduce)=>{sculpt.rotation.z=reduce?0:glow*.037*Math.sin(t*4)};
 return node;
}
