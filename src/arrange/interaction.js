import {bindReading} from '../reading/controls.js';
import {bookBox} from '../reading/physicsShape.js';
import {tuning} from './tuning.js';
import {insert} from './seams.js';

const $=id=>document.getElementById(id);
export function controls(ctx,settings){
 const {session,stage,display,phase}=ctx;
 const base=bindReading(ctx,settings,{
  tuning,insert:(...args)=>insert(...args,settings),
  tap(b,notice){
   notice(b.zone==='desk'?'长按拿起，送到架上或另一册封面上':
    Math.abs(b.angle)>89?'抓住书的一端往上提':'推中部，拨书顶，长按拿起');
  }
 });
 let previous=session.committed,at=-1000,neat=[],cheer=false;
 function feedback(){
  if(session.hand||base.busy()||previous===session.committed)return;
  const old=previous;previous=session.committed;
  if(phase()!=='edit')return;
  const {groups,ready}=session.goal;
  const changed=new Set(previous.filter((b,i)=>b.x!==old[i].x||b.y!==old[i].y||b.angle!==old[i].angle).map(b=>b.id));
  neat=groups.filter(g=>g.tidy&&g.ids.some(id=>changed.has(id))&&(g.ids.length>1||ready)).flatMap(g=>g.ids);
  at=performance.now();cheer=ready;
 }
 function remember(){
  if(base.busy()||session.hand)return;
  const result=ctx.bookmark();
  if(result==='invalid')base.notice('布局未通过复验，已保留上次进度');
  else if(result==='session')base.notice('进度已存，可在本标签页继续');
  else if(result==='blind')base.notice('已存到当前页面，刷新后不保留');
  display();
 }
 $('bookmark').onclick=remember;
 function spot(id,v=.5,u=0){
  const b=session.committed.find(a=>a.id===id);
  if(!b)return null;
  const q=bookBox(b),z=(v-.5)*b.depth,x=u*q.u;
  return stage.xy(q.x+q.c*x+q.s*z,b.y+b.h/2-4,q.z+q.c*z-q.s*x);
 }
 const cue=$('seamCue');
 function caption(){
  const e=session.hand?.view.effect;
  cue.hidden=e?.kind!=='carry'||e?.zone!=='shelf'||!e?.target;
  if(cue.hidden)return;
  const r=$('canvas').getBoundingClientRect();
  const {top}=bookBox({...e.target,x:e.x,z:e.z,angle:e.angle});
  const [sx,sy]=stage.xy(e.x,e.y-e.target.h/2,top);
  cue.textContent=e.valid?(e.flat?'平放':e.raised?.length?'扶开插入':'插入'):e.pending?'往里推':'换个空位';
  cue.dataset.state=e.valid?'ok':e.pending?'wait':'bad';
  cue.style.left=Math.max(62,Math.min(r.width-62,sx-r.left))+'px';
  cue.style.top=Math.max(91,Math.min(r.height-80,sy-r.top-7))+'px';
 }
 return {...base,bookmarks:true,
  api:{...base.api,spot},
  read:()=>({...base.read(),draft:session.draft,grip:session.hand?.engine.grip?.()}),
  effects(view){
   const t=(performance.now()-at)/620;
   const pulse=t>0&&t<1&&!ctx.reduced()?Math.sin(Math.PI*t):0;
   return {...base.effects(view),neat,pulse,cheer:cheer?pulse:0};
  },
  suggest(goal){const issue=goal.issues?.[0];if(issue)base.notice(issue.reason)},
  display(mode){
   base.display(mode);feedback();
   if(mode==='watch'||mode==='home')$('toast').hidden=true;
   $('finished').hidden=mode!=='home'||!session.draft||!session.saved;
   $('bookmark').hidden=!['edit','review'].includes(mode)||!!session.hand||base.busy()||!!base.read().selected;
   $('bookmark').setAttribute('aria-pressed',session.draft===session.committed);
   if(!session.hand)cue.hidden=true;
  },
  update:caption
 };
}
