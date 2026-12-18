import {pencilContact} from './contact.js';
import {safeTurn} from './deflect.js';

const radians=Math.PI/180;
const EPS=1e-7;

// A stroke owns its angular budget. Store the true contact on the receiver,
// so the diagnostic mark can be reprojected after it slides and turns.
function carriedPoint(hit,pose){
 const dx=hit.point.x-hit.start.x,dy=hit.point.y-hit.start.y;
 const a=(pose.angle-hit.start.angle)*radians,c=Math.cos(a),s=Math.sin(a);
 return {x:pose.x+c*dx-s*dy,y:pose.y+s*dx+c*dy};
}

export function responseRate(contact,halfLength,p,multiple=false){
 if(!p.passive||contact.flat||Math.abs(contact.lever)<=p.yawDead)return 0;
 const arm=(Math.abs(contact.lever)-p.yawDead)/(1-p.yawDead);
 return Math.sign(contact.lever)*p.yawPower*arm*(multiple?p.yawChain:1)/(halfLength*radians);
}

export function passiveResponse(original,p,layout){
 const totals=new Map();
 let last=null;
 function engage(a,b,n){
  const hit=pencilContact(a,b,n);
  return {...hit,start:b,rate:responseRate(hit,b.w/2,p)};
 }
 function available(j){return Math.max(0,p.yawLimit-(totals.get(j)?.spent??0))}
 function stepLimit(links,budget){
  if(links.size>1&&!p.yawChain)return Infinity;
  for(const [j,edge] of links)if(edge.hit.rate&&available(j)>EPS)return Math.max(4,budget/12);
  return Infinity;
 }
 function apply(state,plans,links,fraction){
  let turned=false,primary=null;
  for(const [j,edge] of links){
   const b=state[j],hit=edge.hit;
   const {force,lever}=hit,shift=plans.get(j).delta;
   const distance=Math.max(0,shift.x*force.x+shift.y*force.y)*fraction;
   if(distance<=EPS)continue;
   const prior=totals.get(j)??{total:0,spent:0};
   const rate=hit.rate*(links.size>1?p.yawChain:1);
   const wanted=distance*rate;
   const request=Math.sign(wanted)*Math.min(Math.abs(wanted),available(j));
   const {pose,applied,blocked}=safeTurn(state,j,request,layout);
   state[j]=pose;
   const total=prior.total+applied;
   totals.set(j,{total,spent:prior.spent+Math.abs(applied)});
   if(applied)turned=true;
   const record={id:b.id,driver:state[edge.from].id,origin:original[j],point:carriedPoint(hit,pose),
    force,lever,delta:applied,total,blocked,flat:hit.flat,limited:available(j)<=EPS};
   if(!primary||(!primary.total&&total))primary=record;
  }
  if(primary)last=primary;
  return turned;
 }
 return {engage,apply,stepLimit,get impact(){return last}};
}
