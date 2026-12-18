// Locally modelled desktop props. All contact surfaces lie on the XY plane.
export function decor(K) {
  const {T,group,mesh,mat,box,ball,tube,shade} = K;
  const PI=Math.PI, TAU=2*PI, ivory='#fff4dd';
  const plant=group(), mug=group(), ruler=group(), eraser=group(), notepad=group();
  function thrown(parent,profile,color,rough=.24,metal=0) {
    const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),72);
    return mesh(parent,g.rotateX(PI/2),color,0,0,0,rough,metal);
  }
  function ring(parent,r,z,width,color,x=0,y=0,metal=0) {
    return mesh(parent,new T.TorusGeometry(r,width,10,r<20?36:80),color,x,y,z,.24,metal);
  }
  function relief(parent,shape,z,depth,bevel,color,rough=.4) {
    const geo=new T.ExtrudeGeometry(shape,{
      depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,
      bevelSegments:3,curveSegments:10,steps:1
    });
    return mesh(parent,geo,color,0,0,z,rough);
  }

  // A thick glazed rim, a small exposed foot and a bed of pebbles.
  shade(plant,0,0,.4,182,182,91,20,.47);
  thrown(plant,[[0,0],[80,0],[84,1],[88,4],[88,8],[84,10],[0,10]],'#ca6452',.47);
  thrown(plant,[[0,7],[84,7],[89,8],[95,11],[99,16],[104,25],[109,38],
    [117,65],[118,71],[116,74],[109,74],[108,62],[0,62]],'#ff957d');
  thrown(plant,[[108,63],[116,63],[121,64],[124,67],[125,72],[124,76],[121,80],
    [116,82],[111,82],[107,80],[105,76],[105,71],[108,63]],ivory,.22);
  ring(plant,115.5,60,1.5,'#ffcf9e');
  thrown(plant,[[0,62],[108,62],[107,70],[95,71],[0,72]],'#664237',.9);
  for(let i=0;i<10;i++) {
    const a=(i+.5)*TAU/10+.12, r=96+2*Math.sin(11*i);
    ball(plant,r*Math.cos(a),r*Math.sin(a),70,7+i%5,8-i%4,4+i%3,
      ['#ad7051','#da9365','#744d40','#ffcb85','#995942'][i%5],.72).rotation.z=a;
    if(i%2===0) ball(plant,99*Math.cos(a+.1),99*Math.sin(a+.1),71,4,6,4,'#eab78b',.7);
  }

  // Sweep plump, grooved cross-sections along gently curved stems. The
  // vertex colours shade each leaf from the shaded base to its waxy tip.
  const wax=mat('#fff',.315).clone();
  wax.vertexColors=true;
  function leaf(length,rise,width,thick,arch,hue,tip) {
    const positions=[], colors=[], indices=[], steps=19, sides=20;
    const dark=new T.Color('#186459'), light=new T.Color(hue), end=new T.Color(tip);
    for(let i=0;i<=steps;i++) {
      const t=i/steps, curve=Math.sin(PI*t);
      const w=width*(.47+.84*t)*curve**.57, h=thick*(.7+.48*t)*curve**.59;
      const x=length*t, z=rise*t+arch*curve;
      const slope=(rise+arch*PI*Math.cos(PI*t))/length, norm=Math.hypot(1,slope);
      for(let j=0;j<sides;j++) {
        const a=TAU*j/sides, b=Math.cos(a), c=Math.sin(a);
        const lift=h*(b-.26*Math.max(0,b)**12);
        positions.push(x-lift*slope/norm,w*c,z+lift/norm);
        const col=dark.clone().lerp(light,Math.min(1,.12+1.12*t))
          .lerp(end,Math.max(0,(t-.77)/.23)**1.8).multiplyScalar(.9+.15*b);
        colors.push(col.r,col.g,col.b);
        if(i<steps) {
          const m=i*sides+j,n=i*sides+(j+1)%sides;
          if(i>0) indices.push(m,m+sides,n);
          if(i<steps-1) indices.push(n,m+sides,n+sides);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  // Alternating broad outer leaves and more upright inner leaves.
  const rows=[
    [10,114,44,30,18,4,66,.12,['#4bbb83','#71cd91','#4fc39a']],
    [8,96,65,33,20,4,68,.44,['#58cb99','#88d889','#70cf90']],
    [6,71,78,29,19,2,76,.12,['#99dc74','#75d987','#8cd876']],
    [4,44,87,26,17,1,84,.78,['#a1df72','#85d975','#a2df75']],
    [3,19,88,17,13,0,94,.14,['#c2eb75','#ade465','#c1e970']]
  ];
  for(const [count,len,rise,w,h,arch,z,offset,palette] of rows) {
    for(let i=0;i<count;i++) {
      const geometry=leaf(len*(1+.04*Math.sin(i*5)),rise+4*Math.sin(i*9),w,h,arch,
        palette[i%3],i%3===1?'#ffbf83':'#dce97f');
      mesh(plant,geometry,wax,0,0,z).rotation.z=TAU*i/count+offset;
    }
  }
  ball(plant,0,0,157,13,13,17,'#a0d868');

  // Mint saucer and an ivory porcelain cup.
  shade(mug,0,0,.4,193,193,96,17,.42);
  thrown(mug,[[0,0],[76,0],[81,1],[83,3],[83,5],[88,6],[107,9],
    [119,13],[127,18],[130,22],[130,25],[128,28],[125,29],[121,28],
    [112,24],[94,18],[77,15],[66,13],[0,13]],'#68cfc4',.22);
  ring(mug,123,28,1.3,'#deffed');
  ring(mug,74,14.5,1.45,'#51b1b2');
  shade(mug,0,0,13.4,128,128,64,9,.4);
  tube(mug,[[83,5,87],[97,9,88],[112,10,85],[123,6,78],[125,1,68],
    [120,-5,58],[109,-10,51],[91,-12,45],[71,-11,42]],9.5,ivory,.21);
  thrown(mug,[[0,13],[46,13],[51,14],[54,16],[55,21],[65,26],[73,34],[79,44],
    [84,58],[88,76],[91,100],[91,104],[90,107],[88,109],[85,109.5],
    [82,108],[81,105],[81,99],[79,82],[0,81]],ivory,.18);
  ring(mug,90.3,95,1.3,'#ffba60',0,0,.35);
  thrown(mug,[[0,91],[82,91],[81,101],[79,100],[76,99],[0,99]],'#7e4029',.35);
  thrown(mug,[[0,98],[76,98],[76,99.1],[74,99.4],[0,99.4]],'#db8d47',.4);
  thrown(mug,[[0,99.3],[71,99.3],[70,99.75],[64,99.8],[0,99.8]],'#b86532',.39);
  const cream='#fff4d4';
  function heart() {
    const s=new T.Shape();
    s.moveTo(0,16);
    s.bezierCurveTo(-13,40,-45,30,-37,4);
    s.bezierCurveTo(-32,-12,-11,-22,0,-36);
    s.bezierCurveTo(11,-22,32,-12,37,4);
    s.bezierCurveTo(45,30,13,40,0,16);
    return s;
  }
  const froth=group(mug,0,3,0);
  froth.rotation.z=-.12;
  const foamShapes=[heart()];
  for(const sign of [-1,1]) {
    for(const [x,y,base] of [[38,25,43],[50,20,53]]) {
      const s=new T.Shape();
      s.moveTo(sign*x,y);
      s.bezierCurveTo(sign*(x+23),-4,sign*25,-base,sign*1,-base);
      s.bezierCurveTo(sign*20,-base+9,sign*(x+10),-7,sign*x,y);
      foamShapes.push(s);
    }
  }
  const tail=new T.Shape();
  tail.moveTo(-3,-30);
  tail.bezierCurveTo(-3,-46,0,-58,7,-64);
  tail.bezierCurveTo(4,-54,2,-41,3,-30);
  foamShapes.push(tail);
  relief(froth,foamShapes,100.1,.3,.25,cream,.62).castShadow=false;
  for(const [x,y,r] of [[49,35,4],[56,29,1.7],[-28,-52,2],[-37,-49,3.3],[-43,-41,1.4],
    [-14,60,2.5],[-7,62,1.3],[54,-29,2]]) {
    ball(mug,x,y,99.85,r,r,.9,'#ffdfa6',.45).castShadow=false;
  }

  // A solid ruler with a bored hanging hole, raised ticks and moulded numerals.
  shade(ruler,0,0,.4,354,74,10,7,.36);
  const body=new T.Shape();
  body.moveTo(-166,-37);
  body.lineTo(166,-37); body.quadraticCurveTo(177,-37,177,-26);
  body.lineTo(177,26); body.quadraticCurveTo(177,37,166,37);
  body.lineTo(-166,37); body.quadraticCurveTo(-177,37,-177,26);
  body.lineTo(-177,-26); body.quadraticCurveTo(-177,-37,-166,-37);
  const hole=new T.Path();
  hole.absarc(147,0,13.5,0,TAU,true);
  body.holes.push(hole);
  relief(ruler,body,3,5,3,'#76c8ec',.29);
  ring(ruler,14,10.8,1.65,'#b6ebff',147,0);
  const ticks=[], ink='#29689a';
  for(let i=0;i<=30;i++) {
    const x=-158+i*9, w=i%5===0?1.4:.68, y=i%5===0?10:i%2===0?18:21;
    const s=new T.Shape();
    s.moveTo(x-w,32); s.lineTo(x+w,32); s.lineTo(x+w,y);
    s.quadraticCurveTo(x,y-1.6,x-w,y); s.closePath();
    ticks.push(s);
  }
  relief(ruler,ticks,11.1,.45,.31,ink,.36);
  const nums=[
    [[0,6],[-4,4],[-4,-4],[0,-6],[4,-4],[4,4],[0,6],[-2.5,5.5]],
    [[-4,2],[0,6],[0,-6]],
    [[-4,3],[-2,6],[3,5],[4,2],[1,-2],[-4,-6],[4,-6]],
    [[-4,4],[0,6],[4,4],[3,1],[0,0],[4,-2],[3,-5],[-1,-6],[-4,-4]],
    [[2,-6],[2,6],[-5,-2],[5,-2]],
    [[4,6],[-3,6],[-4,0],[1,1],[4,-1],[3,-5],[-1,-6],[-4,-5]],
    [[3,6],[0,5],[-3,2],[-4,-3],[-2,-6],[2,-6],[4,-3],[2,0],[-1,0],[-4,-2]]
  ];
  nums.forEach((n,i)=>tube(ruler,n.map(([x,y])=>[x-158+i*45,y-3,11.1]),1.26,ink));
  box(ruler,-19,-26,11.1,289,3,2,1.1,'#bfeaff');

  // A watermelon-coloured eraser in a green daisy sleeve.
  shade(eraser,0,0,.4,122,66,10,9,.38);
  box(eraser,0,0,15.85,130,70,27,10,'#ff7a91',.7);
  box(eraser,13,0,15.85,74,73,31,8,'#2dbc92',.48);
  for(const x of [-18,44]) box(eraser,x,0,15.85,31.7,73.7,4,8.35,'#abf0bc',.38).rotation.y=PI/2;
  for(let i=0;i<8;i++) {
    const a=TAU*i/8;
    ball(eraser,13+12*Math.cos(a),12*Math.sin(a),31.4,8.3,5,1.85,ivory,.48).rotation.z=a;
  }
  ball(eraser,13,0,32,8,8,3.2,'#ffbc28',.32);

  function paperclip(color,metal) {
    const p=group(), wire=mat(color,.22,metal);
    shade(p,0,0,.4,20,49,10,5,.22);
    const points=[[-11.2,5,2.1],[-11.2,-16.5,2.1],[ -8,-24.5,2.1],[0,-27.7,2.1],
      [8,-24.5,2.1],[11.2,-16.5,2.1],[11.2,18.8,2.1],[8.6,25,2.1],[2.45,27.55,2.1],
      [-3.74,25,2.3],[-6.3,18.8,2.5],[-6.3,-12.6,2.8],[-4.5,-17,2.7],
      [-.1,-18.8,2.5],[4.3,-17,2.5],[6.1,-12.6,2.5],[6.1,9.5,3.1]];
    tube(p,points,2.1,wire);
    for(const point of [points[0],points[points.length-1]]) ball(p,...point,2.1,2.1,2.1,wire);
    return p;
  }
  const clip1=paperclip('#ff6654',.34), clip2=paperclip('#ffb52b',.61);

  // Layered sticky notes, the underside of the lifted corner, and a domed sticker.
  shade(notepad,0,0,.4,185,186,9,11,.36);
  for(const [bottom,d,w,col] of [[0,5,190,'#f4b74d'],[5,7,189,'#ffda68'],[12,4,190,'#ffc556'],
    [16,6,189,'#ffe375'],[22,3,190,'#ffcd52'],[25,2,189,'#ffde68']]) {
    box(notepad,0,0,bottom+d/2,w,w,d,6,col,.68);
  }
  const paper=new T.Shape();
  paper.moveTo(-87,-94); paper.lineTo(46,-94); paper.lineTo(94,-46); paper.lineTo(94,87);
  paper.quadraticCurveTo(94,94,87,94); paper.lineTo(-87,94); paper.quadraticCurveTo(-94,94,-94,87);
  paper.lineTo(-94,-87); paper.quadraticCurveTo(-94,-94,-87,-94);
  relief(notepad,paper,27.4,.95,.45,'#ffea81',.72);
  const fold=new T.Shape();
  fold.moveTo(46,-94); fold.lineTo(94,-46); fold.lineTo(51,-46);
  fold.quadraticCurveTo(46,-46,46,-51); fold.closePath();
  const corner=relief(notepad,fold,29.3,.5,.5,'#fff4ad',.7);
  const attr=corner.geometry.attributes.position;
  for(let i=0;i<attr.count;i++) {
    const u=Math.max(0,(140-attr.getX(i)+attr.getY(i))/48);
    attr.setZ(i,attr.getZ(i)+8*u**1.7);
  }
  corner.geometry.computeVertexNormals();
  const sticker=group(notepad,-3,5,29);
  sticker.rotation.z=.13;
  const contour=heart().getSpacedPoints(80).slice(0,-1);
  const pos=[], idx=[], n=contour.length;
  const heights=[[.88,0],[.98,1],[1,3],[.98,6],[.89,9],[.67,12],[.4,14],[.15,15],[0,15.2]];
  heights.forEach(([size,z],i)=>{
    contour.forEach(({x,y},j)=>{
      pos.push(x*size,y*size,z);
      if(!i)return;
      const a=(i-1)*n+j, b=(i-1)*n+(j+1)%n;
      idx.push(a,b,a+n);
      if(i<heights.length-1) idx.push(b,b+n,a+n);
    });
  });
  const dome=new T.BufferGeometry();
  dome.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  dome.setIndex(idx); dome.computeVertexNormals();
  mesh(sticker,dome,'#ff5058',0,0,0,.21);
  return {plant,mug,ruler,eraser,clip1,clip2,notepad};
}
