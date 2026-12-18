import {drawingScene} from '../drawing/scene.js';
import {defaults} from '../drawing/settings.js';
import {worktop} from '../drawing/surface.js';
import {studioGoal} from './order.js';
import {withAlignment} from './align.js';

// Pose format remains compatible. Keep the previous completion policy's
// entire pair read-only, even if the first new bookmark replaces its draft.
export const previousKey='tidy.studio.session.22';
export const storageKey='tidy.studio.session.222';
const sceneId='S2',version=1;
const {paperW,paperH,tolerance}=defaults;
const sheet={paperW,paperH,tolerance};

// A parked pencil stores only a reference point for pickup. A long carry
// can end well outside the canvas. Bound this point before committing it,
// and reject any archive that could not have been produced by a commit.
function pickupPoint(p){
 const {x,y,w,h}=worktop;
 return {
  x:Math.max(x-1.5*w,Math.min(x+1.5*w,p.x)),
  y:Math.max(y-1.5*h,Math.min(y+1.5*h,p.y))
 };
}

const record=(data,keys)=>data&&typeof data==='object'&&!Array.isArray(data)&&
 Object.keys(data).length===keys.length&&keys.every(k=>Object.hasOwn(data,k));

export function studioScene(params={}){
 const tuning={...defaults};
 const scene=drawingScene(tuning,'studio');
 const template=scene.make();
 // The paper and completion policy are fixed for the life of the scene.
 // Only committed snapshots are immutable. Live drag previews are not.
 const goals=new WeakMap();
 function evaluate(items){
  if(goals.has(items))return goals.get(items);
  const goal=studioGoal(items,scene.evaluate(items));
  if(Object.isFrozen(items)&&items.every(Object.isFrozen))goals.set(items,goal);
  return goal;
 }
 function validate(items){
  const poses=scene.validate(items);
  for(const p of poses)if(p.parked)Object.assign(p,pickupPoint(p));
  return poses;
 }
 function archive(items){
  const poses=validate(items).map(({id,x,y,angle,parked})=>
   ({id,x,y,angle,...parked&&{parked:true}}));
  return {scene:sceneId,version,items:poses};
 }
 function reopen(data,completed=false){
  if(!record(data,['scene','version','items'])||data.scene!==sceneId||data.version!==version||
     !Array.isArray(data.items)||data.items.length!==template.length)
   throw Error('画桌存档格式不符');
  // Allow records to be reordered, never to replace the model, dimensions,
  // original colour index or support. Missing and repeated IDs both fail.
  const poses=scene.validate(template.map(base=>{
   const q=data.items.find(p=>p?.id===base.id);
   const keys=['id','x','y','angle'];
   if(q?.parked===true)keys.push('parked');
   if(!record(q,keys)||![q.x,q.y,q.angle].every(Number.isFinite)||q.angle< -180||q.angle>=180)
    throw Error('彩铅记录不符');
   if(q.parked){
    const point=pickupPoint(q);
    if(q.x!==point.x||q.y!==point.y)throw Error('暂存位置超出范围');
   }
   return {...base,...q};
  }));
  if(completed&&!evaluate(poses).ready)throw Error('彩铅还没有摆齐');
  return poses;
 }
 const previous={key:previousKey,recover(data){
  const poses=reopen(data);
  // Only accept work the old version could have completed. Corrupt,
  // parked or paper-covering data must never become a replacement draft.
  return scene.evaluate(poses).ready&&!evaluate(poses).ready?archive(poses):null;
 }};
 return {...scene,id:sceneId,validate,archive,reopen,previous,
  drag(...args){
   // Read live feel settings only at gesture start. The paper and clearance
   // criterion remain identical for the initial layout, undo and reload.
   Object.assign(tuning,defaults,params,sheet);
   const engine=scene.drag(...args);
   return params.align===false?engine:withAlignment(engine,scene.evaluate,params);
  },
  evaluate
 };
}
