// 每个书脊纹章都是独立的小型珐琅模型。
export function bookAssets(K,A){
  const {T,group,box,tube,mesh,shade}=K;
  const {PI,sides,ivory,gilt,rose,milkGreen,daisyWhite,ball,loft,emboss,polygon,petal,daisy,glint}=A;
  const editions={
    daisy:[0,'#38b99f','#158875'], fruit:[1,'#fa826f','#ce6656'],
    planet:[2,'#ffbf32','#ea891d'], boat:[3,'#57b4eb','#3d75bc'],
    cat:[4,'#ef5648','#bb2f36'], moon:[5,'#9875dc','#744abc'],
    rainbow:[6,'#ffc456','#e69534']
  };
  // Wide books lie flat. The embossed cover has a 2-unit relief so a
  // second book or the shaft of a pencil can rest at z=50.
  function notebook(base,{model,w,h},art,cover,edge){
    const b=group(base),W=w*.5,H=h*.5;
    b.name='notebook.'+model;
    box(b,1,0,3,w-2,h,6,7,edge,.58);
    box(b,3,0,23.5,w-17,h-11,36,4,'#ffefd2',.73);
    for(const z of [10,14,20,27,30,36]){
      box(b,W-5.5,0,z,1,h-19,.85,.2,'#ecc798',.76);
      box(b,5,-H+5.5,z,w-29,1,.85,.2,'#ecc798',.76);
    }
    box(b,1,0,44.5,w-2,h,7,7,cover,.41);
    box(b,-W+8,0,24,16,h,48,6,edge,.42);
    box(b,-W+17,0,47,2.4,h-7,2.6,.9,edge);
    box(b,-W+21,0,47,1.5,h-7,2.8,.75,gilt);
    for(const sign of sides){
      for(const y of [H-24,H-30]){
        box(b,-W+7.9,sign*y,24,16.6,2.7,48.8,2,art%2?ivory:gilt,.38);
      }
      box(b,10,sign*(H-13),48,w-54,2,1,.5,gilt);
      box(b,10,sign*(H-18),48,w-61,1,1,.5,gilt);
      const offset=sign*h*.272;
      box(b,10,offset,48,7,7,2,1,gilt).rotation.z=PI/4;
      for(const x of [-19,19])ball(b,10+x,offset,48,2.1,2.1,1,gilt);
    }
    // A silk page marker tucked into the page block.
    box(b,W*.57,-H+4,17,14,9,1.8,.3,art===1?'#659f88':'#e9664d');
    box(b,W*.57,-H,11.5,14,1.5,12,.6,art===1?'#659f88':'#e9664d');
    const patch=group(b,10,0,48);
    const k=Math.min((w-55)/85,h/164);
    patch.scale.set(k,k,.106);
    const badge=insignia(patch,art);
    badge.position.z=.2;
    return b;
  }
  function book(base,{model,w,h}) {
    const [art,cover,edge]=editions[model];
    if(w>116)return notebook(base,{model,w,h},art,cover,edge);
    const node=group(base), b=group(node);
    node.name='book.'+model;
    // 书脊、封面与书页同用一套截面，书徽和饰钉保持原有比例。
    const sx=(w-4)/86.3,sy=(h-4)/315,sz=Math.min(.78,sx*.92);
    b.scale.set(sx,sy,sz); b.position.z=23*sz;
    // Contact shadows belong on the support plane. The stage owns them.
    for(const s of sides) box(b,39.6*s,0,-7,5.8,315,32,2.8,edge,.55);
    box(b,0,-2,-7,75,308,31,4,'#ffe6b6',.79);
    for(const z of [-11,-5,2]) box(b,0,-155.6,z,70,1.35,1.15,.55,'#d7a978',.8);
    loft(b, [[3,0,78,306,6],[6,0,85,313,7],[12,0,85.5,314,8],
      [21,0,81,315,9],[26,0,72,314,9],[29,0,59,313,9],
      [31.2,0,40,312,7],[32.1,0,14,310,6]],cover,.41);
    const band=(y,r,col)=>tube(b,[[-40,y,21],[-36,y,25.9],[-29,y,29],
      [-20,y,31],[-8,y,32],[8,y,32],[20,y,31],[29,y,29],[36,y,25.9],[40,y,21]],r,col,.31);
    for(const s of sides) {
      band(s*120,4.1,art%2?ivory:gilt);
      band(s*106,1.8,gilt);
      band(s*134,1.65,edge);
      const diamond=group(b,0,s*77,32.5);
      diamond.scale.set(1/sx,1/sy,1);
      box(diamond,0,0,0,7.4,7.4,3,1.35,gilt).rotation.z=PI/4;
      for(const x of [-16,16]) ball(diamond,x*sx,0,-.8,2.15,2.15,1.55,gilt);
    }
    const k=Math.min((w-9)/70,(h-12)/166);
    insignia(b,art).scale.set(k/sx,k/sy,1);
    return node;
  }
  function insignia(parent, index) {
    const g = group(parent, 0, 1, 30.8);
    if (index === 0) {
      tube(g, [[-2,10,1],[3,-9,1],[1,-31,1]], 2.4, '#366955');
      petal(g,-8,-19,2,14,6.6,3.8,-.61,milkGreen);
      petal(g,12,-10,2,13,6.1,3.6,.72,'#398461');
      daisy(g,-1,11,3,24,7);
    } else if (index === 1) {
      // 釉面橘子与蒂叶。
      ball(g,0,-6,2,24,23,11,'#ffab25',.29);
      tube(g,[[-1,15,5],[-4,24,4],[-9,28,3]],1.9,'#854d33');
      petal(g,9,21,5,15,7,5,.48,'#3aa880');
      petal(g,-14,2,10,5.3,2,1.2,1.05,ivory);
      for (const [x,y] of [[8,-18],[14,-12],[15,-19]]) ball(g,x,y,10,1.45,1.45,1.32,'#ed771d');
    } else if (index === 2) {
      // 星环从小行星后方绕回来。
      ball(g,0,0,2,21.8,21.8,11.5,'#f5676f',.26);
      const orbit = mesh(g,new T.TorusGeometry(29.7,3.7,9,48),ivory,0,0,1,.23);
      orbit.rotation.order='ZXY';
      orbit.rotation.z=.48;
      orbit.rotation.x=-1.28;
      orbit.scale.y=.59;
      glint(g,17,25,1,7,ivory); glint(g,-19,-25,1,5,ivory);
    } else if (index === 3) {
      polygon(g,[[-2,32],[-2,-4],[-25,-4]],1,ivory,1.9,3);
      polygon(g,[[5,22],[23,-4],[5,-4]],1,'#ffcb4a',1.9,3);
      polygon(g,[[-25,-11],[25,-11],[15,-23],[-15,-23]],.7,rose,2.3,3.2);
      for (const x of [-10, 0, 10]) ball(g,x,-16,6.4,2,2,1.5,ivory);
      tube(g,[[-22,-30,1],[-11,-33,1],[0,-30,1],[11,-33,1],[22,-30,1]],2.1,ivory);
    } else if (index === 4) {
      // 猫脸书徽的鼻子和眼睛都是独立凸起的小零件。
      for (const s of sides) {
        polygon(g,[[s*22,4],[s*22,25],[s*6,16]],3,ivory,3,4);
        polygon(g,[[s*19,9],[s*20,21],[s*10,14]],10,'#ff9784',1.4,1);
      }
      ball(g,0,-3,5,28,23,10,ivory,.34);
      for (const s of sides) {
        ball(g,s*11,-2,14,2.75,3.55,1.9,'#573836',.18);
        ball(g,s*17,-9,12.8,4.3,2.4,1.5,'#ff9d88');
        tube(g,[[0,-7,15],[s*2.6,-10,15],[s*6,-8,15]],1.18,'#6b4035');
      }
      for(const x of [-6,0,6]) ball(g,x,x ? 14 : 13,11,1.85,x ? 3.8 : 5.2,1.4,'#eca456');
      ball(g,0,-6,15,2.5,1.7,1.45,'#744437');
    } else if (index === 5) {
      const crescent = new T.Shape();
      crescent.moveTo(2,25);
      crescent.bezierCurveTo(-35,23,-30,-29,1,-25);
      crescent.quadraticCurveTo(17,-25,23,-10);
      crescent.bezierCurveTo(-2,-16,-12,7,2,25);
      emboss(g,crescent,1,'#ffcf56',2,3);
      glint(g,14,13,2,10,ivory);
      glint(g,22,29,1,4.5,ivory);
      glint(g,-19,-25,1,5.5,ivory);
    } else {
      // 彩虹与云朵。
      ['#ff765d','#ffcc4a','#9b84d4'].forEach((color,j) => {
        const geo = new T.TorusGeometry(26-j*7.4,4.2,10,28,PI);
        mesh(g,geo,color,0,-7,1.3,.29);
      });
      for (const s of sides) {
        ball(g,s*19,-11,4,14,7.7,5,daisyWhite);
        ball(g,s*21,-6,5,8.3,8,5,daisyWhite);
      }
      glint(g,-22,24,1,5,ivory);
    }
    return g;
  }
  function contour(w,h,r,p=new T.Shape()) {
    const x=w/2-r,y=h/2-r;
    p.absarc(x,y,r,0,PI/2); p.absarc(-x,y,r,PI/2,PI);
    p.absarc(-x,-y,r,PI,PI*1.5); p.absarc(x,-y,r,PI*1.5,PI*2);
    p.closePath(); return p;
  }
  function shelf(rack,w,h) {
    shade(rack,0,-3,.42,w+60,h+60,32,16,.35);
    loft(rack, [[1,0,w+50,h+50,28],[3,0,w+64,h+64,33],[9,0,w+68,h+68,34],
      [12,0,w+64,h+64,32],[14,0,w+54,h+54,27]],'#c66c44');
    box(rack,0,0,14,w+24,h+24,6,3,'#905243',.65);
    const frame=contour(w+52,h+52,24);
    frame.holes.push(contour(w+14,h+14,17,new T.Path()));
    emboss(rack,frame,13,'#ffc47d',7,5,.38);
    for(const s of sides) for(const t of sides) {
      const screw=group(rack,s*(w/2+14),t*(h/2+13),25.5);
      ball(screw,0,0,-.7,7.5,7.5,2.4,'#c78548',.36,.14);
      ball(screw,0,0,.45,6,6,3,gilt);
      box(screw,0,0,3.4,7.9,1.6,.74,.35,'#95522f').rotation.z=.35*s*t;
    }
  }
  function tray(root,w,h) {
    shade(root,0,-2,.45,w+26,h+21,24,10,.32);
    loft(root,[[.1,0,w+20,h+16,22],[2,0,w+30,h+26,27],[5,0,w+30,h+26,27],
      [7.1,0,w+23,h+20,23],[8,0,w+16,h+14,20]],'#e5a361',.58);
    const rim=contour(w+14,h+11,20);
    rim.holes.push(contour(w+9,h+6,18,new T.Path()));
    emboss(root,rim,7.6,'#ffcd86',.67,.1,.5);
    // 断续细木纹沿长边，垫子上不画放书位置。
    for(let i=0;i<12;i++) {
      const x=-w/2+18+(i*191)%356,y=h*.45-i*h*.081;
      tube(root,[[x,y,7.75],[x+59,y-1,7.75],[x+138,y+2,7.75],
        [x+201,y-.8,7.75],[x+236,y,7.75]],.72,i%2?'#da924e':'#efb373',.76).castShadow=false;
    }
  }
  function stop(parent) {
    const p=group(parent);
    const button=new T.MeshStandardMaterial({color:'#29b691',roughness:.25,metalness:.17,
      emissive:'#24d994',emissiveIntensity:0});
    shade(p,0,0,.4,42,176,14,8,.39);
    box(p,0,0,5,43,179,13,15,'#b4683b',.39);
    box(p,0,0,11,42,175,13,15,'#fcaf49',.34);
    box(p,16,0,18,10,195,24,5,gilt);
    for(const s of sides) {
      box(p,-4,s*52,18,9,47,6,4.5,'#db8333');
      box(p,-4,s*52,19.8,5,41,5,2.5,ivory);
    }
    ball(p,0,0,20,24,24,10,gilt);
    const grip=group(p,0,0,27);
    ball(grip,0,0,0,20,20,9,button);
    tube(grip,[[-4,-9,8.5],[4.8,0,9.4],[-4,9,8.5]],3.35,ivory);
    return {p,button,grip};
  }
  return {book,shelf,tray,stop};
}
