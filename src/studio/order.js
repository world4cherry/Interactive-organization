import {degrees} from '../manipulation/rod.js';
import {axes,clusters,intervals,span} from '../geometry/layout.js';
import {outline} from '../drawing/footprint.js';
import {supported} from '../drawing/surface.js';

// Distances in pen diameters except for the longitudinal alignment band.
// Discover neighbours before inspecting their directions: a flipped pen
// inside an otherwise neat row cannot exempt itself by forming a new row.
export const orderLimits=Object.freeze({
 groupRadius:3,spacing:1.75,spread:.30,edge:12,parallel:5,
 fanMin:2,fanMax:11,fanStepSpread:3,fanSweep:32
});
const eps=1e-5;
const difference=(a,b)=>Math.abs(degrees(a.angle-b.angle));
export {axes};
const fail=(issue,p,reason)=>({neat:false,issue,focus:p.id,reason});
const worst=(group,score)=>group.reduce((a,b)=>score(a)>=score(b)?a:b);
function outlier(group,delta){
 return worst(group,p=>group.reduce((s,q)=>s+delta(p,q),0));
}

function row(group,rules,width){
 if(group.length===1)return fail('alone',group[0],'这支笔落单了，移到另一支笔旁边');
 const odd=outlier(group,difference);
 if(group.some(p=>difference(odd,p)>90))
  return fail('direction',odd,'这一组的笔尖要朝同一边，试试把这支笔调头');
 // Unwrap around a member, never around zero: −179° and 179° are adjacent.
 const a=group[0].angle;
 const mean=a+group.reduce((s,p)=>s+degrees(p.angle-a),0)/group.length;
 const {along,across}=axes(mean);
 const sorted=[...group].sort((p,q)=>across(p)-across(q));
 const angles=sorted.map(p=>degrees(p.angle-mean));
 const steps=angles.slice(1).map((v,i)=>v-angles[i]);
 const fan=span(angles)>rules.parallel+eps;
 if(fan&&(sorted.length<3||span(angles)>rules.fanSweep+eps||
   span(steps)>rules.fanStepSpread+eps||steps.some(v=>Math.sign(v)!==Math.sign(steps[0])||
    Math.abs(v)<rules.fanMin-eps||Math.abs(v)>rules.fanMax+eps))){
  const kink=sorted.find((p,i)=>i>0&&i<sorted.length-1&&Math.abs(steps[i]-steps[i-1])>rules.fanStepSpread+eps);
  return fail('angle',kink??odd,'拨一拨笔端，让这组笔平行或均匀展开');
 }
 const offset=(p,q)=>Math.abs(along(p)-along(q));
 const ends=sorted.map(along);
 if(span(ends)>rules.edge+eps)return fail('edge',outlier(sorted,offset),'顺着笔身推一点，把这组笔的端头对齐');
 const gaps=intervals(sorted,across);
 const largest=Math.max(...gaps),i=gaps.indexOf(largest);
 if(largest>rules.spacing*width+eps)return fail('gap',sorted[i===0?0:i+1],'这两支笔离得有些远，往一起靠一靠');
 if(span(gaps)>rules.spread*width+eps){
  const j=gaps.findIndex((v,i)=>i>0&&Math.abs(v-gaps[i-1])>rules.spread*width);
  return fail('spacing',sorted[j>0?j:i+1],'挪一挪这支笔，让相邻的空隙差不多宽');
 }
 return {neat:true,kind:fan?'fan':'row',ids:sorted.map(p=>p.id)};
}

export function onDesk(p){
 return outline(p).every(point=>supported(point));
}

// Local arrangement checks are useful even while another pencil still
// covers the paper. The scene, not this function, decides when to finish.
export function groupOrders(pens,rules=orderLimits){
 if(!pens.length)return [];
 const width=pens[0].h;
 return clusters(pens,width*rules.groupRadius+eps).map(group=>({
  group,order:row(group,rules,width)
 }));
}

export function checkOrder(pens,rules=orderLimits){
 const over=pens.find(p=>!onDesk(p));
 if(over)return fail('overhang',over,'这支笔伸出了桌沿，把它往里挪一点');
 if(!pens.length)return {neat:false,issue:'empty',focus:null};
 const rows=groupOrders(pens,rules).map(r=>r.order);
 // A singleton is never a completed arrangement, even next to a tidy four.
 const lone=rows.find(r=>r.issue==='alone');
 if(lone)return lone;
 return rows.find(r=>!r.neat)??{neat:true,groups:rows,issue:null,focus:null};
}

export function studioGoal(items,physical){
 const goal={...physical,viewable:physical.valid};
 if(!physical.ready)return {...goal,neat:false};
 const order=checkOrder(items);
 if(order.neat)return {...goal,neat:true,order};
 return {...goal,ready:false,neat:false,order,focus:order.focus,issues:[...goal.issues,order.issue]};
}
