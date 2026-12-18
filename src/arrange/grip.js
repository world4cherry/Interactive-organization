// Fractional regions in the book's own coordinates. In particular a flat
// book's two ends are still v=0 and v=1, independent of its facing.
export const gripDefaults=Object.freeze({
  top:.75,foot:.24,end:.2,slop:3.5,travel:14,upTravel:18,ratio:1.5
});

export function createGrip(book,hit,params={}){
  const p={...gripDefaults,...params};
  const v=Number.isFinite(hit?.v)?Math.max(0,Math.min(1,hit.v)):.5;
  const angle=Math.abs(book.angle??0);
  let candidate='push';
  if(book.zone!=='desk'){
    if(angle>=89.9){
      if(v<=p.end||v>=1-p.end)candidate='raise';
    }else if(v>=p.top)candidate='pivot';
    else if(angle>.1&&v<=p.foot)candidate='foot';
  }
  // The pointer layer must not cancel a hold for motion that the grip
  // classifier itself would ignore. Both distances use scene units.
  const slop=Number.isFinite(p.slop)&&p.slop>=0?p.slop:gripDefaults.slop;
  const beyondSlop=(dx,dy)=>Math.hypot(dx,dy)+1e-7>=slop;
  let kind=null;
  return {beyondSlop,move(dx,dy,dt){
    // No dependence on event rate. A pause, a curved stroke or a reversal
    // after the initial decision cannot change the chosen manipulation.
    const x=Math.abs(dx),y=Math.abs(dy),d=Math.hypot(x,y);
    if(!kind&&beyondSlop(dx,dy)){
      if(candidate==='push')kind='push';
      else if(candidate==='raise'){
        if(-dy>=p.upTravel&&-dy>=x*p.ratio)kind='raise';
        else if(d>=p.upTravel*1.2||dy>=p.travel*.55||x>=Math.max(y,p.travel*.7))kind='push';
      }else{
        if(x>=p.travel&&x>=y*p.ratio)kind=candidate;
        else if(d>=p.travel*1.2||y>=Math.max(x,p.travel*.7))kind='push';
      }
    }
    return {kind,dx,dy,dt,candidate};
  }};
}
