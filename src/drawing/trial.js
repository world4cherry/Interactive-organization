// Feed identical world-space input through the same gesture solver that
// handles a real pointer. A slow renderer may batch samples, never skip one.
export const stroke={samples:22,dy:110,duration:720};
export function trialStep(session,sample){
 const h=session.hand;
 return session.move(h.source.x,h.source.y+stroke.dy*sample/stroke.samples);
}
export function runTrial(session,{move,finish,reduced}){
 const p=session.items[0];
 if(!session.begin(p.id,p.x,p.y,{hit:{u:.5,v:0}}))return null;
 let frame,started,sample=0;
 function step(now){
  started??=now;
  const target=reduced?stroke.samples:Math.min(stroke.samples,1+Math.floor((now-started)*stroke.samples/stroke.duration));
  while(sample<target){
   const before=session.hand.view;
   const view=trialStep(session,++sample);
   move({before,view,id:p.id,dx:0,dy:stroke.dy/stroke.samples,dt:stroke.duration/stroke.samples});
  }
  if(sample===stroke.samples)finish(session.hand);
  else frame=requestAnimationFrame(step);
 }
 frame=requestAnimationFrame(step);
 return ()=>{cancelAnimationFrame(frame);session.cancel()};
}
