// Shelf and desk share a placement solver, not a coordinate origin. Convert
// rotated books to the motion module's local footprint without changing their
// intrinsic size. A negative z on the lower desk is a world coordinate.
import {createDrag} from '../motion.js';
import {landing,rootOf,subtree} from '../support.js';
import {bookBox,penetration,walls} from './physicsShape.js';

export const bounds=Object.freeze({
  shelf:Object.freeze({...walls,top:118,bottom:460,floor:0,ceiling:355}),
  desk:Object.freeze({left:20,right:880,top:535,bottom:985,floor:-72,ceiling:Infinity})
});
const zoneOf=a=>a.zone??'shelf';
const epsilon=zone=>zone==='desk'?1e-6:.1;
const tilt=a=>Math.abs(a.angle??0);
const flat=a=>Math.abs(tilt(a)-90)<=(zoneOf(a)==='desk'?1e-6:.05);
const axial=a=>flat(a)||tilt(a)<=.05;
const clone=items=>items.map(a=>({...a}));
const failure=reason=>({valid:false,reason});

export function centerBounds(item,zone=zoneOf(item),angle=item.angle??0){
  const b=bounds[zone],{halfX}=bookBox({...item,angle:zone==='desk'?90:angle});
  return {left:b.left+halfX,right:b.right-halfX,top:b.top+item.h/2,bottom:b.bottom-item.h/2};
}

function body(a){
  // Near-horizontal physics poses use their real x/z bounds for collision
  // tests, but exact cover dimensions for the support forest and push solver.
  const b=bookBox(a),horizontal=flat(a);
  return {id:a.id,type:'book',angle:0,x:a.x,y:a.y,z:a.z-bounds[zoneOf(a)].floor,
    w:horizontal?a.depth:axial(a)?a.w:2*b.halfX,h:a.h,
    depth:horizontal?a.w:axial(a)?a.depth:2*b.halfZ,support:null};
}
function inBounds(a,eps){
  const b=bounds[zoneOf(a)],box=bookBox(a);
  return box.left>=b.left-eps&&box.right<=b.right+eps&&
    a.y-a.h/2>=b.top-eps&&a.y+a.h/2<=b.bottom+eps&&
    a.z>=b.floor-eps&&box.top<=b.ceiling+eps;
}
function intersects(a,b,eps){
  return zoneOf(a)===zoneOf(b)&&Math.abs(a.y-b.y)<(a.h+b.h)/2-eps&&penetration(a,b)>eps;
}

// Reconstruct from geometry each time. Undo, import and the rigid-body
// solver can all replace a pose while leaving an old support id attached.
function settle(a,bases){
  const list=[...bases.map(body),body(a)];
  const result=landing(list,a.id,[a.id],a.x,a.y,bounds[zoneOf(a)],{lift:0});
  const last=result.items.at(-1);
  return {valid:result.valid,reason:result.reason,support:last.support,
    z:last.z+bounds[zoneOf(a)].floor};
}
function support(a,items){
  const zone=zoneOf(a),floor=bounds[zone].floor,eps=epsilon(zone);
  if(Math.abs(a.z-floor)<=eps||!axial(a))return {valid:true,support:null};
  const lower=items.filter(b=>zoneOf(b)===zone&&b.z<a.z-eps&&flat(b));
  const seat=settle(a,lower);
  if(!seat.valid||!seat.support||Math.abs(seat.z-a.z)>eps)
    return failure('书本底下没有足够支撑');
  return seat;
}

function inspect(items){
  if(!Array.isArray(items))return failure('缺少书本数据');
  const byId=new Map();
  for(const [i,a] of items.entries()){
    if(!a||typeof a.id!=='string'||!a.id||a.id==='wall'||byId.has(a.id))return failure('书本编号无效或重复');
    const zone=zoneOf(a);
    if(!Object.hasOwn(bounds,zone)||a.type!=='book'||![a.x,a.y,a.z,a.angle??0,a.w,a.h,a.depth].every(Number.isFinite)
        ||tilt(a)>90.1||a.w<=0||a.h<=0||a.depth<=0)return failure('书的区域、尺寸或位置无效');
    if(zone==='desk'&&!flat(a))return failure('桌面上的书需要平放');
    const eps=epsilon(zone);
    if(!inBounds(a,eps))return failure(zone==='desk'?'请把书移回桌面':'书超出书架边界或高度');
    for(let j=0;j<i;j++){
      if(intersects(a,items[j],eps))return failure('这本书会和其他书重叠');
    }
    byId.set(a.id,null);
  }
  for(const a of items){
    const seat=support(a,items);
    if(!seat.valid)return seat;
    byId.set(a.id,seat.support);
  }
  return {valid:true,byId};
}
export function checkSurface(items){
  const result=inspect(items);
  return result.valid?{valid:true}:result;
}

export function canLift(items,id){
  const a=items.find(p=>p.id===id);
  if(!a)return false;
  const zone=zoneOf(a),eps=epsilon(zone),box=bookBox(a);
  // A second book touching the top face blocks extraction even if another
  // base happens to support part of that second book as well.
  return !items.some(b=>b.id!==id&&zoneOf(b)===zone&&b.z>a.z+eps&&
    Math.abs(b.z-box.top)<=eps&&Math.abs(a.y-b.y)<(a.h+b.h)/2-eps&&
    Math.abs(a.x-b.x)<box.halfX+bookBox(b).halfX-eps&&penetration(a,b)>=-eps);
}

function snapToCover(a,bases){
  const edge=centerBounds(a),fits=(v,lo,hi)=>v>=lo-1e-6&&v<=hi+1e-6;
  const candidates=bases.filter(b=>Math.abs(b.x-a.x)<=.24*Math.min(b.depth,a.depth)&&
    Math.abs(b.y-a.y)<=.28*Math.min(b.h,a.h)&&
    fits(b.x,edge.left,edge.right)&&fits(b.y,edge.top,edge.bottom));
  const best=candidates.sort((u,v)=>bookBox(v).top-bookBox(u).top)[0];
  if(best){a.x=best.x;a.y=best.y}
}

// Fall vertically onto the highest cover. The existing landing rule requires
// 60% area and a centred load. Never seek a lower level through a taller book.
export function placement(items,id,pose={},{snap=true}={}){
  const source=items.find(a=>a.id===id);
  let target=null;
  const reject=reason=>({valid:false,items:clone(items),target,reason});
  if(!source)return reject('找不到要摆放的书');
  if(!canLift(items,id))return reject('请先拿走压在上面的书');
  const zone=pose.zone??zoneOf(source),x=pose.x,y=pose.y;
  if(!Object.hasOwn(bounds,zone)||![x,y,pose.angle??0].every(Number.isFinite))return reject('请把书移到书架或桌面');
  const angle=zone==='desk'?((pose.angle??source.angle)<0?-90:90):(pose.angle??0);
  target={...source,zone,x,y,z:bounds[zone].floor,angle,support:null};
  delete target.parked;
  if(!inBounds(target,1e-6))return reject(zone==='desk'?'请把书移回桌面':'书超出书架边界或高度');
  if(flat(target)){
    const bases=items.filter(b=>b.id!==id&&zoneOf(b)===zone&&flat(b));
    if(snap)snapToCover(target,bases);
    const seat=settle(target,bases);
    target.z=seat.z;target.support=seat.support;
    if(!seat.valid)return reject(seat.reason);
    if(!inBounds(target,1e-6))return reject('书摞已高过书架');
  }
  const all=items.map(a=>a.id===id?target:{...a});
  const result=inspect(all);
  if(!result.valid)return reject(result.reason);
  for(const a of all)a.support=result.byId.get(a.id);
  return {valid:true,items:all,target};
}

// On a one-row shelf every pair overlaps along y at every legal position.
// A front/back stroke therefore cannot create a new collision in x/z. In
// particular a sloped corner and its prop can slide past each other even
// when their enclosing rectangles overlap. Keep lateral pushes shared,
// but let only the actual support tree follow the hand towards the front.
function pushSolver(local,selected,zone){
  const area=bounds[zone],id=selected.id;
  const across=createDrag(local,id,area,{},'push');
  if(zone!=='shelf'||!local.every(b=>2*b.h>area.bottom-area.top))return across;
  const group=new Set(subtree(local,rootOf(local,id)));
  const front=createDrag(local.filter(b=>group.has(b.id)),id,area,{},'push');
  return {move(x,y){
    const view=across.move(x,selected.y);
    const slide=front.move(selected.x,y);
    const positions=new Map(slide.items.map(b=>[b.id,b.y]));
    for(const b of view.items)if(positions.has(b.id))b.y=positions.get(b.id);
    view.contacts=[...view.contacts.filter(c=>c.nx),...slide.contacts.filter(c=>c.ny)];
    return view;
  }};
}

export function pushSurface(items,id){
  const selected=items.find(a=>a.id===id),result=inspect(items);
  const reject=reason=>({valid:false,reason,items:clone(items),guides:[],contacts:[]});
  if(!selected||!result.valid)return {move:()=>reject(result.reason||'未选中书本')};
  const zone=zoneOf(selected);
  const row=items.filter(a=>zoneOf(a)===zone);
  const local=row.map(a=>({...body(a),support:result.byId.get(a.id)}));
  const engine=pushSolver(local,selected,zone);
  return {move(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))return reject('无效的推移位置');
    const view=engine.move(x,y);
    const moved=new Map(view.items.map(a=>[a.id,a]));
    const all=items.map(a=>{
      const p=moved.get(a.id);
      return p?{...a,x:p.x,y:p.y,support:p.support}:{...a};
    });
    const checked=checkSurface(all);
    if(!checked.valid)return reject(checked.reason);
    return {...view,items:all};
  }};
}

