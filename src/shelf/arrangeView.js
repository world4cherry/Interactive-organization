import {clamp} from './projection.js';

const smooth=k=>{k=clamp(k);return k*k*(3-2*k)};
const mix=(a,b,t)=>a+(b-a)*t;
const ray=Math.tan(40*Math.PI/180);
export const tableZ=-72;
const inHand=e=>e?.kind==='insert'||e?.kind==='carry';

// While the opening is narrower than the full book, keep the binding in
// front of the row. Moving along the camera ray keeps the grasp near the
// pointer. The last short stroke into the row starts only at full clearance.
function carrying(a,hand,row){
 const progress=hand.progress??0;
 const far=Math.max(...row.map(q=>q.y+q.h/2))+a.h/2+12;
 const turn=hand.parked?smooth((hand.y-465)/133):0;
 const reach=Math.max(0,hand.y-410);
 const y=mix(far+Math.min(86,reach*.53),600,turn);
 const desired=hand.blocked?Math.max(hand.y,226):Math.max(hand.y,125);
 const lift=mix(Math.max(9,(y-desired)*ray-22),tableZ+21,turn**5);
 const half=mix(a.w,a.depth,turn)/2;
 const x=clamp(mix(hand.x,hand.at,smooth(progress*1.35)),24+half,876-half);
 return {x,y,lift,turn,free:true};
}
function home(a){
 return {x:a.x,y:a.y,lift:a.parked?tableZ:0,turn:a.parked?1:0,free:!!a.parked};
}

export function arrangeView(){
 const tracks=new Map();
 let seating=null,dropping=null;
 return function sample(now,items,{gesture,held,drop,reduced}){
  const hand=inHand(gesture)?gesture:null;
  const released=!held&&inHand(drop?.effect)&&now-drop.at<305?drop:null;
  const row=items.filter(b=>!b.parked&&b.id!==hand?.id);
  const poses=new Map();
  if(!hand||hand.progress<1)seating=null;
  if(!released)dropping=null;
  for(const a of items){
   let pose=home(a);
   if(hand?.id===a.id){
    const free=carrying(a,hand,row);
    pose=free;
    if(hand.progress>=1){
     if(!seating||seating.id!==a.id||seating.slot!==hand.slot)
       seating={at:now,id:a.id,slot:hand.slot};
     const t=reduced?1:smooth((now-seating.at)/160);
     pose={x:a.x,y:mix(free.y,a.y,t),lift:mix(free.lift,0,t),turn:0,free:true};
    }
   }else if(released?.id===a.id&&!reduced){
    if(dropping?.at!==released.at){
     const from=tracks.get(a.id)??carrying(a,released.effect,row);
     dropping={at:released.at,from};
    }
    const {from}=dropping;
    if(a.parked){
     // Rotate around the book's centre only after it clears the lip.
     const t=clamp((now-released.at)/300);
     pose={x:mix(from.x,a.x,smooth(t*1.24)),y:mix(from.y,a.y,smooth(t*1.55)),
      lift:mix(from.lift,tableZ,smooth((t-.54)/.46)),turn:mix(from.turn,1,smooth((t-.17)/.79)),free:true};
    }else{
     const t=smooth((now-released.at)/182);
     pose={x:a.x,y:mix(from.y,a.y,t),lift:mix(from.lift,0,t),turn:0,free:t<1};
    }
   }
   poses.set(a.id,pose);tracks.set(a.id,pose);
  }
  function endX(homeX,side){
   if(gesture?.kind==='press'&&gesture.side===side)return gesture.x;
   if(!held&&!reduced&&drop?.effect?.kind==='press'&&drop.effect.side===side)
    return mix(drop.effect.x,homeX,smooth((now-drop.at)/190));
   return homeX;
  }
  return {poses,endX,active:!!released||!!gesture};
 };
}
