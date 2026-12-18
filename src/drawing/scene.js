import {worktop,supported} from './surface.js';
import {inspect} from './footprint.js';
import {pencilDrag} from './drag.js';
import {pairGap} from './pairs.js';
import {contactEpsilon} from '../geometry/pairs.js';
import {lookup,palette} from './examples.js';
import {degrees} from '../manipulation/rod.js';

export {examples} from './examples.js';
export const pencil=Object.freeze({id:'pencil0',type:'pencil',model:'coral',index:0,
 w:228,h:32,depth:32,z:0,support:null});
export function layoutFor(params){
 return {surface:worktop,paper:{x:450,y:255,w:params.paperW,h:params.paperH},
   block:{x:719,y:222,w:132,h:82}};
}
export function readGoal(p,params,layout=layoutFor(params)){
 if(p.parked)return {valid:true,pressed:false,covered:false,overlap:0,blocked:null,
  issues:['parked'],ready:false,viewable:false,focus:p.id};
 const physical=inspect(p,layout);
 if(layout.surface&&!supported(p,layout.surface)){
  physical.valid=false;physical.blocked='unsupported';
 }
 const covered=physical.overlap>params.tolerance+1e-5;
 const issues=physical.valid?[]:[physical.blocked];
 if(covered)issues.push('paper');
 return {...physical,covered,issues,ready:physical.valid&&!covered,viewable:physical.valid,
  focus:covered||!physical.valid?p.id:null};
}

// Stored pencils remain in history, but cannot collide, cover the paper
// or count as a successfully cleared drawing surface.
export function tableGoal(items,params,layout=layoutFor(params)){
 const details=items.map(p=>({id:p.id,...readGoal(p,params,layout)}));
 const clashes=[];
 for(let i=0;i<items.length;i++)for(let j=0;j<i;j++){
  if(items[i].parked||items[j].parked)continue;
  if(pairGap(items[i],items[j]).gap < -contactEpsilon)clashes.push([items[i].id,items[j].id]);
 }
 const invalid=details.find(d=>!d.valid);
 const blocked=invalid?.blocked??(clashes.length?'pencil':null);
 const valid=!blocked;
 const pressed=details.some(d=>d.pressed);
 const coveredIds=details.filter(d=>d.covered).map(d=>d.id);
 const covered=coveredIds.length>0;
 const overlap=Math.max(0,...details.map(d=>d.overlap));
 const issues=[...new Set([...details.flatMap(d=>d.issues),...(clashes.length?['pencil']:[])])];
 const parked=items.filter(q=>q.parked).map(q=>q.id);
 return {valid,blocked,clashes,pressed,overlap,covered,coveredIds,issues,details,parked,
  ready:valid&&!covered&&!parked.length,viewable:valid&&!parked.length,
  focus:invalid?.id??clashes[0]?.[0]??parked[0]??coveredIds[0]??null};
}

export function drawingScene(params,example='free'){
 const start=lookup(example).make(layoutFor(params),pencil).map((pose,index)=>
   ({...pencil,...pose,model:palette[index],index,id:'pencil'+index}));
 const evaluate=items=>tableGoal(items,params);
 function validate(items){
  if(!Array.isArray(items)||items.length!==start.length)throw Error('彩铅数量不符');
  const poses=start.map((base,i)=>{
   const p=items[i];
   if(!p||![p.x,p.y,p.angle].every(Number.isFinite)||
      !['id','w','h','depth','z','support','index','type','model'].every(k=>p[k]===base[k]))
    throw Error('无效的彩铅姿态');
   if(p.parked!==undefined&&typeof p.parked!=='boolean')throw Error('无效的暂存标记');
   return {...base,x:p.x,y:p.y,angle:degrees(p.angle),...p.parked&&{parked:true}};
  });
  if(!evaluate(poses).valid)throw Error('彩铅必须放在桌内空位');
  return poses;
 }
 return {id:'S2.1.1',make:()=>start.map(p=>({...p})),evaluate,validate,
  drag:(items,id,point,intent)=>pencilDrag(items,id,point,intent,{...params},layoutFor(params))
 };
}
