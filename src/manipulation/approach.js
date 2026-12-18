// Within the brake zone the effort per unit of travel grows linearly
// with proximity. Invert its integral so subdivision of one stroke does
// not change the stopping point. There is no stored overshoot to unwind.
export function travel(input,gap,{brake,resistance}){
 if(!brake||!resistance||input<=gap-brake)return input;
 const free=Math.max(0,gap-brake);
 const pressure=Math.max(0,brake-gap);
 const slope=3*resistance/brake;
 const rate=1+slope*pressure;
 const effort=input-free;
 return free+2*effort/(rate+Math.sqrt(rate*rate+2*slope*effort));
}

// Forward integral of the same rate. A chain can end a segment early on
// another contact. Charge only for motion that actually happened.
export function effort(distance,gap,{brake,resistance}){
 if(!brake||!resistance||distance<=gap-brake)return distance;
 const from=Math.max(0,brake-gap),to=Math.max(0,brake-gap+distance);
 return distance+1.5*resistance*(to-from)*(to+from)/brake;
}

export function proximity(gap,{brake,resistance}){
 return brake ? .5*resistance*Math.max(0,1-gap/brake) : 0;
}

// probe returns the first safe contact on a normalised [0,1] path.
export function approach(path,probe,params){
 const {brake,resistance}=params;
 const reach=path.length+(resistance?brake:0);
 const hit=probe(t=>path.at(t*reach),reach);
 if(!hit.blocked)return {pose:path.at(path.length),obstacle:null,blocked:false,pressure:0,
  gap:Infinity,travelled:path.length};
 const gap=Math.max(0,hit.t*reach);
 const moved=travel(path.length,gap,params);
 const blocked=moved>=gap-1e-6;
 // Pressure uses unused input, not the last frame's speed. The integral
 // here is the effort already spent inside the brake zone up to contact.
 const pressure=blocked?Math.min(1,.5+Math.max(0,path.length-effort(gap,gap,params))/42):
   proximity(gap-moved,params);
 return {gap,travelled:blocked?gap:moved,pose:blocked?hit.pose:path.at(moved),obstacle:blocked?hit.blocked:null,
  blocked,normal:blocked?hit.normal:null,pressure};
}
