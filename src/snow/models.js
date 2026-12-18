import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Miniatures stand on y=0. Front is +z. Keep the collision shapes independent
// of all the little moving parts (bird, ribbon, etc.) and of the art detail.
const tau=Math.PI*2, both=[-1,1];
const snow='#fff9ef',ice='#c2e2f5',cream='#ffe2a5',gold='#ffc252',
  cherry='#c8303b',red='#ef4645',burgundy='#852633',
  oak='#a9542f',walnut='#673033',dark='#34243a',
  spruce='#096055',mint='#2caa83',slate='#21446a',blue='#28759b';
const light=Symbol('bulb');

// Geometry from a single rigid assembly is baked into vertex-coloured
// batches. A material is shared across all the hand-painted details, rather
// than issuing one draw per bead, tassel or window pane.
function workshop(){
  const root=new T.Group();
  const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.47});
  const gilt=new T.MeshStandardMaterial({vertexColors:true,roughness:.29,metalness:.35,
    emissive:0xff991c,emissiveIntensity:.08});
  const lantern=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,
    emissive:0xffab32,emissiveIntensity:1.1});
  const animated=[];
  const shapes=new Map();
  function shape(key,build){
    if(!shapes.has(key))shapes.set(key,build());
    return shapes.get(key);
  }
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group();
    g.position.set(x,y,z);parent.add(g);
    return g;
  }
  function add(g,geo,color,x,y,z){
    const paint=color===light?lantern:color===gold?gilt:enamel;
    const mesh=new T.Mesh(geo,paint);
    mesh.position.set(x,y,z);
    mesh.userData.paint=color===light?'#ffbc47':color;
    g.add(mesh);
    return mesh;
  }
  function box(g,x,y,z,w,h,d,r,c){
    const geo=shape('b'+[w,h,d,r],()=>r?
      new RoundedBoxGeometry(w,h,d,r>.055?2:1,r):new T.BoxGeometry(w,h,d));
    return add(g,geo,c,x,y,z);
  }
  function oval(g,x,y,z,w,h,d,c){
    const n=Math.max(w,h,d)>.28?24:Math.max(w,h,d)>.08?14:10;
    const o=add(g,shape('o'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.62))),c,x,y,z);
    o.scale.set(w,h,d);return o;
  }
  function bead(g,x,y,z,r,c){return oval(g,x,y,z,r,r,r,c)}
  function spool(g,x,y,z,r,b,h,c){
    return add(g,shape('c'+[r,b,h],()=>new T.CylinderGeometry(r,b,h,24)),c,x,y,z);
  }
  function ring(g,x,y,z,r,t,c){
    return add(g,shape('r'+[r,t],()=>new T.TorusGeometry(r,t,8,24)),c,x,y,z);
  }
  function cord(g,pts,r,c){
    const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
    return add(g,new T.TubeGeometry(path,pts.length*3,r,7,false),c,0,0,0);
  }
  function relief(g,x,y,z,outline,d,r,c){
    const path=Array.isArray(outline)?
      new T.Shape(outline.map(([u,v])=>new T.Vector2(u,v))):outline;
    const geo=new T.ExtrudeGeometry(path,{depth:d-2*r,bevelEnabled:true,bevelSegments:2,
      bevelThickness:r,bevelSize:r,steps:1,curveSegments:6});
    return add(g,geo,c,x,y,z-d*.5+r);
  }
  function star(g,x,y,z,r,c=gold){
    const points=Array.from({length:10},(_,j)=>{
      const a=j*tau/10,l=j%2?r*.52:r;
      return [l*Math.sin(a),l*Math.cos(a)];
    });
    return relief(g,x,y,z,points,r*.42,r*.08,c);
  }
  function bake(node){
    const batches=new Map();
    node.updateWorldMatrix(true,true);
    const local=node.matrixWorld.clone().invert();
    node.traverse(o=>{
      if(!o.isMesh)return;
      const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      geo.deleteAttribute('uv');
      geo.applyMatrix4(new T.Matrix4().multiplyMatrices(local,o.matrixWorld));
      const col=new T.Color(o.userData.paint),n=geo.attributes.normal;
      const a=new Float32Array(3*n.count);
      for(let i=0;i<n.count;i++){
        // Cool pigment in undercuts keeps the snow distinct in flat light.
        const shade=Math.max(0,-n.getY(i));
        a[3*i]=col.r*(1-.32*shade);
        a[3*i+1]=col.g*(1-.23*shade);
        a[3*i+2]=col.b*(1-.10*shade);
      }
      geo.setAttribute('color',new T.BufferAttribute(a,3));
      if(!batches.has(o.material))batches.set(o.material,[]);
      batches.get(o.material).push(geo);
    });
    node.clear();
    for(const [material,parts] of batches){
      const o=new T.Mesh(mergeGeometries(parts),material);
      o.castShadow=o.receiveShadow=true;
      o.name=node.name+'.'+(material===gilt?'gilt':material===lantern?'light':'paint');
      node.add(o);
    }
  }
  function hinge(part,update){
    animated.push({parent:part.parent,part,update});
  }
  function finish(id){
    root.name=id;
    for(const {part} of animated){part.removeFromParent();bake(part)}
    bake(root);
    shapes.clear();
    for(const {parent,part} of animated)parent.add(part);
    // Only the glowing surfaces and joints vary per copy. Share the baked
    // geometry across thumbnails, editor duplicates and runtime pieces.
    return ()=>{
      const node=root.clone(),bulbs=lantern.clone(),trim=gilt.clone();
      node.traverse(mesh=>{
        if(mesh.material===lantern)mesh.material=bulbs;
        if(mesh.material===gilt)mesh.material=trim;
      });
      const joints=animated.map(({part,update})=>({joint:node.getObjectByName(part.name),update}));
      node.userData.animate=(time,glow=0,reduce=false,aurora=false)=>{
        bulbs.emissive.set(aurora?0xff7832:0xffab32);
        bulbs.emissiveIntensity=1.05+.95*glow;
        trim.emissiveIntensity=.08+.18*glow;
        for(const {joint,update} of joints)update(joint,reduce?0:time,reduce?0:glow);
      };
      node.userData.animate(0);
      return node;
    };
  }
  return {root,group,add,box,oval,bead,spool,ring,cord,relief,star,hinge,finish};
}

function buildings(A,station){
  const {root,group,box,oval,ring,bead,star,spool,relief,cord}=A;
  const w=station?2.04:1.38,d=station?1.12:1.27,y=station?1.13:1.30;
  const paint=station?cherry:'#ec9340',trim=station?burgundy:'#b9542f';
  // Three layers make a continuous, raised skirt with a gilt pinstripe.
  box(root,0,.064,0,w+.16,.128,d+.18,.052,walnut);
  box(root,0,.115,0,w+.13,.042,d+.15,.016,gold);
  box(root,0,.15,0,w+.09,.067,d+.12,.024,oak);
  box(root,0,(.17+y)/2,0,w,y-.17,d,.033,paint);
  for(const i of both)for(const j of both)
    box(root,i*(w/2-.041),(.17+y)/2,j*(d/2-.033),.112,y-.17,.109,.014,cream);

  function pane(g,x,v,z,a,b){
    box(g,x,v,z,a+.079,b+.074,.045,.021,trim);
    box(g,x,v,z+.023,a+.044,b+.048,.044,.017,cream);
    box(g,x,v,z+.048,a,b,.02,.009,light);
    box(g,x,v,z+.063,.029,b,.013,0,oak);
    box(g,x,v+.046,z+.063,a,.026,.013,0,oak);
    box(g,x,v-b/2-.036,z+.032,a+.11,.057,.102,.017,trim);
    box(g,x-.022,v-b/2-.014,z+.064,a+.064,.037,.073,.018,snow);
  }
  function door(g,x,v,z,c){
    const b=v-.17,m=.17+b*.5;
    box(g,x,m,z,.43,b+.055,.05,.022,cream);
    box(g,x,m,z+.028,.35,b,.046,.022,c);
    box(g,x,m+b*.19,z+.052,.25,b*.34,.019,.009,light);
    box(g,x,m+b*.19,z+.066,.024,b*.34,.015,0,oak);
    box(g,x,m-b*.22,z+.05,.24,b*.22,.024,.01,trim);
    bead(g,x+.108,m-b*.062,z+.083,.031,gold);
  }
  function gable(g,base,run,rise,length,c){
    return relief(g,0,base,0,[[-run,-.065],[run,-.065],[0,rise]],length,.012,c);
  }
  function roof(g,base,run,rise,length,c,snowDepth){
    const a=Math.atan2(rise,run),span=Math.hypot(run,rise);
    const crest=snowDepth*.7+.022;
    box(g,0,base+rise+.075,0,crest*2.1,crest*1.7,length+.014,crest*.839,snow);
    for(const i of both){
      const tile=group(g,i*run*.5,base+rise*.5,0);tile.rotation.z=-i*a;
      box(tile,0,0,0,span+.035,.116,length,.036,c);
      box(tile,0,-.031,0,span+.026,.024,length+.009,.011,gold);
      // Soft frosting partly overhangs the painted fascia.
      box(tile,0,.047+snowDepth*.5,0,span+.052,snowDepth,length+.015,snowDepth*.48,snow);
      for(let j=0;j<4;j++){
        const z=length*(-.361+j*.224+.025*i);
        const r=snowDepth*(.883+.08*Math.sin(j*8+i));
        oval(tile,i*(span*.5-r+.025),.073,z,r,r,length*(.085+.018*Math.cos(j+i)),snow);
      }
    }
  }
  function chimney(x,v,z){
    box(root,x,v-.23,z,.249,.55,.23,.022,burgundy);
    box(root,x,v-.088,z,.248,.114,.238,.015,red);
    box(root,x,v-.03,z,.294,.087,.28,.016,walnut);
    box(root,x,v+.02,z,.315,.09,.29,.043,snow);
    box(root,x,v+.061,z,.18,.022,.145,.01,dark);
  }
  // Side lights remain visible after the player turns a house away.
  for(const i of both){
    const wall=group(root,i*w*.5,0,0);wall.rotation.y=i*Math.PI/2;
    if(station){
      gable(wall,y,.526,.328,.026,paint);
      pane(wall,0,.668,0,.51,.466);
      star(wall,0,1.18,.043,.098);
    }else for(const j of both)pane(wall,.28*j,.75,0,.32,.48);
  }
  if(station){
    const wings=group(root);wings.rotation.y=Math.PI/2;
    roof(wings,1.052,.613,.405,2.308,spruce,.102);
    for(const i of both){
      const facade=group(root,0,0,d*.5*i);facade.rotation.y=i>0?0:Math.PI;
      for(const s of both){
        pane(facade,.666*s,.648,0,.365,.477);
        const lights=group(facade,.688*s,1.009,.091);
        cord(lights,[[-.289,0,0],[0,-.069,0],[.289,0,0]],.019,spruce);
        for(const j of [-1,0,1])bead(lights,j*.188,.043*j*j-.078,.021,.039,j?light:red);
      }
      if(i<0)pane(facade,0,.648,0,.414,.477);
    }
    box(root,0,.96,.345,.747,1.584,.672,.023,'#df4741');
    for(const i of both)box(root,i*.336,.965,.673,.063,1.58,.05,.012,cream);
    box(root,0,1.10,.694,.726,.065,.071,.015,cream);
    door(root,0,.924,.677,spruce);
    box(root,0,.137,.702,.58,.086,.201,.024,oak);
    box(root,0,.98,.711,.634,.088,.155,.032,spruce);
    box(root,0,1.035,.71,.639,.055,.16,.026,snow);
    gable(root,1.74,.352,.313,.641,paint).position.z+=.345;
    const tower=group(root,0,0,.328);
    roof(tower,1.68,.405,.387,.876,slate,.105);
    // Gold rim with cream dial and a fixed ten-past-ten silhouette.
    const clock=group(root,0,1.483,.688);
    clock.rotation.x=-.11;
    spool(clock,0,0,.006,.301,.296,.038,burgundy).rotation.x=Math.PI/2;
    spool(clock,0,0,.028,.259,.257,.042,'#fff3c9').rotation.x=Math.PI/2;
    ring(clock,0,0,.044,.261,.033,gold);
    for(let k=0;k<12;k++){
      const angle=tau*k/12;
      box(clock,.214*Math.sin(angle),.214*Math.cos(angle),.052,
        .022,k%3===0?.044:.025,.012,0,oak).rotation.z=-angle;
    }
    for(const i of both){
      const hand=group(clock);hand.rotation.z=i*.909;
      const r=i>0?.124:.183;
      box(hand,0,r*.5,.066,.036,r,.022,.01,dark);
    }
    bead(clock,0,0,.076,.034,gold);
    chimney(.77,1.861,-.209);
  }else{
    gable(root,y,.675,.915,d-.032,paint);
    roof(root,1.157,.747,1.064,1.597,'#176982',.138);
    for(const i of both){
      const face=group(root,0,0,d*.5*i);face.rotation.y=i>0?0:Math.PI;
      box(face,0,1.223,0,1.388,.065,.073,.012,cream);
      if(i>0){
        pane(face,.302,.745,0,.4,.468);
        door(face,-.297,1.023,0,cherry);
        box(face,-.29,.155,.083,.592,.1,.193,.031,snow);
        ring(face,-.295,.47,.06,.097,.038,spruce);
        for(const side of both)bead(face,-.295+.046*side,.554,.094,.041,red);
      }else for(const j of both)pane(face,.291*j,.743,0,.365,.48);
      spool(face,0,1.557,0,.248,.248,.052,trim).rotation.x=Math.PI/2;
      spool(face,0,1.557,.036,.189,.189,.034,light).rotation.x=Math.PI/2;
      ring(face,0,1.557,.05,.202,.039,cream);
      box(face,0,1.557,.064,.038,.364,.017,0,oak);
      box(face,0,1.557,.064,.364,.038,.017,0,oak);
    }
    chimney(.434,2.326,-.307);
  }
}

function pine(A){
  const {root,add,spool,ring,bead,star}=A;
  spool(root,0,.079,0,.381,.4,.158,oak);
  ring(root,0,.095,0,.379,.023,gold).rotation.x=Math.PI/2;
  spool(root,0,.329,0,.142,.17,.418,walnut);
  // Two continuous shells per tier. Undulating hems with offset crests
  // keep the silhouette readable as the evergreen spins.
  function skirt(g,r,h,rows,c){
    const verts=[],indices=[],n=48;
    for(let j=0;j<rows.length;j++){
      const [k,y,wave]=rows[j];
      for(let i=0;i<n;i++){
        const angle=i*tau/n,crest=Math.cos(angle*8);
        const radius=r*k*(1+.034*crest+.017*Math.cos(angle*4));
        verts.push(radius*Math.sin(angle),h*(y-wave*(crest+.4*Math.cos(3*angle+.5))),
          radius*Math.cos(angle));
        if(j===0)continue;
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
        indices.push(a,b,a+n,b,b+n,a+n);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    add(g,geo,c,0,0,0);
  }
  const leaves=[[.02,.05,0],[.63,-.01,.047],[.923,-.03,.061],[1,.027,.053],
    [.974,.119,.03],[.61,.45,.012],[.04,1,0]];
  const frost=[[.56,.26,.02],[.78,.205,.076],[.866,.195,.066],[.89,.252,.054],
    [.75,.377,.029],[.47,.62,.009],[.15,.931,0],[.08,1,0],[0,1.012,0]];
  const tiers=[[.53,.764,1.01,'#075749'],[1.088,.619,.936,'#087565'],[1.612,.464,.916,'#129076']];
  tiers.forEach(([v,r,h,c],i)=>{
    const g=A.group(root,0,v);g.rotation.y=i*.49;
    skirt(g,r,h,leaves,c);skirt(g,r,h,frost,snow);
    for(let j=0;j<8;j++){
      const a=tau*j/8,dist=.971*r;
      const color=[red,gold,light,gold,cherry,light,red,light][(j+i)%8];
      bead(g,Math.sin(a)*dist,-.008,Math.cos(a)*dist,.076-.008*i,color);
    }
  });
  spool(root,0,2.484,0,.03,.041,.153,gold);
  const finial=star(root,0,2.635,0,.23);
  finial.rotation.x=-.41;
  bead(root,0,2.667,.055,.071,light);
}

function snowman(A){
  const {root,group,oval,box,bead,ring,spool,cord,star,hinge}=A;
  spool(root,0,.042,0,.348,.324,.084,ice);
  oval(root,0,.461,0,.476,.461,.477,snow);
  for(const [y,z] of [[.28,.441],[.525,.475]])bead(root,0,y,z,.056,dark);
  oval(root,0,.812,0,.447,.138,.435,red);
  ring(root,0,.789,0,.42,.025,gold).rotation.x=Math.PI/2;
  const scarf=group(root,.226,.678,.387);scarf.rotation.z=.31;
  box(scarf,0,0,0,.19,.413,.115,.054,cherry);
  for(const y of [-.141,-.083])box(scarf,0,y,.002,.191,.029,.115,.013,cream);
  for(const i of [-1,0,1])cord(scarf,[[.059*i,-.161,0],[.061*i,-.226,.01],[.066*i,-.247,.016]],.021,red);
  const face=group(root,0,1.148,0);
  face.rotation.order='YXZ';
  face.rotation.x=-.353;face.rotation.y=-.17;face.rotation.z=.091;
  oval(face,0,0,0,.405,.394,.406,snow);
  for(const s of both){
    oval(face,s*.145,.026,.377,.045,.059,.038,dark);
    bead(face,s*.145-.01,.044,.414,.015,snow);
    oval(face,s*.223,-.067,.335,.067,.039,.018,'#ff9682').rotation.y=s*.59;
    cord(root,[[.31*s,.49,0],[.469*s,.627,.043],[.532*s,.808,.078]],.043,oak);
    oval(root,.526*s,.82,.067,.102,.127,.108,blue);
    bead(root,.455*s,.813,.146,.054,slate);
  }
  const carrot=spool(face,.012,-.038,.511,.019,.074,.244,'#ff821a');
  carrot.rotation.x=Math.PI/2;carrot.rotation.z=-.124;
  bead(face,.025,-.038,.628,.019,'#ff9426');
  cord(face,[[-.11,-.109,.367],[-.071,-.14,.37],[0,-.156,.37],[.088,-.131,.367],[.117,-.105,.363]],.014,walnut);
  // Knitted cap, welt, bobble and brass patch.
  const cap=group(face,0,.202,0);cap.rotation.z=-.117;
  oval(cap,0,.064,0,.349,.265,.353,blue);
  ring(cap,0,0,0,.347,.077,slate).rotation.x=Math.PI/2;
  ring(cap,0,.079,0,.34,.028,'#60c0d6').rotation.x=Math.PI/2;
  for(let i=0;i<14;i++){
    const a=tau*i/14;
    cord(cap,[[.33*Math.sin(a),.092,.33*Math.cos(a)],[.3*Math.sin(a),.201,.30*Math.cos(a)],
      [.15*Math.sin(a),.305,.15*Math.cos(a)]],.014,'#3a98b9');
  }
  star(cap,0,0,.427,.092);
  bead(cap,0,.358,0,.124,'#fdb84a');
  const robin=group(root,-.501,.95,.051);
  robin.name='robin';
  oval(robin,0,.075,0,.119,.125,.12,walnut);
  oval(robin,0,.053,.053,.109,.094,.091,'#ff5538');
  for(const i of both){
    oval(robin,.102*i,.068,-.016,.043,.077,.074,slate);
    bead(robin,.055*i,.139,.094,.022,dark);
  }
  spool(robin,0,.111,.14,.007,.036,.079,gold).rotation.x=1.43;
  hinge(robin,(robin,t,v)=>{robin.rotation.y=.32+.23*Math.sin(t*1.512)+.316*v;
    robin.rotation.x=-.21-.21*v;robin.position.y=.949+.064*v;});
}

const wrapping=[['#b72a57','#ec4860'],['#08726c','#1da798'],['#305da1','#5a8bcf']];
// A stable paper colour for duplicates, including after deletion and undo.
export function variantFor(kind,id){
  if(kind!=='gift')return 0;
  let n=1;
  for(const c of id)n=(2*n+c.codePointAt(0))%wrapping.length;
  return (n+1)%wrapping.length;
}
function present(A,variant){
  const {root,group,box,bead,oval,relief,star,hinge}=A;
  const [paper,rim]=wrapping[variant];
  box(root,0,.399,0,1.142,.798,1.105,.071,paper);
  box(root,0,.701,0,1.167,.056,1.113,.025,burgundy);
  box(root,0,.832,0,1.234,.221,1.18,.055,rim);
  for(const side of both){
    const xband=group(root);xband.rotation.y=side*Math.PI/2;
    const zband=group(root);zband.rotation.y=side<0?Math.PI:0;
    for(const [part,depth,cap] of [[xband,.569,.611],[zband,.55,.583]]){
      box(part,0,.36,depth,.197,.72,.038,.015,gold);
      box(part,0,.832,cap,.2,.205,.023,.008,gold);
      for(const x of both){
        star(part,x*.312,.353,depth+.004,.09,cream).rotation.z=.38*side;
        for(const y of [.134,.576])bead(part,x*(y>.3?.216:.435),y,depth+.005,.023,gold);
      }
    }
  }
  box(root,0,.944,0,1.225,.026,.194,.012,gold);
  box(root,0,.949,0,.2,.028,1.174,.012,gold);
  for(const i of both){
    const sprig=oval(root,.188+i*.081,1.016,.226+i*.047,.119,.049,.057,mint);
    sprig.rotation.y=-.512-i*.64;
    bead(root,.187+i*.026,1.07,.249-i*.04,.052,cherry);
  }
  const bow=group(root,0,1.033,0);
  bow.name='bow';
  for(const side of both){
    // One open loop of broad folded ribbon; rotate it about the knot.
    const band=group(bow);band.rotation.y=side<0?Math.PI:0;
    const outer=new T.Shape();
    outer.moveTo(.024,-.042);
    outer.bezierCurveTo(.084,.228,.404,.522,.502,.251);
    outer.bezierCurveTo(.583,.021,.22,-.066,.024,-.042);
    const hole=new T.Path();
    hole.moveTo(.089,.007);
    hole.bezierCurveTo(.248,-.003,.508,.077,.462,.219);
    hole.bezierCurveTo(.42,.376,.166,.2,.089,.007);
    outer.holes.push(hole);
    relief(band,0,0,0,outer,.225,.013,gold);
    const tail=group(root);tail.rotation.y=side*.90;
    box(tail,0,.975,.247,.159,.036,.472,.017,gold);
  }
  oval(bow,0,.049,0,.143,.127,.147,'#ffb635');
  bead(bow,0,.174,0,.047,light);
  hinge(bow,(bow,t,v)=>{bow.rotation.y=.28+v*Math.sin(t*5)*.078;});
}

const sculpts={station:A=>buildings(A,true),cottage:A=>buildings(A,false),
  pine,snowman,gift:present};
const prefabs=new Map();
export function createToy(id,variant=0){
  if(!Object.hasOwn(sculpts,id))throw new RangeError('未知摆件 '+id);
  const key=id+':'+variant;
  if(!prefabs.has(key)){
    const parts=workshop();
    sculpts[id](parts,variant);
    prefabs.set(key,parts.finish(id));
  }
  return prefabs.get(key)();
}
