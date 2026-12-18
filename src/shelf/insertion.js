// y=600 is a separate foreground resting place. Its centre is also the
// pickup point of the horizontal cover. Only upright books enter the solver.
export const parking=Object.freeze({x:450,y:600,parked:true});
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const edge=(p,dir)=>p.x+p.w/2*dir;
const EPS=1e-7;

// Measure the actual free intervals after removing the selected book. A
// seam in a packed row is still a target, even with zero gap. The sums of
// widths on each side give the limits of all physically possible openings.
function openings(row,bounds){
  let before=bounds.left,after=bounds.right-row.reduce((s,a)=>s+a.w,0);
  const seams=[];
  for(let i=0;i<=row.length;i++){
    const left=row[i-1],right=row[i];
    const lo=left?edge(left,1):bounds.left;
    const hi=right?edge(right,-1):bounds.right;
    seams.push({slot:i,lo,hi,before,after});
    if(right){before+=right.w;after+=right.w}
  }
  return seams;
}

function aim(seams,x,previous,width,bounds){
  const distance=s=>Math.max(0,s.lo-x,x-s.hi);
  let hit=seams.reduce((a,b)=>distance(a)<=distance(b)?a:b);
  // Keep the target stable around the middle of a spine. The middle
  // itself is not a slot. The two outer ends are reachable even if the
  // first or last book has been pushed all the way against a stop.
  if(previous&&distance(previous)<=distance(hit)+9)hit=previous;
  if(x<=bounds.left+width/2+5)return {hit:seams[0],open:true};
  if(x>=bounds.right-width/2-5)return {hit:seams.at(-1),open:true};
  return {hit,open:distance(hit)<=27};
}

function centre(s,width,x){
  const half=width/2;
  // A wide gap lets the player choose the exact horizontal position.
  // In a narrow gap both sides yield equally until a side runs out of
  // room. The remaining displacement then comes from the other side.
  return s.hi-s.lo>=width
    ?clamp(x,s.lo+half,s.hi-half)
    :clamp((s.lo+s.hi)/2,s.before+half,s.after-half);
}

function openSeam(row,hit,x,width,book,progress){
  const at=centre(hit,width,x);
  const contacts=[];
  for(const dir of [-1,1]){
    let cursor=at+dir*width/2,source=book;
    for(let i=dir<0?hit.slot-1:hit.slot;row[i];i+=dir){
      const p=row[i];
      const push=dir*(cursor-edge(p,-dir));
      if(push<-EPS)break;
      contacts.push({a:source.id,b:p.id,nx:dir,ny:0,pressure:.25+.75*progress});
      if(push<=EPS)break;
      p.x+=dir*push;
      cursor=edge(p,dir);source=p;
    }
  }
  return contacts;
}

// Rebuild each sample from the pickup snapshot. Reversing or changing
// seams gives back the previous gap and never accumulates accidental drift.
export function carryBook(items,book,{bounds,front},originY){
  const byX=(a,b)=>a.x-b.x;
  const other=items.filter(p=>p.id!==book.id).sort(byX);
  const start=book.parked?-1:other.filter(p=>p.x<book.x).length;
  const seams=openings(other,bounds);
  let previous,peak=originY;
  return {move(x,y){
    peak=Math.max(peak,y);
    // Picking up a parked book first crosses the open foreground. Do not
    // wedge the centre seam simply because the pickup pad is in the middle.
    const entry=book.parked?410:peak-18;
    x=clamp(x,bounds.left+book.w/2,bounds.right-book.w/2);
    const {hit,open}=aim(seams,x,previous,book.w,bounds);
    previous=hit;
    const blocked=!open&&y<entry;
    const progress=open?clamp((entry-y)/70,0,1):0;
    const at=centre(hit,book.w,x);
    const row=other.map(a=>({...a}));
    const contacts=progress>0?openSeam(row,hit,x,book.w*progress,book,progress):[];
    const source={...book};
    delete source.parked;
    // Even a partial insertion is a legal release preview: the current
    // gap is retained and the carried book rests on the foreground pad.
    const landing=progress===1
      ?{...source,x:at,y:front-book.h/2+36}
      :{...source,...parking};
    const poses=new Map(row.map(p=>[p.id,p]));
    poses.set(book.id,landing);
    const effect={kind:progress>0?'insert':'carry',id:book.id,x,y,fromY:y,at,
      slot:hit.slot,start,progress,blocked,contact:contacts.length>0,parked:!!book.parked};
    return {items:items.map(p=>poses.get(p.id)),effect,valid:true,contacts,guides:[]};
  }};
}
