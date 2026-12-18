import {PlaySession} from '../session.js';
import {bindPush} from '../gestures.js';
import {makeAudio} from '../audio.js';
import {defaults} from './settings.js';
import {drawingScene,layoutFor} from './scene.js';
import {makeStage} from './stage.js';
import {panel} from './panel.js';
import {trace} from './overlay.js';
import {sets,lookup} from './examples.js';
import {readout} from './readout.js';
import {runTrial} from './trial.js';
import {retrieve} from './surface.js';

const $=id=>document.getElementById(id);
function run(){
 const params={...defaults},state={elevation:69,debug:false,muted:false};
 const canvas=$('desk'),audio=makeAudio(),stage=makeStage(canvas,layoutFor(defaults),params);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let session,gesture,tools,example,group,selected,layout,timer,landing,joyAt=-2000;
 let dirty=true,scheduled=false,last=-1000,frame=0;
 let stopTrial=null,previousImpact=null;
 const events=[];
 const fx=()=>session.hand?.view.effect;
 const pose=()=>session.items.find(q=>q.id===(session.hand?.id??selected))??session.items[0];
 const mark=(event,data={})=>{
  if(event==='start'){selected=data.id;previousImpact=null}
  events.push({event,at:Math.round(performance.now()),...data});
  if(events.length>100)events.shift();
 };
 function notice(text){
  clearTimeout(timer);$('toast').textContent=text;$('toast').hidden=!text;
  if(text)timer=setTimeout(()=>$('toast').hidden=true,1950);
 }
 function tick(now){
  scheduled=false;
  if(document.hidden)return;
  const weight=landing&&!reduced.matches?1-(now-landing.at)/190:0;
  const drop=weight>0?{id:landing.id,height:landing.z*weight*(2-weight),weight,bounce:1.8*Math.sin(weight*Math.PI*2)*weight}:null;
  if(!drop)landing=null;
  const joy=Math.max(0,1-(now-joyAt)/950);
  if(dirty||drop||stage.falling()||now-last>(joy?40:160)){
   const f=fx();
   const shown=f?.parked&&f.kind==='carry'?
    session.items.map(q=>q.id===f.id?{...q,parked:false}:q):session.items;
   stage.render(now,shown,layout,f,joy,reduced.matches,drop);
   if(dirty)draw();
   dirty=false;last=now;frame++;
  }
  if(!reduced.matches||landing)queue();
 }
 function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(tick)}}
 function update(){dirty=true;queue()}
 function draw(){
  const v=session.goal,f=fx();
  readout(session.items,pose(),v,f);
  $('undo').disabled=!!session.hand||!session.steps;
  $('reset').disabled=!!session.hand;
  const impact=f?.impact??previousImpact;
  if(group==='impact'){
   const d=impact?.total??0;
   $('probe').disabled=!!session.hand;
   $('result').value=!params.passive?'原版推移':impact?
    (Math.abs(d)<.05?'未发生偏转':(d>0?'顺时针 ':'逆时针 ')+Math.abs(d).toFixed(1)+'°'):'向下推红笔';
  }
  trace($('traces'),stage,session.items,layout,params,v,f,state.debug,
    (group==='impact'||state.debug)&&params.passive?impact:null);
 }
 function end(hand){
  const before=session.goal,offer=hand.engine.release(hand.view);
  session.cancel();
  if(!offer.valid){notice(offer.reason?offer.reason+'，已回到原位':'放不下，已回到原位');return false}
  const prior=session.goal;
  const changed=session.apply(offer.items);
  previousImpact=changed?hand.view.effect?.impact??null:null;
  if(changed&&before.ready&&!prior.ready){joyAt=performance.now();audio.trigger({event:'snap',id:hand.id,type:'pencil',other:'wood',force:.34,frame})}
  return changed;
 }
 function feedback({before,view,id,dx,dy,dt}){
  update();
  if(view.effect.kind==='carry')return true;
  if(view.effect.parked){audio.rest();return true}
  const f=view.effect,prior=before.effect;
  const force=Math.min(1,.28+Math.hypot(dx,dy)/dt*.48);
  const first=(f.hits??f.peers)?.find(peer=>!prior?.peers?.includes(peer));
  if(first)audio.trigger({event:'hit',id,type:'pencil',other:'pencil',otherId:first,force,frame});
  if(f.blocked&&!prior?.blocked&&['wall','block'].includes(f.obstacle)){
   audio.trigger({event:'hit',id,type:'pencil',other:f.obstacle==='wall'?'wood':'case',force,frame});
  }else if(!f.blocked){
   audio.motion({before:before.items,after:view.items,contacts:[],id,dx,dy,dt,support:'wood',frame});
  }
  return true;
 }
 function cancel(){
  if(stopTrial){stopTrial();stopTrial=null;audio.rest();update()}
  gesture?.cancel();
 }
 function choose(key){
  cancel();stage.stopFalls();landing=null;joyAt=-2000;previousImpact=null;
  session=new PlaySession(drawingScene(params,key));example=key;
  selected=session.items[0].id;
  const preset=lookup(key);
  if(group!==preset.group){
   group=preset.group;
   $('bench').hidden=group!=='impact';
   const nav=$('examples'),label=document.createElement('span');
   label.textContent='快速试摆';nav.replaceChildren(label);
   for(const [k,item] of Object.entries(sets[group])){
    const el=document.createElement('button');el.textContent=item.label;
    el.dataset.case=k;el.onclick=()=>{choose(k);tools.show(item.tab);notice(item.note)};
    nav.appendChild(el);
   }
   for(const b of document.querySelectorAll('[data-set]'))b.setAttribute('aria-pressed',b.dataset.set===group);
  }
  document.querySelectorAll('[data-case]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.case===key));
  mark('reset',{example});update();
 }
 // Delegate to the current session without re-registering DOM listeners.
 choose('rightEnd');
 const current=new Proxy({}, {get(_,k){const v=session[k];return typeof v==='function'?v.bind(session):v}});
 gesture=bindPush(canvas,{stage,session:current,surface:'wood',enabled:()=>!$('guide').open&&!stopTrial,
   holdMs:()=>params.hold,audio,frame:()=>frame,mark,feedback,
   action:update,interruptHint:()=>{notice('');landing=null;audio.unlock()},
   interaction:{finish:end},drop(id,effect){
    landing={id,at:performance.now(),z:effect?.z??0};
    if(effect?.kind==='carry'&&!effect.parked)audio.trigger({id,type:'pencil',other:'wood',event:'drop',frame,force:.46});
   }});
 function resize(){cancel();stage.resize(state.elevation);update()}
 tools=panel(params,state,()=>{
  layout=layoutFor(params);audio.volume(params.volume);audio.mute(state.muted);resize();
 },notice);
 tools.show(lookup(example).tab);
 $('probe').onclick=()=>{
  if(session.hand||group!=='impact')return;
  choose(example);notice('');audio.unlock();mark('trial',{example});
  stopTrial=runTrial(session,{reduced:reduced.matches,move:feedback,finish(hand){
   stopTrial=null;audio.rest();
   const changed=end(hand);mark('end',{changed});update();
  }});
 };
 $('guide').addEventListener('beforetoggle',cancel);
 for(const b of document.querySelectorAll('[data-set]'))b.onclick=()=>{
  if(b.dataset.set===group)return;
  const k=b.dataset.set==='impact'?'rightEnd':Object.keys(sets[b.dataset.set])[0];
  choose(k);tools.show(lookup(k).tab);notice('');
 };
 $('returns').onclick=e=>{
  const id=e.target.closest('button')?.dataset.retrieve;
  if(!id||session.hand)return;
  const next=retrieve(session.items,id,layout);
  if(!next||!session.apply(next)){notice('先挪开桌上的笔，留一个空位');return}
  selected=id;previousImpact=null;landing={id,at:performance.now(),z:25};
  mark('retrieve',{id});notice('');update();
 };
 $('undo').onclick=()=>{cancel();if(session.undo()){stage.stopFalls();landing=null;previousImpact=null;joyAt=-2000;notice('');mark('undo');update()}};
 $('reset').onclick=()=>{choose(example);notice('已重摆，保留当前参数')};
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape')cancel();
  if(!$('guide').open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('undo').click()}
 });
 window.addEventListener('blur',cancel);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();else update()});
 new ResizeObserver(resize).observe(canvas);
 window.addEventListener('resize',resize);
 reduced.addEventListener('change',update);
 stage.render(0,session.items,layout,null,0,true,null);draw();
 $('boot').hidden=true;
 window.s2={xy:stage.xy,spot:(u,v,index=0)=>stage.spot(session.items[index],u,v),read:()=>structuredClone({
  build:'M2-S2.1.1',example,group,selected,items:session.items,committed:session.committed,steps:session.steps,
  trial:!!stopTrial,impact:fx()?.impact??previousImpact,
  params,state,layout,goal:session.goal,gesture:fx()??null,events,scale:stage.scale(),frame
 })};
}
try{run()}catch(e){
 $('boot').textContent='无法启动画桌，请使用支持 WebGL 2 的浏览器。';console.error(e);
}
