import {axes} from '../geometry/layout.js';
import {degrees} from './rod.js';

// Compare movement and angle as fractions of the permitted correction.
// Zero tolerance accepts an already matched coordinate only.
const eps=1e-5;
function ratio(d,limit){
 if(d>limit+eps)return Infinity;
 return d<=eps?0:d/limit;
}
export function snapCost(from,to,{snapDistance,snapAngle,snapSide}){
 const delta={x:to.x-from.x,y:to.y-from.y};
 if(Math.abs(axes(to.angle).across(delta))>snapSide+eps)return Infinity;
 const d=ratio(Math.hypot(delta.x,delta.y),snapDistance);
 const a=ratio(Math.abs(degrees(to.angle-from.angle)),snapAngle);
 return Math.hypot(d,a);
}

// The scene supplies eligible targets and their priority. Hysteresis never
// extends the capture radius or holds on to a now-ineligible target.
export function chooseSnap(candidates,previousKey=null){
 let best=null,prior=null;
 for(const q of candidates){
  if(!Number.isFinite(q.score))continue;
  if(q.key===previousKey)prior=q;
  if(!best||q.priority>best.priority||q.priority===best.priority&&(
   q.score<best.score-eps||Math.abs(q.score-best.score)<=eps&&q.key<best.key))best=q;
 }
 return prior&&prior.priority===best.priority&&prior.score<=best.score+.08?prior:best;
}
