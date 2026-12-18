import {makeStage} from '../drawing/stage.js';
import {layoutFor} from '../drawing/scene.js';
import {trace} from '../drawing/overlay.js';
import {tray} from '../drawing/readout.js';

const $=id=>document.getElementById(id);
const clamp=x=>Math.max(0,Math.min(1,x));
export function studioStage(canvas,preferences,scene){
 const {p}=preferences,desk=layoutFor(p);
 const stage=makeStage(canvas,desk,p,{game:true});
 const layout=()=>stage.resize(preferences.elevation);
 layout();
 let lastHint=null,joyAt=-2000,ready=false;
 function cues(items,fx,goal,hint,phase){
  const status=$('carry');
  const warning=fx?.kind==='carry'?(fx.parked?'松手将滑落':!fx.valid?'这里放不下':fx.aligned?'已对齐':''):'';
  if(status.textContent!==warning){status.textContent=warning;status.hidden=!warning}
  if(hint||lastHint!==hint){
   const target=items.find(q=>q.id===hint);
   const spark=$('spark');
   spark.hidden=!target||!!target.parked;
   if(!spark.hidden){
    const [x,y]=stage.spot(target,.74,0);
    spark.style.left=x+'px';spark.style.top=(y-20)+'px';
   }
   lastHint=hint;
  }
  if(fx||$('traces').childElementCount)
   trace($('traces'),stage,items,desk,p,goal,fx,false,null);
  const stored=phase==='edit'?items.filter(q=>q.parked&&!(q.id===fx?.id&&fx.kind==='carry')):[];
  tray(stored,!!fx);
  for(const b of $('returns').children)b.classList.toggle('lit',b.dataset.retrieve===hint);
 }
 function render(t,items,story){
  const {gesture:f,reduced,drop,phase,hint}=story;
  const goal=story.goal??scene.evaluate(items);
  if(goal.ready&&!ready&&phase==='edit'&&!f)joyAt=t;
  if(!f)ready=goal.ready;
  const w=drop&&!reduced&&!f&&phase==='edit'?clamp(1-(t-drop.at)/190):0;
  const landing=w?{id:drop.id,height:(drop.effect?.z??0)*w*(2-w),weight:w,
   bounce:1.8*Math.sin(w*Math.PI*2)*w}:null;
  // A lifted pencil is still held even beyond the footprint of the desk.
  const shown=f?.kind==='carry'&&f.parked?
   items.map(q=>q.id===f.id?{...q,parked:false}:q):items;
  const joy=phase==='watch'?Math.sin(story.progress*Math.PI):clamp(1-(t-joyAt)/950);
  stage.render(t,shown,desk,f,joy,reduced,landing,{...story,ready:goal.ready});
  cues(items,f,goal,hint,phase);
 }
 return {...stage,desk,layout,render};
}
