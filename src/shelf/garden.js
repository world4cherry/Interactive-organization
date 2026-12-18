// One soft, painted backdrop beyond the 3D sill and window bars. Keeping
// silhouettes slightly out of focus makes the crisp page edges read clearly.
export function garden(K,room){
 const {T,mesh}=K;
 const canvas=document.createElement('canvas');
 const w=3072,h=1270;
 canvas.width=w/2;canvas.height=h/2;
 const g=canvas.getContext('2d');
 g.scale(.5,.5);
 let seed=840;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const gradient=g.createLinearGradient(0,0,0,h);
 gradient.addColorStop(0,'#88cff0');
 gradient.addColorStop(.48,'#c0ecf2');
 gradient.addColorStop(.72,'#f8f2d9');
 gradient.addColorStop(1,'#ffdfad');
 g.fillStyle=gradient;g.fillRect(0,0,w,h);
 const dot=(x,y,a,b,c)=>{
  g.beginPath();g.ellipse(x,y,a,b,0,0,2*Math.PI);
  g.fillStyle=c;g.fill();
 };

 for(let i=0;i<15;i++){
  const x=i*212+30,y=142+rand()*467;
  dot(x,y,98,13,'#ffffffa6');
  for(const [u,v,r] of [[-48,-7,29],[-14,-22,40],[25,-15,29],[50,-5,19]]){
   dot(x+u,y+v,r,r*.7,'#ffffff8b');
  }
 }
 for(let i=0;i<16;i++){
  const y=820+80*Math.sin(i*2);
  dot(i*216,y,330,224+rand()*86,i%2?'#a8d7ce':'#c0ded1');
 }

 for(let j=0;j<3;j++){
  const tone=['#9dcf9b','#7ab789','#8fcc81'][j];
  const base=['#bdda94','#9ccc83','#afd675'][j];
  for(let i=-1;i<=31;i++){
   const x=i*113+j*43,y=762+j*87+64*Math.cos(i+j*3)+rand()*52;
   const r=79+rand()*48;
   dot(x,y,r,r,tone);
   dot(x-24,y-29,r*.79,r*.73,base);
   for(let k=0;k<15;k++){
    const a=rand()*Math.PI*2,L=r*rand();
    dot(x+Math.cos(a)*L-13,y+Math.sin(a)*L-30,16+rand()*16,19+rand()*17,
     k%3?base+'ae':'#e5ed9dab');
   }
  }
 }
 g.filter='none';
 for(let i=0;i<160;i++)dot(rand()*w,530+rand()*436,rand()*7,rand()*6,'#fffcd5aa');
 // Blur once, after painting. Applying a filter to each leaf is expensive
 // on phones and does not affect the 3D objects in front of this plane.
 const glass=document.createElement('canvas');
 glass.width=canvas.width;glass.height=canvas.height;
 const image=glass.getContext('2d');
 image.filter='blur(2px)';image.drawImage(canvas,0,0);
 const texture=new T.CanvasTexture(glass);
 texture.colorSpace=T.SRGBColorSpace;
 const plane=mesh(room,new T.PlaneGeometry(4400,1700),new T.MeshBasicMaterial({map:texture}),0,405,665);
 plane.rotation.x=Math.PI/2;plane.castShadow=plane.receiveShadow=false;
}
