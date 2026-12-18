import * as T from 'three';

// A second camera on the existing WebGL context. The preview never moves the
// user's camera, objects or selection, including while switching templates.
export function renderThumbnails(renderer,environment,models){
 const size=168,scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,25);
 scene.environment=environment;
 scene.environmentIntensity=.28;
 const key=new T.DirectionalLight(0xffe6ce,1.95);
 key.position.set(4,6,4);
 scene.add(key,new T.HemisphereLight(0xe4efff,0xffdbc4,1.35));
 camera.position.set(3.2,4.65,9);
 camera.lookAt(0,0,0);
 camera.updateMatrixWorld();
 const target=new T.WebGLRenderTarget(size,size,{samples:4,colorSpace:T.SRGBColorSpace});
 const old=renderer.getRenderTarget(),pixels=new Uint8Array(size*size*4);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d'),data=ctx.createImageData(size,size);
 const out={};
 try {
  renderer.setRenderTarget(target);
  for(const [kind,model] of Object.entries(models)){
   scene.add(model);
   model.updateMatrixWorld(true);
   const bounds=new T.Box3();
   model.traverse(n=>{
     if(!n.isMesh)return;
     const view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,n.matrixWorld);
     if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();
     bounds.union(n.geometry.boundingBox.clone().applyMatrix4(view));
   });
   const {x,y}=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3());
   const r=.53*Math.max(extent.x,extent.y);
   Object.assign(camera,{left:x-r,right:x+r,top:y+r,bottom:y-r});
   camera.updateProjectionMatrix();
   renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
   const stride=size*4;
   for(let row=0;row<size;row++){
    data.data.set(pixels.subarray(row*stride,(row+1)*stride),(size-row-1)*stride);
   }
   ctx.putImageData(data,0,0);
   out[kind]=canvas.toDataURL();
   scene.remove(model);
  }
  return out;
 }finally{
  renderer.setRenderTarget(old);target.dispose();
 }
}
