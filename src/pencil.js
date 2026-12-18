export function pencilMaker(K,base) {
  const {T,mesh,group,shade}=K;
  const colors={
    coral:['#ff4846','#c52036'],gold:['#ffc722','#df8018'],blue:['#308bfa','#2151bd']
  };
  const profiles=new Map();
  function turn(p,name,profile,color,x=0,rough=.34,metal=0,steps=40) {
    let geo=profiles.get(name);
    if(!geo) {
      geo=new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),steps);
      geo.rotateZ(-Math.PI/2);profiles.set(name,geo);
    }
    return mesh(p,geo,color,x,0,0,rough,metal);
  }
  const star=new T.Shape();
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5,r=i%2?3.6:7.4;
    star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
  }
  star.closePath();
  const goldStar=new T.ExtrudeGeometry(star,{depth:.48,bevelThickness:.48,bevelSize:.42,bevelSegments:2});
  return function pencil(item) {
    const node=group(base), radius=item.h/2, scale=radius/27.9;
    const p=group(node,0,0,0), l=-item.w/(2*scale), r=-l;
    p.scale.setScalar(scale);

    const [hue,pigment]=colors[item.model];
    turn(p,'lead',[[-29,0],[-29,10.5],[-2,2.6],[0,1.1],[0,0]],pigment,r,.47);
    turn(p,'cedar',[[-92,0],[-92,24.6],[-84,24.8],[-79,24.2],[-28,10.5],[-26,9.4],[-26,0]],
      '#ffd395',r,.73);
    turn(p,'rubber',[[0,0],[0,15],[1,20],[3.5,23],[7,24.2],[46,24.2],[46,0]],'#ff857d',l,.61);
    const barrel=turn(p,'barrel'+item.w,[[l+85,0],[l+85,25.1],[l+93,25.6],
      [r-94,25.6],[r-84,25.5],[r-80,24.25],[r-80,0]],hue,0,.27,.05,12);
    const geo=barrel.geometry,attr=geo.attributes.position;
    if(!geo.userData.sharpened) {
      for(let v=0;v<attr.count;v++) {
        const x=attr.getX(v);
        if(x>r-95) {
          const a=Math.atan2(attr.getY(v),attr.getZ(v));
          attr.setX(v,x+Math.cos(6*a)*4.7);
        }
      }
      geo.computeVertexNormals();geo.userData.sharpened=true;
    }
    turn(p,'brass',[[38,0],[38,23.9],[39.4,26.2],[41.5,26.7],[87,26.7],[90,25.2],[90,0]],
      '#ffbf53',l,.265,.7);
    for(const dx of [43,50,78,85])turn(p,'flute',[[-2,26.5],[-1,27.9],[1,27.9],[2,26.5]],
      '#ffcf6b',l+dx,.26,.63);
    turn(p,'line',[[62,26.5],[62,26.95],[65.5,26.95],[65.5,26.5]],'#a66d35',l,.24,.69);
    for(const dx of [104,112])turn(p,'band',[[0,25],[0,25.9],[3,25.9],[3,25]],
      '#fff0b8',l+dx,.25,.48,12);
    for(let k=0;k<3;k++)mesh(p,goldStar,'#fff0b1',r-169+21*k,0,25.45,.25,.36)
      .scale.setScalar(k===1?1:.7);
    return node;
  };
}


