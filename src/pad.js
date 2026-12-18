export function deskPad(K,base) {
  const {T,box,shade}=K, w=900,h=510;
  shade(base,0,-4,.4,w-13,h-13,54,23,.47);
  shade(base,0,-1,.48,w-6,h-6,52,7,.39);
  box(base,0,0,5,w,h,10,51,'#10766e',.57);
  const face=box(base,0,0,11,w,h,14,51,'#31b6ae',.65);
  const c=document.createElement('canvas');c.width=w*2;c.height=h*2;
  const g=c.getContext('2d');
  g.scale(2,2);
  const sea=g.createLinearGradient(0,0,w,h);
  sea.addColorStop(0,'#83d8bd');sea.addColorStop(.52,'#53bda9');sea.addColorStop(1,'#309d94');
  g.fillStyle=sea;g.fillRect(0,0,w,h);
  g.fillStyle="#fff9df46";for(let i=50;i<w-30;i+=40)for(let j=55;j<h-35;j+=40){g.beginPath();g.arc(i,j,1.4,0,7);g.fill()}const texture=g.getImageData(0,0,c.width,c.height),data=texture.data;
  let noise=313;
  for(let i=0;i<data.length;i+=4){
    noise=(Math.imul(noise,1664525)+1013904223)|0;
    const n=(noise>>27)*.63;
    data[i]+=n;data[i+1]+=n;data[i+2]+=n;
  }
  g.putImageData(texture,0,0);
  const stitch=(offset,weight,col)=>{
    g.strokeStyle=col;g.lineWidth=weight;g.lineCap='round';
    g.beginPath();g.roundRect(15,15+offset,w-30,h-30,37);g.stroke();
  };
  stitch(0,4.3,'#02555222');g.setLineDash([7.9,6.8]);
  stitch(.9,2.6,'#025f5ebb');stitch(0,2.15,'#a0edcc');
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  const geo=face.geometry=face.geometry.clone(),uv=geo.attributes.uv,p=geo.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5);
  face.material=new T.MeshStandardMaterial({map,roughness:.76});
}


