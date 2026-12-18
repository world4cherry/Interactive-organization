// Integrate horizontal travel segment-by-segment. The first gap is free.
// Each additional book costs a little input travel, to a bounded maximum.
// The existing motion solver still owns actual contacts and wall stops.
export function weightedPush(source,driver,solver,{load=.065,limit=18}={}){
 let last=driver.x,command=driver.x,dir=0,items=source;
 let origin=last,base=command,row=items;
 return {move(x,y){
  const delta=x-last,sign=Math.sign(delta);
  if(sign){
   // Integrate from the beginning of this stroke. Intermediate alignment
   // snaps must not change the load just because more frames were sampled.
   if(sign!==dir){origin=last;base=command;row=items;dir=sign}
   const self=row.find(b=>b.id===driver.id);
   const ahead=row.filter(b=>!b.parked&&(b.x-self.x)*sign>0).sort((a,b)=>(a.x-b.x)*sign);
   let left=Math.abs(x-origin),cost=0,n=0,prev=self;
   for(const p of ahead){
    const gap=Math.max(0,sign*(p.x-prev.x)-(p.w+prev.w)/2);
    const rate=1+n*load;
    const advance=Math.min(gap,left/rate);
    left=Math.max(0,left-advance*rate);
    cost+=advance*(rate-1);
    if(!left)break;
    n++;prev=p;
   }
   cost+=left-left/(1+n*load);
   command=base+x-origin-sign*Math.min(limit,cost);
  }
  last=x;
  const view=solver.move(command,y);
  items=view.items;
  return view;
 }};
}
