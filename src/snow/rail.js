import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TRACK, HALF, PARK } from './spec.js';

const pi=Math.PI,TAU=2*pi,railTop=.079,gauge=.258;
const {sin,cos}=Math;
const gold='#ffc15b',dark='#172238',ruby='#df222b',wine='#882036',cream='#ffe5a2';
const pine='#08726d',ice='#f3fbff',light='#fff5a6';
const sides=[-1,1];
const clamp=x=>Math.min(1,Math.max(0,x));

function group(parent,x=0,y=0,z=0){
  const g=new T.Group();
  g.position.set(x,y,z);parent?.add(g);
  return g;
}
function mesh(parent,geo,mat,shadow=false){
  const obj=new T.Mesh(geo,mat);
  obj.castShadow=shadow;
  obj.receiveShadow=!mat.isMeshBasicMaterial;
  parent.add(obj);
  return obj;
}

// Bake colour and local transforms only within one rigid part. For example,
// each cab, window set, crank, and axle can still move independently.
function build(parent){
  const surfaces=new Map();
  function put(geo,x,y,z,color,material='paint'){
    if(!surfaces.has(material))surfaces.set(material,[]);
    const part={geo,x,y,z,color};
    surfaces.get(material).push(part);
    return geo;
  }
  function box(x,y,z,w,h,d,color,r=0,material){
    return put(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z,color,material);
  }
  function disk(x,y,z,r,h,color,axis='y',material,bottom=r,n=24){
    const g=put(new T.CylinderGeometry(r,bottom,h,n),x,y,z,color,material);
    if(axis==='x')g.rotateZ(-pi/2);
    if(axis==='z')g.rotateX(pi/2);
    return g;
  }
  function sphere(x,y,z,a,b,c,color,material){
    return put(new T.SphereGeometry(1,14,9).scale(a,b,c),x,y,z,color,material);
  }
  function ring(x,y,z,r,t,color,axis='x'){
    const g=put(new T.TorusGeometry(r,t,6,24),x,y,z,color,'metal');
    if(axis==='x')g.rotateY(pi/2);
    if(axis==='y')g.rotateX(pi/2);
    return g;
  }
  function finish(){
    for(const [type,parts] of surfaces){
      const arrays=parts.map(({geo,x,y,z,color})=>{
        geo.deleteAttribute('uv');
        if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
        const c=new T.Color(color),rgb=new Float32Array(geo.attributes.position.count*3);
        for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
        geo.setAttribute('color',new T.BufferAttribute(rgb,3));
        return geo.translate(x,y,z);
      });
      const lit=type==='lit',metal=type==='metal';
      const mat=lit?new T.MeshBasicMaterial({vertexColors:true}):
        new T.MeshStandardMaterial({vertexColors:true,roughness:metal?.28:.46,metalness:metal?.42:.035});
      mesh(parent,mergeGeometries(arrays),mat,!lit);
    }
    surfaces.clear();
    return parent;
  }
  return {box,disk,sphere,ring,finish};
}

// The railway sits nearly flush with the snow so a carried piece can cross
// it. The lighted peg pairs only mark track covered by the rule's blockers.
function railway(root){
  const ties=90,p=new T.Object3D(),color=new T.Color();
  const track=group(root);
  const make=(geo,material,count)=>{
    const m=new T.InstancedMesh(geo,material,count);
    m.receiveShadow=!material.isMeshBasicMaterial;
    track.add(m);
    return m;
  };
  const sleepers=make(new RoundedBoxGeometry(.148,.057,.846,1,.016),
    new T.MeshStandardMaterial({roughness:.72}),ties);
  // Flush brass pin caps. Their matrices never move unless the local
  // obstruction changes or a lit peg pulses.
  const lamps=make(new T.CircleGeometry(.034,10).rotateX(-pi/2),
    new T.MeshBasicMaterial(),ties*2);
  const wood=['#784339','#9e5940','#945139','#894331','#a35b3e'];
  const samples=[];
  for(let i=0;i<ties;i++){
    const a=i*TAU/ties,x=cos(a),z=sin(a);
    samples.push({x:x*TRACK,z:z*TRACK});
    p.position.set(x*TRACK,.011,z*TRACK);p.rotation.y=pi/2-a;p.updateMatrix();
    sleepers.setMatrixAt(i,p.matrix);
    sleepers.setColorAt(i,color.set(wood[i%wood.length]));
    for(let side=0;side<=1;side++){
      const r=TRACK+(side*2-1)*.353;
      p.position.set(x*r,.042,z*r);p.updateMatrix();
      lamps.setMatrixAt(i*2+side,p.matrix);
      lamps.setColorAt(i*2+side,color.set('#edb662'));
    }
  }
  sleepers.castShadow=true;
  lamps.instanceMatrix.setUsage(T.DynamicDrawUsage);
  lamps.instanceColor.setUsage(T.DynamicDrawUsage);
  const steel=new T.MeshStandardMaterial({color:'#ffcf87',metalness:.48,roughness:.27});
  const edge=new T.MeshStandardMaterial({color:'#714537',metalness:.20,roughness:.44});
  for(const side of sides){
    const radius=TRACK+side*gauge;
    const flange=mesh(track,new T.TorusGeometry(radius,.034,8,180),edge);
    flange.rotation.x=-pi/2;flange.position.y=.037;
    const rail=mesh(track,new T.TorusGeometry(radius,.023,8,180),steel);
    rail.rotation.x=-pi/2;rail.position.y=railTop-.023;
  }
  const lit=new Uint8Array(ties),last=new Uint8Array(ties);
  const peg=new T.Color('#edb662'),warning=new T.Color('#ff5c12');
  let active=false;
  return (blocked,time,reduce)=>{
    if(!blocked.length&&!active)return;
    active=blocked.length>0;lit.fill(0);
    for(const b of blocked){
      const phi=(b.angle||0)*pi/180,c=cos(phi),s=sin(phi);
      for(let i=0;i<ties;i++){
        const dx=samples[i].x-b.x,dz=samples[i].z-b.y;
        const u=Math.max(0,Math.abs(c*dx+s*dz)-b.w/2);
        const v=Math.max(0,Math.abs(c*dz-s*dx)-b.h/2);
        const distance=b.shape==='ball'?Math.hypot(dx,dz)-b.w/2:Math.hypot(u,v);
        if(distance<HALF+.23)lit[i]=1;
      }
    }
    const pulse=reduce?1:.5+.5*sin(time*4);
    color.copy(warning).lerp(peg,.72*pulse);
    for(let i=0;i<ties;i++){
      if(!(lit[i]||last[i]))continue;
      last[i]=lit[i];
      p.scale.setScalar(lit[i]?1.85+pulse:1);
      for(let side=0;side<2;side++){
        const j=i*2+side,r=1+(side*2-1)*.353/TRACK;
        p.position.set(samples[i].x*r,lit[i]?.071:.042,samples[i].z*r);
        p.updateMatrix();
        lamps.setMatrixAt(j,p.matrix);lamps.setColorAt(j,lit[i]?color:peg);
      }
    }
    lamps.instanceMatrix.needsUpdate=lamps.instanceColor.needsUpdate=true;
  };
}

function locomotive(g){
  const {box,disk,ring,sphere,finish}=build(g);
  // Red enamel boiler with brass bands, dark smoke box and a domed lamp.
  disk(.19,.523,0,.242,.82,ruby,'x');
  for(const x of [-.12,.175,.407])disk(x,.523,0,.249,.033,gold,'x','metal');
  disk(.563,.523,0,.249,.144,dark,'x');
  ring(.628,.523,0,.223,.017,gold);
  disk(.646,.523,0,.186,.037,'#2a3d58','x');
  for(let j=0;j<8;j++){
    const a=j*pi/4;
    sphere(.666,.523+.171*cos(a),.171*sin(a),.011,.014,.014,gold,'metal');
  }
  disk(.681,.523,0,.121,.088,gold,'x','metal');
  sphere(.724,.523,0,.034,.091,.091,'#fffac2','lit');
  // Tall bell-mouth stack and inset soot-black mouth.
  disk(.414,.751,0,.115,.082,'#283248');
  disk(.414,.856,0,.091,.189,dark,'y','paint',.088);
  disk(.414,.807,0,.097,.029,gold,'y','metal');
  disk(.414,.99,0,.149,.122,'#243448','y','paint',.088);
  disk(.414,1.05,0,.157,.045,gold,'y','metal');
  disk(.414,1.08,0,.154,.032,dark);
  disk(.414,1.097,0,.111,.004,'#090e19');
  // Brass steam dome and handrails.
  disk(.016,.755,0,.095,.136,gold,'y','metal');
  sphere(.016,.826,0,.095,.066,.095,gold,'metal');
  for(const s of sides){
    disk(.18,.444,s*.262,.018,.78,gold,'x','metal');
    for(const x of [-.115,.46])disk(x,.444,s*.234,.023,.081,gold,'z','metal');
    disk(.588,.328,s*.274,.039,.09,'#fff4a1','x','lit');
  }
  // Cabin has a gold surround, crossed mullions and a curved snowy crown.
  box(-.435,.583,0,.558,.606,.664,ruby,.052);
  box(-.437,.68,0,.603,.414,.699,wine,.045);
  for(const s of sides){
    box(-.436,.677,s*.348,.468,.317,.036,gold,.042,'metal');
    box(-.436,.678,s*.368,.391,.238,.015,light,.017,'lit');
    box(-.434,.68,s*.38,.03,.256,.02,wine);
    box(-.434,.681,s*.38,.393,.03,.02,wine);
    box(-.195,.626,s*.36,.034,.469,.033,gold,.01,'metal');
    disk(-.13,.766,s*.211,.091,.055,gold,'x','metal');
    disk(-.096,.766,s*.211,.066,.014,light,'x','lit');
  }
  box(-.437,.897,0,.669,.05,.726,gold,.015,'metal');
  box(-.437,.936,0,.698,.092,.77,'#15515a',.04);
  box(-.437,.986,0,.655,.072,.746,ice,.035);
  sphere(-.44,1.014,0,.308,.041,.334,ice);
  // Snowplough, buffers and the enamel footplate.
  box(.703,.176,0,.111,.203,.654,wine,.035).rotateZ(.18);
  for(let i=-2;i<=2;i++)box(.764,.17,i*.108,.038,.18,.045,cream,.012).rotateZ(.18);
  box(.728,.243,0,.157,.095,.71,ruby,.033);
  for(const s of sides)disk(.777,.27,s*.247,.053,.056,dark,'x');
  return finish();
}

function carriage(g){
  const {box,sphere,finish}=build(g);
  box(0,.536,0,1.18,.516,.666,pine,.056);
  box(0,.465,0,1.195,.04,.685,gold,.01,'metal');
  box(0,.787,0,1.226,.071,.709,gold,.022,'metal');
  for(const side of sides){
    for(const x of [-.364,0,.364]){
      box(x,.624,.341*side,.304,.241,.038,gold,.019,'metal');
      box(x,.626,.362*side,.248,.186,.018,light,.01,'lit');
      box(x,.624,.373*side,.023,.207,.017,pine);
    }
    for(const z of [-.153,.153])
      box(.588*side,.62,z,.026,.214,.223,'#ffdb6f',.011,'lit');
    box(0,.386,.33*side,1.065,.018,.02,'#0c554c');
  }
  box(0,.84,0,1.266,.08,.755,'#164a50',.037);
  box(0,.888,0,1.234,.081,.733,ice,.04);
  sphere(0,.923,0,.583,.04,.347,ice);
  return finish();
}

function parcels(g){
  const {box,ring,sphere,finish}=build(g);
  box(0,.404,0,1.163,.291,.682,wine,.04);
  for(const side of sides){
    box(0,.407,side*.338,1.16,.178,.043,ruby,.019);
    for(const x of [-.487,0,.487])box(x,.414,side*.36,.051,.26,.038,gold,.012,'metal');
  }
  box(0,.536,0,1.21,.055,.722,gold,.02,'metal');
  function parcel(x,z,w,h,d,color,ribbon,a){
    const c=cos(a),s=sin(a);
    function cell(y,width,height,depth,col,r){
      box(x,.546+y,z,width,height,depth,col,r).rotateY(a);
    }
    cell(h/2,w,h,d,color,.022);
    cell(h-.039,w+.022,.08,d+.022,color,.018);
    cell(h/2+.012,w+.03,h,.069,ribbon,.009);
    cell(h/2+.012,.069,h,d+.03,ribbon,.009);
    const y=.546+h;
    for(const sign of sides){
      ring(x+.051*sign*c,y+.055,z-.051*sign*s,.052,.015,ribbon,'z').scale(1.2,.7,1).rotateY(a);
    }
    sphere(x,y+.035,z,.038,.034,.042,ribbon);
  }
  parcel(-.268,-.04,.41,.331,.48,'#00a68b','#ffe691',-.12);
  parcel(.193,-.108,.348,.397,.33,'#ef5445','#ffcc4a',.09);
  parcel(.232,.182,.365,.207,.218,'#4188de',cream,-.13);
  return finish();
}

function wheels(root,engine){
  const {box,disk,finish}=build(root);
  const r=.14,axles=engine?[-.435,0,.435]:[-.39,.39];
  box(0,.22,0,engine?1.45:1.158,.116,.537,dark,.035);
  box(0,.286,0,engine?1.536:1.23,.08,.731,engine?ruby:wine,.023);
  box(0,.32,0,engine?1.479:1.2,.034,.714,gold,.011,'metal');
  for(const side of sides){
    for(const x of axles){
      disk(x,r,side*gauge,r,.097,dark,'z');
      disk(x,r,side*.309,.116,.024,cream,'z');
      disk(x,r,side*.325,.103,.028,engine?wine:'#234758','z');
      disk(x,r,side*.345,.04,.018,gold,'z','metal');
    }
  }
  finish();
  // Circular wheel faces are rotationally symmetric. Only the connecting
  // rods and eccentric crank pins have to animate as the wheels roll.
  if(!engine)return null;
  const rods=group(root);
  const parts=build(rods);
  for(const side of sides){
    parts.box(0,0,side*.366,.902,.047,.024,gold,.009,'metal');
    for(const x of axles)parts.disk(x,0,side*.378,.041,.024,cream,'z');
  }
  parts.finish();
  return distance=>{
    const phase=-distance/r;
    rods.position.set(.063*cos(phase),r+.063*sin(phase),0);
  };
}

// Small radial textures keep contact shadows, puffs and the headlight halo
// independent of device-specific canvas filters and postprocessing.
function alphaTexture(alpha,tint){
  const n=64,data=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(2*i+1)/n-1,y=(2*j+1)/n-1;
    const rgb=tint?tint(x,y):[255,255,255];
    data.set([...rgb,255*clamp(alpha(x,y))],(i+j*n)*4);
  }
  const t=new T.DataTexture(data,n,n);
  t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;
  return t;
}
function sprite(parent,map,color,alpha,additive=false){
  const s=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,
    depthWrite:false,opacity:alpha,blending:additive?T.AdditiveBlending:T.NormalBlending}));
  parent.add(s);
  return s;
}
function headlight(parent){
  const map=alphaTexture((x,y)=>Math.pow(Math.max(0,1-Math.hypot(x,y)),3));
  const glow=sprite(parent,map,'#ffce62',.89,true);
  glow.position.set(.786,.552,.058);
  const lamp=new T.SpotLight(0xffbf61,2.5,3.25,.64,.72,2);
  lamp.position.set(.812,.542,0);
  lamp.target.position.set(2.14,-.075,-.39);
  parent.add(lamp,lamp.target);
  let flash=0,clear=false;
  return (dt,ready,reduce)=>{
    if(!clear&&ready&&!reduce)flash=1;
    clear=ready;
    flash=reduce?0:Math.max(0,flash-2.15*dt);
    const flare=sin(pi*flash);
    lamp.intensity=(ready?3.35:1.8)+2.6*flare;
    glow.material.opacity=(ready?.96:.82)+.04*flare;
    glow.scale.setScalar((ready?1.04:.93)+.36*flare);
  };
}

// Exhaust is released in world space so it trails behind the engine on
// curves. Advance by simulation time rather than render-frame count.
function steam(root,boiler){
  const map=alphaTexture((x,y)=>{
    const r=Math.hypot(x,y),a=Math.atan2(y,x);
    return .44*(1-r*r)+.61*clamp((.82-r+.087*cos(a*5)+.057*cos(a*3))*5);
  },(x,y)=>{
    // Cool falloff on the silhouette keeps steam visible over white snow.
    const k=clamp(.08+.78*(x*x+y*y)-.32*y);
    return [255-154*k,253-124*k,243-49*k];
  });
  const clouds=Array.from({length:7},()=>{
    const p=sprite(root,map,'#ffffff',0);
    p.visible=false;
    return {p,v:new T.Vector3(),age:2};
  });
  const origin=new T.Vector3(.414,1.10,0);
  let countdown=.08,index=0;
  return (dt,angle,speed,reduce,jumped)=>{
    if(jumped||reduce){
      for(const c of clouds){c.p.visible=false;c.age=2}
      countdown=0;
      if(reduce)return;
    }
    const thrust=clamp(speed/4);
    countdown-=dt;
    if(countdown<=0){
      const cloud=clouds[index],p=cloud.p;
      p.visible=true;
      p.position.copy(origin);
      // Both car and boiler have local motion, but root may itself belong
      // to a rotated world in a scene preview.
      boiler.parent.updateMatrix();boiler.updateMatrix();
      p.position.applyMatrix4(boiler.matrix).applyMatrix4(boiler.parent.matrix);
      cloud.age=0;
      cloud.life=1.19-.35*thrust;
      cloud.v.set(-.265+.105*sin(index*3)+speed*.16*sin(angle),.78+.17*thrust,
        -.066+.068*cos(index*1.7)-speed*.14*cos(angle));
      cloud.size=.397+.16*thrust;
      index=(index+1)%clouds.length;
      countdown=.13+.26*(1-thrust)**2;
    }
    for(const c of clouds){
      if(!c.p.visible)continue;
      const u=(c.age+=dt)/c.life;
      if(u>=1){c.p.visible=false;continue}
      c.p.position.addScaledVector(c.v,dt);
      c.p.scale.setScalar(.14+c.size*Math.sqrt(u));
      c.p.material.opacity=(.76+.18*thrust)*(1-u*u)*clamp(u*14);
      c.p.material.rotation+=dt*.54;
    }
  };
}

export function createRail(){
  const root=new T.Group();
  root.name='Winter Express';
  const mark=railway(root);
  const shade=alphaTexture((x,y)=>clamp((1-Math.hypot(x,y)) * 2.8));
  const cars=[locomotive,carriage,parcels].map((make,i)=>{
    const car=group(root);
    const coach=make(group(car));
    const crank=wheels(car,!i);
    const shadow=mesh(car,new T.PlaneGeometry(i?1.64:1.98,1.03),
      new T.MeshBasicMaterial({color:'#181327',transparent:true,depthWrite:false,map:shade,opacity:.37}));
    shadow.position.y=.003;
    shadow.rotation.x=-pi/2;
    return {car,coach,crank,offset:[0,.345,.664][i]};
  });
  const links=[0,1].map(()=>{
    const link=mesh(root,new T.CylinderGeometry(.041,.041,1,8),
      new T.MeshStandardMaterial({color:'#643b23',roughness:.34}));
    return link;
  });
  const lightUp=headlight(cars[0].coach);
  const exhaust=steam(root,cars[0].coach);
  let prev=PARK,elapsed=0,distance=0;
  function update({time=0,dt=0,angle=PARK,speed=0,blocked=[],reduce=false,running=false}={}){
    dt=Math.min(.1,Math.max(0,dt));
    const turn=Math.atan2(sin(prev-angle),cos(prev-angle));
    const jumped=Math.abs(turn)>.35;
    distance=jumped||!running?0:distance+turn*TRACK;
    prev=angle;
    elapsed=reduce||!running?0:elapsed+dt;
    mark(blocked,time,reduce);
    const sway=reduce?0:clamp(speed)*.014;
    for(let i=0;i<cars.length;i++){
      const {car,coach,crank,offset}=cars[i];
      const a=angle+offset;
      // Axles lie on a chord, slightly inside the circle at its midpoint.
      const radius=Math.sqrt(TRACK*TRACK-(i?.39:.435)**2);
      car.position.set(radius*cos(a),railTop,radius*sin(a));
      car.rotation.y=pi/2-a;
      coach.rotation.x=sway*sin(elapsed*8-i);
      coach.position.y=sway*.38*(1-cos(distance*11-i));
      crank?.(distance);
      if(i){
        const link=links[i-1],joint=a-(offset-cars[i-1].offset)*.5;
        link.position.set((TRACK-.07)*cos(joint),railTop+.21,(TRACK-.07)*sin(joint));
        link.rotation.set(0,pi/2-joint,-pi/2,'YXZ');
        link.scale.y=.55;
      }
    }
    lightUp(dt,!blocked.length,reduce);
    exhaust(dt,angle,speed,reduce,jumped);
  }
  return {root,update};
}
