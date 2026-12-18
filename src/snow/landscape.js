// The distant valley is painted once per viewport. The playable music box
// always uses a separate depth-tested Three.js scene.
function northernLights(sky,w,h){
 // The lower edge is a long folded curtain. Varying the pinstripes gives
 // soft shafts of light without a per-frame shader or a background asset.
 const canvas=document.createElement('canvas');
 canvas.width=Math.min(1100,w);canvas.height=Math.ceil(h*.47);
 const c=canvas.getContext('2d');
 c.scale(canvas.width/w,1);
 c.transform(1,0,-.13,1,0,0);
 function band(edge,length,colour,phase){
   const g=c.createLinearGradient(0,-1,0,.27);
   for(const [n,t] of [[0,'00'],[.28,'14'],[.56,'64'],[.74,'c8'],[.79,'df'],[.815,'85'],[.89,'16'],[1,'00']]){
     g.addColorStop(n,colour+t);
   }
   c.fillStyle=g;
   const dx=1/c.getTransform().a;
   for(let x=0;x<w+h*.14;x+=dx){
     const u=x/w+phase;
     const y=h*edge(u);
     const wave=.5+.5*Math.sin(83*u+3.1*Math.sin(11*u));
     const shimmer=.62+.14*Math.cos(u*33)+.12*wave+.10*Math.cos(u*528+2*wave)+.045*Math.sin(u*2013);
     const rise=h*length*(.83+.17*Math.sin(12*u)+.16*wave);
     c.save();
     c.globalAlpha=shimmer;
     c.translate(x,y);c.scale(1,rise);
     c.fillRect(0,-1,dx*1.13,1.27);c.restore();
   }
 }
 band(u=>.175+.052*Math.sin(u*9.9)+.024*Math.cos(u*22),.24,'#c374fb',-.14);
 band(u=>.225+.062*Math.sin(u*10.5)+.021*Math.sin(u*31),.29,'#10eda7',.229);
 band(u=>.241+.044*Math.sin(u*11.8)+.017*Math.sin(u*30),.25,'#4bffbb',.14);
 sky.save();sky.globalCompositeOperation='screen';sky.filter='blur(2px)';
 sky.drawImage(canvas,0,0,w,canvas.height);sky.restore();
}
function mountains(c,w,h){
 c.save();
 c.scale(w,h);
 const peaks=[[-.09,.41],[.099,.303],[.154,.396],[.207,.351],[.3,.42],
   [.5,.32],[.68,.41],[.78,.332],[.853,.405],[.922,.292],[1.06,.421]];
 c.beginPath();
 c.moveTo(0,.72);
 for(const p of peaks)c.lineTo(...p);
 c.lineTo(1,.72);c.fillStyle='#24566e';c.fill();
 for(let i=1;i<peaks.length;i+=2){
   const [x,y]=peaks[i];
   const flank=(j,t)=>[x+(peaks[i+j][0]-x)*t,y+(peaks[i+j][1]-y)*t];
   c.fillStyle='#153e5f';
   c.beginPath();c.moveTo(x,y);c.lineTo(...flank(1,1));c.lineTo(x-.19,.7);
   c.lineTo(x+.013,y+.062);c.lineTo(x-.005,y+.029);c.fill();
   c.fillStyle='#95e8d6';
   c.beginPath();c.moveTo(x,y);c.lineTo(...flank(-1,.47));c.lineTo(x-.016,y+.027);
   c.lineTo(x-.031,y+.059);c.lineTo(x+.002,y+.015);c.lineTo(x+.018,y+.039);c.fill();
   c.fillStyle='#659baa';
   c.beginPath();c.moveTo(x,y);c.lineTo(...flank(1,.64));c.lineTo(x+.028,y+.036);
   c.lineTo(x+.037,y+.062);c.fill();
 }
 c.restore();
}
export function paintNight(canvas,w,h,theme='night'){
 const d=Math.min(2,devicePixelRatio);
 canvas.width=w*d;canvas.height=h*d;
 const c=canvas.getContext('2d');c.scale(d,d);
 let seed=503;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function vertical(a,b,stops){
   const g=c.createLinearGradient(0,a,0,b);stops.forEach(([p,s])=>g.addColorStop(p,s));return g;
 }
 function dot(x,y,r,color){
   c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 }
 function aura(x,y,r,a,b){
   const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,a);g.addColorStop(1,b);dot(x,y,r,g);
 }
 const polar=theme==='aurora';
 c.fillStyle=vertical(0,h,polar?
   [[0,'#121b42'],[.175,'#174461'],[.31,'#216478'],[.44,'#6ec5bb'],[.78,'#113949'],[1,'#0c2035']]:
   [[0,'#0c193c'],[.30,'#214574'],[.55,'#6381a3'],[.78,'#1c3556'],[1,'#091532']]);
 c.fillRect(0,0,w,h);
 if(polar){
   northernLights(c,w,h);
   c.fillStyle=vertical(0,h*.18,[[0,'#071936c8'],[1,'#07193600']]);
   c.fillRect(0,0,w,h*.18);
 }
 const narrow=w<660,moonX=w*(narrow?.77:.812),moonY=h*(narrow?.206:.172),radius=Math.min(w,h)*(narrow?.053:.033);
 aura(moonX,moonY,radius*5,'#ffefb83d','#ffefb800');
 c.save();c.translate(moonX,moonY);c.fillStyle='#fff0bf';c.shadowColor='#ffda76';c.shadowBlur=14;
 c.beginPath();
 if(polar){
    c.fillStyle='#fffde5';
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8,r=(j%2?.19:j%4?.49:1)*radius;
      c.lineTo(r*Math.cos(a),r*1.3*Math.sin(a));
    }
 }else{
   c.rotate(.56);c.arc(0,0,radius,.3,Math.PI*1.4);
   c.bezierCurveTo(-radius*.6,-radius*.22,radius*.16,radius*.55,radius*.955,radius*.295);
 }
 c.fill();c.restore();
 for(let i=0;i<Math.max(95,w*h/3900);i++){
   const x=rand()*w,y=rand()*.57*h,r=rand()**3*1.24+.36;
   if(Math.hypot(x-moonX,y-moonY)<radius*1.1)continue;
   dot(x,y,r,'rgba(231,243,255,'+(.3+.6*rand())+')');
   if(i%16===0){
     aura(x,y,14,'#ffe3a94a','#ffe3a900');
     c.fillStyle='#ffedc5';c.beginPath();
     for(let j=0;j<8;j++){const a=j*Math.PI/4,l=j%2?1.4:5.5;c.lineTo(x+l*Math.cos(a),y+1.25*l*Math.sin(a))}c.fill();
   }
 }
 const s=Math.min(w,h),shift=narrow?.06:0;
 function tree(x,y,H,tone){
   c.fillStyle=tone;c.beginPath();c.moveTo(x,y-H);
   for(let side of [-1,1]){
     c.moveTo(x,y-H);
     for(let j=1;j<=5;j++){
       let e=.12+.16*j,b=side*H*(.041+j*.041);
       c.lineTo(x+b,y-H*(1-e));c.lineTo(x+b*.56,y-H*(1-e+.023));
     }
     c.lineTo(x,y);c.closePath();
   }
   c.fill();c.fillRect(x-H*.023,y-H*.25,.046*H,.26*H);
 }
 if(polar)mountains(c,w,h);
 const layers=polar?['#277171','#194e5c','#12394a','#092c39','#082132']:
   ['#355b87','#23466c','#183352','#112744','#0a1e39'];
 for(let i=0;i<5;i++){
   const yAt=x=>h*(.48+i*.078+shift+.048*Math.sin(x/w*7.3+i*2.5)+.021*Math.cos(x/w*16+i));
   c.beginPath();c.moveTo(0,h);
   for(let x=0;x<=w+4;x+=4)c.lineTo(x,yAt(x)+Math.cos(x*.13)*2);
   c.lineTo(w,h);c.closePath();
   c.fillStyle=layers[i];c.fill();
   if(i===1){
     for(let j=0;j<67;j++){
       const x=rand()*w,y=yAt(x)+rand()*h*.1;
       aura(x,y,11,'#ffb7556b','#ffc67200');dot(x,y,rand()*1.8+1,'#ffdb95');
     }
   }
   for(let j=0;j<Math.ceil(w/(3+i*2));j++){
     const x=rand()*w;tree(x,yAt(x)+4,(.033+rand()*.026)*(i+.65)*s,layers[i]);
   }
 }
 c.fillStyle=vertical(h*.58,h,polar?[[0,'#00243400'],[.64,'#092234cb'],[1,'#051729']]:
   [[0,'#06163300'],[.64,'#0b1d3dcb'],[1,'#05112c']]);c.fillRect(0,h*.58,w,h*.42);
 // Out-of-focus lights in the foreground
 for(let j=0;j<34;j++){
  const x=(j%2?1-rand()*.24:rand()*.24)*w,y=(.47+rand()*.5)*h;
  const r=(.004+rand()**3*.019)*s;
  const gold=rand()>.36;
  aura(x,y,r*3,gold?'#ffad5938':'#88ceff48','#eeeeff00');
  dot(x,y,r,gold?'#ffca8647':'#8ac2ff3a');
 }
 const shade=c.createRadialGradient(w*.5,h*.45,s*.33,w*.5,h*.45,Math.max(w,h)*.65);
 shade.addColorStop(0,'#00000000');shade.addColorStop(1,'#01092261');c.fillStyle=shade;c.fillRect(0,0,w,h);
}
export function snowflakes(canvas){
 const c=canvas.getContext('2d');let flakes=[],w,h;
 function resize(width,height){
   const d=Math.min(1.5,devicePixelRatio);w=width;h=height;
   canvas.width=w*d;canvas.height=h*d;c.scale(d,d);
   flakes=Array.from({length:Math.min(176,Math.max(70,Math.floor(w*h/6600)))},(_,i)=>({
     x:Math.random()*w,y:Math.random()*h,r:.62+Math.random()**2*2.55,v:8+Math.random()*26,a:i*1.33
   }));
 }
 function draw(time){
   c.clearRect(0,0,w,h);c.fillStyle='#f6fcff';
   for(const f of flakes){
     const x=f.x+12*Math.sin(f.a+time*.57),y=(f.y+time*f.v)%(h+8)-4;
     c.globalAlpha=(.39+.25*Math.cos(f.a+time*.68))*(Math.abs(x-w*.5)<w*.31?.48:1);
     c.beginPath();c.arc(x,y,f.r,0,Math.PI*2);c.fill();
   }
 }
 return {resize,draw};
}
