import {bookBox,radians,separation} from '../reading/physicsShape.js';
import {bounds,canLift} from '../reading/surfaces.js';

const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const axis=bounds.shelf;
const epsilon=.0001;
const max=Math.PI/2;
const edge=(box,side)=>box.x+side*box.halfX;
export const pivotDefaults=Object.freeze({gain:1.35});

// The supporting foot switches only at vertical. A world-space finger
// displacement corresponds to a smaller angle for a longer lever arm.
function fromFoot(book,v,u){
  const r=book.w/2,L=book.depth*v;
  return a=>L*Math.sin(a)+r*((1-Math.cos(a))*Math.sign(a)+u*Math.cos(a));
}
function inverse(fn,value){
  if(value>=fn(max))return max;
  if(value<=fn(-max))return -max;
  let lo=-max,hi=max;
  for(let i=0;i<24;i++){
    const mid=(lo+hi)/2;
    if(fn(mid)<value)lo=mid;
    else hi=mid;
  }
  return (lo+hi)/2;
}

// A contact is a valid limit to the stroke, not a failed placement.
// Earlier poses along the arc are checked too, so a large mouse step
// cannot skip through an intervening book and emerge on its other side.
function obstacle(pose,others){
  const shape=bookBox(pose);
  if(shape.left<axis.left-epsilon)return {b:'wall',nx:-1,nz:0};
  if(shape.right>axis.right+epsilon)return {b:'wall',nx:1,nz:0};
  if(shape.top>axis.ceiling+epsilon)return {b:'ceiling',nx:0,nz:1};
  for(const b of others){
    const hit=separation(shape,b.box);
    if(hit.depth>epsilon)return {b:b.item.id,nx:hit.nx,nz:hit.nz};
  }
  return null;
}

function sweep(start,end,pose,others){
  const steps=Math.max(1,Math.ceil(Math.abs(end-start)/(2*radians)));
  let safe=start;
  for(let i=1;i<=steps;i++){
    const angle=start+(end-start)*i/steps;
    const collision=obstacle(pose(angle),others);
    if(!collision){safe=angle;continue}
    let blocked=angle;
    for(let j=0;j<18;j++){
      const mid=(safe+blocked)/2;
      if(obstacle(pose(mid),others))blocked=mid;
      else safe=mid;
    }
    return {angle:safe,collision};
  }
  return {angle:end,collision:null};
}

export function createPivot(items,id,kind,hit={},params={}){
  const book=items.find(p=>p.id===id);
  if(!book||book.zone==='desk'||!['pivot','foot','raise'].includes(kind))return null;
  const v=clamp(hit?.v??.5,0,1),u=clamp(hit?.u??0,-1,1);
  const others=items.filter(p=>p.id!==id&&p.zone!=='desk'&&Math.abs(p.y-book.y)<(p.h+book.h)/2)
    .map(item=>({item,box:bookBox(item)}));
  const base=bookBox(book),s=Math.sign(book.angle)||1;
  const flat=Math.abs(book.angle)>=89.9;
  const raising=kind==='raise',foot=kind==='foot';
  if(raising!==flat||foot&&Math.abs(book.angle)<=.1)return null;
  const side=raising&&v<.5?-s:s;
  const initial=raising?side*max:book.angle*radians;
  const arm=fromFoot(book,Math.max(.5,v),u),centre=fromFoot(book,.5,0);
  const origin=book.x-centre(initial);
  const fixedTop=edge(base,s);
  const gain=clamp(Number.isFinite(params.gain)?params.gain:pivotDefaults.gain,.5,2.5);
  const floor=book.z;
  const supported=floor<=.1||others.some(q=>
    Math.abs(q.box.top-floor)<.1&&Math.abs(q.item.angle)>=89.9&&
    Math.abs(origin+side*book.w/2-q.box.x)<=q.box.halfX+.1);
  const allowed=canLift(items,id)&&supported;
  // The upper corner may overhang a shorter neighbour without penetrating
  // it. While straightening, let that corner slide back along its support
  // instead of using the upper corner's original x as a hard stop.
  const props=foot?others.filter(q=>separation(base,q.box).depth>=-.1&&
    s*(q.box.x-book.x)>0):[];
  function pose(a){
    const p={...book,angle:a/radians||0,z:floor};
    p.x=foot?fixedTop-s*bookBox(p).halfX:origin+centre(a);
    if(raising&&floor<=.1){
      // The stationary end can slide along the floor if the spine reaches
      // a side panel. The book stays inside the rack during the whole lift.
      const {halfX}=bookBox(p);
      p.x=clamp(p.x,axis.left+halfX,axis.right-halfX);
    }
    if(foot&&Math.abs(a)<Math.abs(initial))for(const q of props){
      const {depth,nx}=separation(bookBox(p),q.box);
      if(depth>0&&s*nx>.5)p.x-=depth/nx;
    }
    return p;
  }
  function request(dx,dy){
    if(raising){
      const lever=book.depth*Math.max(v,1-v);
      return side*Math.acos(clamp(-dy*(gain+.2)/lever,0,1));
    }
    if(foot){
      const travel=(book.depth*(1-v));
      return s*Math.asin(clamp(Math.sin(Math.abs(initial))-s*dx*gain/travel,0,1));
    }
    const target=inverse(arm,arm(initial)+dx*gain);
    if(initial&&target*initial<=0)return 0;
    return Math.abs(target)<.002?0:target;
  }
  function view(p,desired,pressure,contact,valid=true,reason=''){
    const direction=Math.sign(desired-initial);
    const effect={kind,id,x:p.x,y:p.y,angle:p.angle,targetAngle:desired/radians,
      side:direction,pressure,blocked:!!contact||!valid,contact:!!contact,
      overCentre:Math.abs(p.angle)>Math.atan(p.w/p.depth)/radians};
    const contacts=contact?[{a:id,...contact,ny:0,pressure}]:[];
    return {items:items.map(a=>a.id===id?{...p}:{...a}),valid,effect,contacts,guides:[],reason};
  }
  return {move(dx,dy){
    if(!allowed||!Number.isFinite(dx)||!Number.isFinite(dy))
      return view(book,initial,0,null,false,'先取走压住的书，或把这本书移到架面再试');
    const desired=request(dx,dy);
    if(Math.abs(desired-initial)<1e-6)return view(book,initial,0,null);
    const {angle,collision}=sweep(initial,desired,pose,others);
    const p=Math.abs(angle-initial)<1e-6?book:pose(angle);
    const pressure=collision?clamp(Math.abs(desired-angle)/(30*radians),0,1):0;
    return view(p,desired,pressure,collision);
  }};
}
