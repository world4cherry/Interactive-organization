import {sweep} from './footprint.js';
import {pairSweep,pairGap} from './pairs.js';
import {travel,effort,proximity} from '../manipulation/approach.js';
import {contactEpsilon as EPS} from '../geometry/pairs.js';
import {exitFraction} from './surface.js';

const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const offset=(a,d,t)=>({...a,x:a.x+d.x*t,y:a.y+d.y*t});

const arcStep=6;

// Only the approaching normal component drives a passive body. Optional
// tangential coupling allows a fraction of the stroke to follow it.
function displacement(at,length,b,n,turn,transfer){
 const a=at(0),end=at(1),x=end.x-a.x,y=end.y-a.y;
 const dot=x*n.x+y*n.y;
 let push=-dot;
 if(turn){
  // Contact may be at either end of the rod. The rate of change of its
  // signed separation measures actual contact speed rather than centre speed.
  const start=pairGap(a,b).gap;
  const rate=(start-pairGap(at(.002),b).gap)/.002;
  const bend=length*length/(2*Math.hypot(a.w,a.h/2));
  push=Math.max(rate,-pairGap(end,b).gap,0)+bend;
 }
 return {x:-n.x*push+(1-transfer)*(x-dot*n.x),
         y:-n.y*push+(1-transfer)*(y-dot*n.y)};
}

function relativeHit(at,length,turn,b,delta){
 const local=t=>offset(at(t),delta,-t);
 const reach=turn?length+Math.hypot(delta.x,delta.y):distance(local(0),local(1));
 return reach>EPS?pairSweep(local,reach,b):null;
}

// First solve the original translations in contact order. The optional
// angular response is swept separately on the resulting legal snapshot.
function predict(state,links,root,at,length,turn,transfer){
 const plans=new Map([[root,{at,length,turn}]]);
 for(const [j,{from,normal,lock}] of links){
  const a=plans.get(from),b=state[j];
  const delta=displacement(a.at,a.length,b,normal,a.turn,lock?0:transfer);
  plans.set(j,{at:t=>offset(b,delta,t),delta,length:Math.hypot(delta.x,delta.y)});
 }
 return plans;
}

// Compare moving pairs in the frame of the follower. This catches a
// second ridge or face that might clip another pencil during a slide.
function firstHit(state,plans,root,layout){
 let event=null;
 // Search for newly touched neighbours before rechecking existing
 // contacts. A zero-time event costs no movement, so we can replan now.
 for(const [i,a] of plans){
  if(i!==root){
   const wall=sweep(a.at,a.length,layout);
   if(wall.blocked&&wall.t<=(event?.t??1))event={...wall,i};
  }
  for(let j=0;j<state.length;j++){
   if(plans.has(j)||state[j].parked)continue;
   const hit=pairSweep(a.at,a.length,state[j]);
   if(hit&&hit.t<(event?.t??1))event={...hit,i,j};
   if(event?.t===0)return event;
  }
 }
 const done=new Set();
 for(const [i,a] of plans){
  done.add(i);
  for(const [j,b] of plans){
   if(done.has(j))continue;
   const hit=relativeHit(a.at,a.length,a.turn,state[j],b.delta);
   if(hit&&hit.t<(event?.t??1))event={...hit,i,j};
  }
 }
 return event;
}

// The support boundary is not a wall. Compare centre crossings to every
// impact, including exits that happen partway around an end-pivot arc.
function firstExit(plans,surface){
 if(!surface)return null;
 let first=Infinity,travel=0;
 const crossings=[];
 for(const [i,a] of plans){
  const t=exitFraction(a.at,a.length,surface,a.turn);
  if(t===null)continue;
  first=Math.min(first,t);
  travel=Math.max(travel,a.length);
  crossings.push({i,t});
 }
 if(!crossings.length)return null;
 // Two numerically distinct roots can be the same physical crossing.
 // Account for both before stopping a stroke whose driver also left.
 const indices=crossings.filter(c=>(c.t-first)*travel<=EPS).map(c=>c.i);
 return {t:first,indices};
}

// A sideways stroke can slide past the tip or the raised rings. Stop
// transferring at separation, even for a single, very large pointer jump.
function parting(plans,links,t){
 for(const [j,{from,lock}] of links){
  if(lock)continue;
  const a=plans.get(from),b=plans.get(j);
  if(a.turn||a.length<1e-4)continue;
  const apart=f=>pairGap(a.at(f),b.at(f)).gap>1e-5;
  if(!apart(t))continue;
  let low=0,high=t;
  while((high-low)*a.length>1e-4){
   const mid=(low+high)/2;
   if(apart(mid))high=mid;else low=mid;
  }
  t=high;
 }
 return t;
}

// Keep impact history for one-shot sounds. Pressure and highlighting use
// only the final chain connected to the driver. Turning plans reserve a
// small arc-to-chord margin for conservative transfer (see displacement).
function activeContacts(state,root,contacts,turn){
 const byId=new Map(state.map(a=>[a.id,a]));
 const touch=new Set([state[root].id]),live=[];
 const radius=Math.hypot(state[root].w,state[root].h/2);
 const tolerance=turn?arcStep*arcStep/radius:1e-5;
 for(const c of contacts.values()){
  const b=byId.get(c.b);
  if(!touch.has(c.a))continue;
  if(b){
   if(pairGap(byId.get(c.a),b).gap>tolerance)continue;
   touch.add(c.b);
  }
  live.push(c);
 }
 touch.delete(state[root].id);
 return {peers:[...touch],live};
}

export function advance(items,id,path,turn,p,layout,free,response=null){
 const root=items.findIndex(a=>a.id===id),state=items.slice();
 const links=new Map(),pushed=new Set(),hits=new Set(),contacts=new Map();
 const escaped=[];
 const inactive=()=>({items:state,pose:state[root],escaped,pushed:[...pushed],
  peers:[],limit:false,obstacle:null,blocked:false,pressure:0,contacts:[]});
 if(state[root].parked)return inactive();
 const end=free.travelled;
 let budget=path.length,position=0,stop=null,limit=false;
 const record=(i,b,n)=>contacts.set(i+':'+b,{a:items[i].id,b,nx:-n.x,ny:-n.y});
 // Spend the input up to each actual impact, then increase the effort for
 // the remaining stroke. No pointer overshoot or links survive reversal.
 for(let iter=0;budget>EPS&&position<end-EPS&&iter<1024;iter++){
  const speed=(turn&&links.size?p.turnPush:1)/(1+links.size*p.chainResistance);
  // One shared effort budget. First scale the remaining input by the
  // current chain load, then invert static braking at the current gap.
  const gap=free.gap-position;
  const length=Math.min(travel(budget*speed,gap,p),end-position,turn&&links.size?arcStep:Infinity,
   response?.stepLimit(links,budget)??Infinity);
  const start=position;
  const plans=predict(state,links,root,t=>path.at(start+t*length),length,turn,p.transfer);
  const hit=firstHit(state,plans,root,layout);
  const exit=firstExit(plans,layout.surface);
  const fraction=parting(plans,links,Math.min(exit?.t??1,hit?.t??1));
  if(fraction>0){
   for(const [i,a] of plans){
    state[i]=a.at(fraction);
    if(i!==root&&a.length*fraction>EPS)pushed.add(state[i].id);
   }
   position+=length*fraction;
   budget-=effort(length*fraction,gap,p)/speed;
  }
  if(exit&&fraction===exit.t){
   for(const i of exit.indices){
    state[i]={...state[i],parked:true};
    escaped.push(state[i].id);
    pushed.delete(state[i].id);
   }
   if(state[root].parked)return inactive();
   // Spending the rest of the stroke no longer costs the missing
   // follower's resistance. Rebuild only contacts still on the table.
   links.clear();contacts.clear();
   continue;
  }
  if(!hit||fraction<hit.t){
   // Resolve simultaneous contacts before turning. Even a tiny turn
   // changes the contact patch and normal on the next sweep.
   if(fraction>0&&links.size)response?.apply(state,plans,links,fraction);
   links.clear(); // A rotating tip can part company on the very next arc.
   continue;
  }
  const {i,j,normal}=hit;
  if(hit.blocked){
   stop=hit.blocked;record(i,stop,normal);break;
  }
  const peer=state[j].id;
  hits.add(peer);
  record(i,peer,normal);
  if(links.has(j)){
   // At a ridge the new normal can replace the old one if it lets
   // the old contact open. Otherwise both axes are constrained.
   const edge=links.get(j);
   if(edge.lock||edge.from!==i){stop='pencil';break}
   const a=plans.get(i),start=a.at(0),end=a.at(1);
   const x=end.x-start.x,y=end.y-start.y,dp=x*normal.x+y*normal.y;
   const opens=(x-dp*normal.x)*edge.normal.x+(y-dp*normal.y)*edge.normal.y;
   if(!a.turn&&opens>EPS){
    edge.normal=normal;
    edge.hit=response?.engage(state[i],state[j],normal);
   }
   else edge.lock=true;
  }else{
   limit=links.size>=p.pushLimit;
   if(limit||(turn&&!p.turnPush)){stop='pencil';break}
   links.set(j,{from:i,normal,hit:response?.engage(state[i],state[j],normal)});
  }
 }
 if(!hits.size&&!escaped.length)return {...free,items:items.map(a=>a.id===id?free.pose:a)};
 if(!stop&&position>=end-EPS&&free.blocked){
  stop=free.obstacle;record(root,stop,free.normal);
 }
 const blocked=!!stop||(budget>EPS&&position<end-EPS);
 const {peers,live}=activeContacts(state,root,contacts,turn);
 const speed=(turn?p.turnPush:1)/(1+peers.length*p.chainResistance);
 const pressure=blocked?1:Math.max(proximity(free.gap-position,p),
  peers.length ? .2+.04*peers.length+.55*(1-speed) : 0);
 return {items:state,pose:state[root],pushed:[...pushed],peers,hits:[...hits],limit,escaped,
  obstacle:stop??(peers.length?'pencil':null),blocked,pressure,
  contacts:live.map(c=>({...c,pressure}))};
}

export function pencilUnder(items,pose){
 return items.find(q=>!q.parked&&q.id!==pose.id&&pairGap(pose,q).gap<-EPS);
}
