import {contactEpsilon} from '../geometry/pairs.js';
import {degrees} from '../manipulation/rod.js';
import {sweep} from './footprint.js';
import {pairSweep} from './pairs.js';

// A passive pencil turns about its own centre only after translation.
// Every other pencil, including the driver, stays fixed for this sweep.
export function safeTurn(items,index,delta,layout){
 const start=items[index];
 if(start.parked)return {pose:start,applied:0,blocked:false};
 const travel=Math.hypot(start.w,start.h)*.5*Math.abs(delta)*Math.PI/180;
 if(travel<=contactEpsilon)return {pose:start,applied:0,blocked:false};
 const at=t=>t===0?start:{...start,angle:degrees((start.angle??0)+delta*t)};
 // A safe end pose alone cannot rule out a collision in the middle of
 // the arc. Each first impact shortens the remaining search interval.
 let end=sweep(at,travel,layout).t;
 for(let i=0;i<items.length&&travel*end>contactEpsilon;i++){
  if(i===index||items[i].parked)continue;
  const hit=pairSweep(t=>at(t*end),travel*end,items[i]);
  if(hit)end*=hit.t;
 }
 if(travel*end<=contactEpsilon)return {pose:start,applied:0,blocked:true};
 return {pose:at(end),applied:delta*end,blocked:end<1};
}
