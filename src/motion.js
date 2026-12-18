import {sameLayer,siblings,subtree,rootOf,canRestOn,landing} from './support.js';
// All coordinates are local scene units. Keep this independent from the renderer
// so replay, mouse and touch use exactly the same movement rules.
const EPS = 1e-7;
const axes = {
  x: {size:'w', cross:'y', crossSize:'h', lo:'left', hi:'right'},
  y: {size:'h', cross:'x', crossSize:'w', lo:'top', hi:'bottom'}
};
const half = (a,b,size) => (a[size]+b[size])/2;
const overlap = (a,b,k,size) => Math.abs(a[k]-b[k]) < half(a,b,size)-EPS;
const clone = items => items.map(a=>({...a}));

// For a sweep, distance[i] is the travel required of the grabbed object
// before i must move. A gap adds to the distance. Two incoming chains use
// whichever arrives first. Limit the driver before moving any follower:
// a blocked branch must not leave an unrelated object pushed too far.
function sweep(items, driver, bounds, axis, delta) {
  if(Math.abs(delta)<EPS)return;
  const {size,cross,crossSize,lo,hi}=axes[axis], dir=Math.sign(delta);
  // Shortest path over swept gaps. Support links run both directions at
  // zero cost, including links to a part behind the current contact.
  const distance=new Map([[driver,0]]),done=new Set();
  let travel=Math.abs(delta);
  for(;;){
    let a,t=travel;
    for(const [b,d] of distance)if(!done.has(b)&&d<t){a=b;t=d}
    if(!a)break;
    done.add(a);
    const room=axis==='y'&&a.rail ? 0 :
      dir*(bounds[dir>0?hi:lo]-a[axis])-a[size]/2;
    travel=Math.min(travel,t+Math.max(0,room));
    for(const b of items){
      if(done.has(b))continue;
      if(siblings(a,b)){distance.set(b,t);continue}
      const ahead=dir*(b[axis]-a[axis]);
      if(ahead<=0 || !sameLayer(a,b)|| !overlap(a,b,cross,crossSize))continue;
      const arrival=t+Math.max(0,ahead-half(a,b,size));
      if(arrival<travel && arrival<(distance.get(b)??Infinity))distance.set(b,arrival);
    }
  }
  for(const [a,t] of distance){
    if(travel>t)a[axis]+=dir*(travel-t);
  }
}

// A guide may move the grabbed piece, never its neighbours. Check physical
// fit here as well as in the actual sweep. Equal spacing uses visible gaps,
// so it also works for books of unequal thickness.
function magnets(items,a,axis,bounds,p,mode) {
  const {size,cross,crossSize,lo,hi}=axes[axis],r=a[size]/2;
  const start=bounds[lo]+r, end=bounds[hi]-r;
  const lane=items.filter(b=>a!==b&&sameLayer(a,b)&&overlap(a,b,cross,crossSize))
    .sort((a,b)=>a[axis]-b[axis]);
  const options=[];
  function offer(value,kind='align',face=0,at=value,lineId){
    if(value<start-EPS || value>end+EPS)return;
    if(mode!=='lift'&&kind!=='line')for(const b of lane)if(Math.abs(b[axis]-value)<half(a,b,size)-EPS)return;
    // Legacy flat templates used the object centre as the alignment marker.
    // The depth-aware viewport draws the actual matching edge instead.
    options.push({value,kind,face,at:kind==='align'&&a.depth==null?value:at,lineId});
  }
  for(const l of p.lines??[]){
    if(!l.hidden&&l.axis===axis&&Number.isFinite(l.value)&&[-1,0,1].includes(l.anchor)){
      offer(l.value-l.anchor*r,'line',0,l.value,l.id);
    }
  }
  if(p.even){
    for(let i=1;i<lane.length;i++){
      const l=lane[i-1], h=lane[i];
      const lEdge=l[axis]+l[size]/2,hEdge=h[axis]-h[size]/2;
      const gap=hEdge-lEdge;
      if(gap>=a[size])offer((lEdge+hEdge)/2,'even');
      if(gap>EPS){
        if(i===1)offer(l[axis]-l[size]/2-gap-r,'even');
        if(i===lane.length-1)offer(h[axis]+h[size]/2+gap+r,'even');
      }
    }
  }
  if(p.align){
    offer(start,'align',-1,bounds[lo]);offer(end,'align',1,bounds[hi]);
    for(const b of items){
      if(b===a)continue;
      if(mode==='lift'&&canRestOn(a,b)&&b.type!=='tray')offer(b[axis]);
      if(overlap(a,b,cross,crossSize)){
        const span=half(a,b,size);
        offer(b[axis]-span,'align',1,b[axis]-b[size]/2);
        offer(b[axis]+span,'align',-1,b[axis]+b[size]/2);
      }else{
        const d=(a[size]-b[size])/2;
        offer(b[axis]);offer(b[axis]-d,'align',0,b[axis]+b[size]/2);
        offer(b[axis]+d,'align',0,b[axis]-b[size]/2);
      }
    }
  }
  return options;
}

const matches=(m,latch)=>m.kind===latch.kind&&m.lineId===latch.lineId&&Math.abs(m.value-latch.value)<EPS;
const guide=(axis,m)=>({axis,value:m.at,kind:m.kind,...(m.kind==='line'?{lineId:m.lineId}:{})});
function target(items,a,axis,bounds,p,raw,prev,latch,mode='push') {
  const range=p.snap??0;
  if(range<=0||!(p.align||p.even||p.lines?.length))return null;
  const candidates=magnets(items,a,axis,bounds,p,mode);
  const held=latch && candidates.find(m=>matches(m,latch));
  const lines=candidates.filter(m=>m.kind==='line'&&Math.abs(raw-m.value)<=range+EPS&&
    Math.abs(raw-m.value)<Math.abs(prev-m.value)-EPS);
  if(lines.length&&held?.kind!=='line'){
    return lines.sort((a,b)=>Math.abs(a.value-raw)-Math.abs(b.value-raw))[0];
  }
  if(held && Math.abs(raw-held.value)<=Math.max(range,p.release??range)
      && held.face*(raw-held.value)<=EPS)return held;
  let best=null, gap=range+EPS;
  for(const m of candidates){
    const dist=Math.abs(raw-m.value);
    // Enter only on approach, never stick again on retreat from a wall.
    if(dist>=gap || dist>=Math.abs(prev-m.value)-EPS)continue;
    if(m.face*(raw-m.value)>EPS)continue;
    best=m;gap=dist;
  }
  return best;
}

// If a magnet seated a row against a hard stop, release the driver on
// reversal. The extra release radius still applies to ordinary alignments.
function stopped(items,driver,axis,bounds,dir){
  const {size,cross,crossSize,lo,hi}=axes[axis], chain=new Set([driver]);
  for(const a of chain){
    if((axis==='y'&&a.rail)||dir*(bounds[dir>0?hi:lo]-a[axis])-a[size]/2<=EPS)return true;
    for(const b of items){
      if(siblings(a,b)){chain.add(b);continue}
      if(!sameLayer(a,b))continue;
      if(Math.abs(dir*(b[axis]-a[axis])-half(a,b,size))<=EPS&&overlap(a,b,cross,crossSize))chain.add(b);
    }
  }
  return false;
}

// Contact normals point from a to b. Enumerate only the component linked to
// the held object. Resting objects elsewhere do not produce sound events.
function contacts(items,driver,bounds,pressure) {
  const out=[],queue=[driver],seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
    const a=queue[i];
    for(const b of items)if(!seen.has(b)&&siblings(a,b)){seen.add(b);queue.push(b)}
    for(const axis of ['x','y']){
      const {size,cross,crossSize,lo,hi}=axes[axis];
      const push=(b,dir)=>out.push({a:a.id,b,nx:axis==='x'?dir:0,ny:axis==='y'?dir:0,pressure});
      if(axis!=='y'||!a.rail){
        if(a[axis]-a[size]/2<=bounds[lo]+EPS)push('wall',-1);
        if(a[axis]+a[size]/2>=bounds[hi]-EPS)push('wall',1);
      }
      for(const b of items){
        if(b===a || !sameLayer(a,b)|| !overlap(a,b,cross,crossSize))continue;
        const d=b[axis]-a[axis];
        if(Math.abs(Math.abs(d)-half(a,b,size))>EPS)continue;
        if(seen.has(b)){
          if(queue.indexOf(b)<i)continue;
        }else{seen.add(b);queue.push(b)}
        push(b.id,Math.sign(d));
      }
    }
  }
  return out;
}

function exchange(source,id,bounds,x,y){
  const items=clone(source), a=items.find(o=>o.id===id);
  const b=items.find(o=>Math.abs(o.x-x)<=o.w/2&&Math.abs(o.y-y)<=o.h/2);
  const fail=()=>({items:clone(source),valid:false,reason:'请对准要交换的笔盒',contacts:[],guides:[]});
  if(source.some(o=>o.support))return fail();
  if(!b)return fail();
  [a.x,b.x]=[b.x,a.x];[a.y,b.y]=[b.y,a.y];
  for(const v of [a,b]){
    if(v.x-v.w/2<bounds.left-EPS||v.x+v.w/2>bounds.right+EPS||
       v.y-v.h/2<bounds.top-EPS||v.y+v.h/2>bounds.bottom+EPS)return fail();
    if(items.some(o=>o!==v&&overlap(o,v,'x','w')&&overlap(o,v,'y','h')))return fail();
  }
  return {items,valid:true,contacts:[],guides:[]};
}

// One instance per pointer capture. Pass the desired object centre, after
// accounting for the pickup offset. Cancel by discarding this instance.
export function createDrag(source,id,bounds,params={},mode='push'){
  const items=clone(source), driver=items.find(o=>o.id===id);
  if(!driver)throw new Error('未找到抓取对象 '+id);
  const carried=subtree(items,mode==='push'?rootOf(items,id):id);
  const neighbours=items.filter(o=>o===driver||!carried.includes(o.id));
  const pointer={x:driver.x,y:driver.y},raw={...pointer},lock={};
  let pressure=0;
  const unit=Math.max(.5,Math.min(5,...items.map(a=>Math.min(a.w,a.h)/8)));
  function move(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))
      return {items:clone(items),valid:false,contacts:[],guides:[]};
    const meta={carried,hover:0,raise:0,reason:''};
    if(mode==='swap')return {...meta,...exchange(source,id,bounds,x,y)};
    if(mode==='lift'){
      const guides=[];
      const pos={x,y};
      // The visible row changes during a diagonal overflight. Only move
      // this private probe. The immutable source is used for all landings.
      driver.x=x;driver.y=y;
      for(const axis of ['x','y']){
        if(pos[axis]!==pointer[axis]){
          lock[axis]=target(neighbours,driver,axis,bounds,params,pos[axis],pointer[axis],lock[axis],mode);
        }
        pointer[axis]=pos[axis];
        const m=lock[axis];
        if(m){pos[axis]=m.value;guides.push(guide(axis,m))}
      }
      return {...landing(source,id,[...carried],pos.x,pos.y,bounds,params),guides};
    }
    const end={x,y},goal={x:driver.x,y:driver.y};
    const dx=x-pointer.x,dy=driver.rail?0:y-pointer.y;
    for(const axis of ['x','y']){
      const delta=axis==='x'?dx:dy;
      if(!delta)continue;
      const face=lock[axis]?.face;
      if(face && face*delta<0 && stopped(items,driver,axis,bounds,face)){
        raw[axis]=driver[axis];lock[axis]=null;
      }
      const prev=raw[axis];
      raw[axis]+=delta;
      lock[axis]=target(neighbours,driver,axis,bounds,params,raw[axis],prev,lock[axis]);
      goal[axis]=lock[axis]?.value??raw[axis];
    }
    Object.assign(pointer,end);
    // Swept axis motion is exact for a row. Interleave small sweeps on a
    // diagonal to follow the line segment instead of an L-shaped path.
    const clamp=(v,r)=>Math.max(-r,Math.min(r,v));
    const sx=clamp(goal.x-driver.x,bounds.right-bounds.left);
    const sy=clamp(goal.y-driver.y,bounds.bottom-bounds.top);
    const n=sx&&sy?Math.ceil(Math.max(Math.abs(sx),Math.abs(sy))/unit):1;
    for(let i=0;i<n;i++){
      sweep(items,driver,bounds,'x',sx/n);
      sweep(items,driver,bounds,'y',sy/n);
    }
    const guides=[];
    let blocked=0;
    for(const axis of ['x','y']){
      const error=goal[axis]-driver[axis];
      if(Math.abs(error)>EPS){
        // Forget unreachable pointer travel. The first reverse delta
        // should pull the item free, even after a long push past a stop.
        blocked=Math.max(blocked,Math.abs(error));
        raw[axis]=driver[axis];lock[axis]=null;
      }
      const m=lock[axis];
      if(m){
        // A diagonal push can change the other axis' set of neighbours.
        // Retire a guide if its reference is no longer there.
        if(magnets(neighbours,driver,axis,bounds,params).some(t=>matches(t,m))){
          guides.push(guide(axis,m));
        }else{
          lock[axis]=null;raw[axis]=driver[axis];
        }
      }
    }
    if(dx||dy)pressure=Math.min(1,.24+Math.hypot(dx,dy)*.012+blocked*.08);
    return {...meta,items:clone(items),valid:true,contacts:contacts(items,driver,bounds,pressure),guides};
  }
  return {move};
}
