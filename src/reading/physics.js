import R from '@dimforge/rapier2d-compat';
import {bookBox,penetration,projectContacts,radians,walls} from './physicsShape.js';
export {bookBox,penetration} from './physicsShape.js';

const scale=1000,origin=450,hz=240;
const ceiling=355,tolerance=.1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const parameter=(value,lo,hi,normal)=>Number.isFinite(value)?clamp(value,lo,hi):normal;
let loading,loaded=false;
export async function initPhysics(){
  loading??=R.init().then(()=>{loaded=true});
  await loading;
}

function launch(body,item,event){
  const power=parameter(event.power,0,1,.8),side=event.side===-1?-1:1;
  if(event.type==='tip'){
    const omega=power*8.8;
    const a=(item.angle??0)*radians*side;
    // Start with velocity tangent to a rotation around the lower corner.
    const dx=(item.depth*Math.cos(a)+item.w*Math.sin(a))/2;
    const dz=(item.w*Math.cos(a)-item.depth*Math.sin(a))/2;
    body.setLinvel({x:side*dx*omega/scale,y:dz*omega/scale},true);
    body.setAngvel(-side*omega,true);
  }
  if(event.type==='push'){
    body.setLinvel({x:side*power*1.55,y:0},true);
    body.setAngvel(-side*power*3,true);
  }
  if(event.type==='drop')body.setLinvel({x:0,y:-power*.35},true);
}

function read(records,finish=false){
  return projectContacts(records.map(({item,body})=>{
    const pos=body.translation();
    let angle=clamp(-body.rotation()/radians,-90,90);
    const axis=Math.round(angle/90)*90;
    if(Math.abs(angle-axis)<(finish ? .11 : .002))angle=axis||0;
    let x=origin+pos.x*scale;
    if(Math.abs(x-item.x)<(finish ? .05 : .003))x=item.x;
    let z=Math.max(0,pos.y*scale-bookBox({...item,angle}).halfZ);
    if(finish&&z<.1)z=0;
    return {...item,x,z,angle,support:null};
  }));
}

function rest(items){
  const frames=[{t:0,items:items.map(p=>({...p}))}];
  return {frames,items:frames[0].items,contacts:[],duration:0,settled:true};
}
const unchanged=(items,other,dist,angle)=>items.every((a,i)=>
  Math.abs(a.angle-other[i].angle)<=angle&&Math.hypot(a.x-other[i].x,a.z-other[i].z)<=dist);

// Import-time check. Resting tilted books need both a contact path to
// the floor and stable equilibrium under gravity. Neither a support id
// nor merely touching the floor at one corner proves that equilibrium.
export function checkStability(items,params={}){
  const fail=reason=>({valid:false,reason});
  if(!Array.isArray(items))return fail('缺少架上书本');
  const ids=new Set(),grounded=new Set(),neighbours=items.map(()=>[]);
  for(const [i,p] of items.entries()){
    if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||p.zone&&p.zone!=='shelf'
      ||![p.x,p.z,p.w,p.depth,p.angle].every(Number.isFinite)||p.w<=0||p.depth<=0
      ||Math.abs(p.angle)>90)return fail('书本姿态无效');
    ids.add(p.id);
    const box=bookBox(p);
    if(box.left<walls.left-tolerance||box.right>walls.right+tolerance||
      p.z<-tolerance||box.top>ceiling+tolerance)return fail('书超出架内空间');
    if(p.z<=tolerance)grounded.add(i);
    for(let j=0;j<i;j++){
      const depth=penetration(items[j],p);
      if(depth>tolerance)return fail('书本相互穿插');
      if(depth>=-tolerance){neighbours[i].push(j);neighbours[j].push(i)}
    }
  }
  for(const i of grounded)for(const j of neighbours[i])grounded.add(j);
  if(grounded.size!==items.length)return fail('书本没有接触到支撑面');
  const result=simulate(items,params,{type:'release'});
  if(!result.settled||!unchanged(items,result.items,.8,.25))return fail('书本失去支撑，无法稳定停放');
  return {valid:true};
}

export function simulate(items,params={},event={}){
  if(!loaded)throw Error('请先完成物理引擎初始化');
  const gravity=parameter(params.gravity,2,20,9.8);
  const friction=parameter(params.friction,.15,1.2,.55);
  const damping=parameter(params.damping,.2,6,1.5);
  const {chain=true,allowFall=true}=params;
  const frames=[{t:0,items:items.map(a=>({...a}))}],contacts=[];
  const driven=allowFall&&['push','drop','tip'].includes(event.type)&&items.some(a=>a.id===event.id);
  if(!driven&&items.every(a=>!a.z&&(!a.angle||Math.abs(a.angle)===90)))return rest(items);
  const world=new R.World({x:0,y:-gravity}),queue=new R.EventQueue(true);
  try{
    world.timestep=1/hz;
    world.lengthUnit=.035;
    world.numSolverIterations=5;
    world.numInternalPgsIterations=2;
    world.integrationParameters.contact_natural_frequency=2200;
    world.integrationParameters.normalizedAllowedLinearError=.0001;
    world.integrationParameters.normalizedPredictionDistance=.15;
    const tags=new Map();
    function add(body,w,h,id){
      const desc=R.ColliderDesc.cuboid(w/(2*scale),h/(2*scale))
        .setDensity(20).setFriction(friction).setRestitution(.025)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      const collider=world.createCollider(desc,body);
      tags.set(collider.handle,id);
    }
    function fixed(x,z,w,h,id){
      add(world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation((x-origin)/scale,z/scale)),w,h,id);
    }
    fixed(origin,-50,1200,100,'floor');
    fixed(origin,ceiling+50,1200,100,'ceiling');
    fixed(walls.left-50,900,100,1800,'left');
    fixed(walls.right+50,900,100,1800,'right');
    const records=items.map(item=>{
      const active=chain||!driven||item.id===event.id;
      const box=bookBox(item);
      const shape=active?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed();
      shape.setTranslation((box.x-origin)/scale,box.z/scale)
        .setRotation(-(item.angle??0)*radians)
        .setLinearDamping(damping).setAngularDamping(damping)
        .setCcdEnabled(true);
      const body=world.createRigidBody(shape);
      add(body,item.w,item.depth,item.id);
      if(driven&&item.id===event.id)launch(body,item,event);
      return {item,body};
    });
    let quiet=0,t=0;
    // Very low gravity needs longer to settle. The budget is bounded:
    // an unresolved motion must be rejected, never silently confirmed.
    const seconds=gravity<5?7:4;
    for(let step=1;step<=hz*seconds;step++){
      t=Math.round(step*1000/hz);
      world.step(queue);
      for(const {body} of records){
        // Covers can land on either face, but the interaction has no
        // upside-down pose. Enforce this limit on the body itself so a
        // high impulse at low gravity cannot hide a flip in the output.
        const a=body.rotation();
        if(Math.abs(a)>Math.PI/2+.00001){
          body.setRotation(Math.sign(a)*Math.PI/2,true);
          if(a*body.angvel()>0)body.setAngvel(0,true);
        }
      }
      queue.drainCollisionEvents((a,b,started)=>{
        if(started&&step>1)contacts.push({t,a:tags.get(a),b:tags.get(b)});
      });
      if(step%(hz/60))continue;
      frames.push({t,items:read(records)});
      const steady=records.every(({body})=>{
        const v=body.linvel();
        return Math.abs(body.angvel())<.006&&Math.hypot(v.x,v.y)<.001;
      });
      quiet=steady?quiet+1:0;
      if(quiet>=8)break;
    }
    const final=read(records,true);
    if(!driven&&quiet>=8&&unchanged(items,final,.1,.03))return rest(items);
    frames.at(-1).items=final;
    return {frames,items:final,contacts,duration:t,settled:quiet>=8};
  }finally{
    queue.free();world.free();
  }
}
