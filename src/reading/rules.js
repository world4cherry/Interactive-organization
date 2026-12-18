import {shelf} from '../shelf/definition.js';
import {beginReading,rack,replace,flat,upright} from './handling.js';
import {checkSurface} from './surfaces.js';
import {checkStability,simulate} from './physics.js';

export const defaults=Object.freeze({gravity:9.8,friction:.55,damping:1.5,power:.65,disturbance:.26,
 leanEnabled:true,chain:true,allowFall:true});
const original=shelf.make().map(b=>({...b,zone:'shelf'}));
const make=()=>original.map(b=>({...b}));
const slanted=b=>!flat(b)&&!upright(b);
const shifted=(a,b,eps)=>a.zone!==b.zone||Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>eps||Math.abs(a.angle-b.angle)>eps;
export function createReading(settings=defaults){
 function validate(input){
  if(!Array.isArray(input)||input.length!==original.length)throw Error('需要完整的七本书');
  const items=original.map(b=>{
   const p=input.find(a=>a?.id===b.id);
   if(!p||!['desk','shelf'].includes(p.zone)||!Number.isFinite(p.angle))throw Error('书本姿态不完整');
   const {zone,x,y,z,angle}=p;
   return {...b,zone,x,y,z,angle};
  });
  const check=checkSurface(items);
  if(!check.valid)throw Error(check.reason);
  const stable=checkStability(rack(items),settings);
  if(!stable.valid)throw Error(stable.reason);
  return items;
 }
 // evaluate runs during preview too. Only validated snapshots can be committed.
 function evaluate(items){
  const valid=items.length===original.length&&checkSurface(items).valid;
  const ready=valid&&items.some((b,i)=>shifted(b,original[i],1));
  return {valid,ready,focus:ready?null:'book3'};
 }
 return {id:'S1',make,validate,drag:beginReading,evaluate};
}

// Apply a single impulse only at withdrawal, never on a timer. A book that
// is already leaning gets a pure release when its prop is taken away.
function excitation(before,after,id,settings){
 const row=rack(after);
 if(!row.length||row.every(b=>!shifted(b,before.find(q=>q.id===b.id),.001))&&row.length===rack(before).length)return null;
 if(row.some(slanted))return {type:'release'};
 const old=before.find(b=>b.id===id);
 if(old?.zone!=='shelf'||!upright(old)||row.some(b=>b.id===id)||!settings.leanEnabled||
     !settings.allowFall||!settings.disturbance)return null;
 const peers=row.filter(b=>upright(b)&&!b.z&&Math.abs(b.x-old.x)-(b.w+old.w)/2<=32);
 const neighbour=peers.filter(b=>b.x<old.x).sort((a,b)=>b.x-a.x)[0]??peers.sort((a,b)=>a.x-b.x)[0];
 return neighbour?{type:'tip',id:neighbour.id,side:Math.sign(old.x-neighbour.x),power:settings.disturbance}:null;
}

export function resolve(before,offer,id,settings=defaults,event){
 if(!offer.valid)return offer;
 const {items}=offer;
 const drive=event??excitation(before,items,id,settings);
 if(!drive)return offer;
 const result=simulate(rack(items),settings,drive);
 if(!result.settled)return {valid:false,reason:'未能停稳，已恢复上一步'};
 const final=replace(items,result.items);
 const check=checkSurface(final);
 if(!check.valid)return check;
 return {valid:true,items:final,flight:{...result,drive,base:items}};
}
