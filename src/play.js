import {PlaySession} from './session.js';
import {createProgress} from './progress.js';
import {Study} from './study.js';
import {bindPush} from './gestures.js';
import {makeAudio} from './audio.js';
import {icon} from './icons.js';

/** Shared single-scene player. Rendering, gestures and scene text are injected by the entry point. */
export function mountPlay({scene,createStage,bindInput=bindPush,storageKey,build,labels,buttons,
  material,surface,watchMs=3400,reducedMs=1450,bindControls,feedback,holdMs}){

const $=id=>document.getElementById(id),canvas=$('canvas');
const blind=new URLSearchParams(location.search).get('blind')==='1';
const session=new PlaySession(scene),study=new Study(),audio=makeAudio();
const mark=(evt,data)=>study.mark(evt,data);
buttons();
let stage;
try{stage=createStage(canvas)}catch(error){$('error').hidden=false;throw error}
let home=false,muted=blind,delay=0,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame=0,lastRender=-Infinity,lastActive=performance.now(),wake=lastActive+900;
let hintUntil=0,entryAt=lastActive,drop=null,previousGoal=false;
let show=null,wasReview=false,heldHint=null;
let freezeAt=null;
const paused=new Set();
let controls=null;
let progressStore=null;
const busy=()=>!!controls?.busy?.();
const phase=()=>home?'home':session.phase;
const view=()=>home?(session.draft??session.saved??initial):(controls?.poses?.()??session.items);
const initial=scene.make();
const options=()=>({scene:scene.id,build,muted,hint:delay});
const sys=()=>performance.now();
const progress=()=>show?Math.min(1,Math.max(0,((freezeAt??sys())-show.at)/show.duration)):null;
const active=()=>!home&&session.phase==='edit'&&!paused.size&&!busy();
const frameId=()=>frame+1;
function interruptHint(){
 hintUntil=0;heldHint=null;lastActive=sys();wake=sys()+600;
}
function beginRound(again=false){
 mark('ready',{...options(),again,reviewed:wasReview});
 wasReview=false;previousGoal=false;goalChange()
}
function goalChange(recheck=false){
 if(session.hand||home||busy()||!(session.phase==='edit'||(recheck&&session.phase==='review')))return;
 const {ready}=session.goal;
 if(ready!==previousGoal){
  mark(ready?'goal':'ungoal');
  if(ready&&drop&&!recheck)audio.trigger({event:'snap',type:material,other:surface,force:.55,frame:frameId()});
  previousGoal=ready
 }
}
function display(){
 const mode=phase(),editing=mode==='edit',saved=mode==='saved',review=mode==='review',watch=mode==='watch';
 const available=!session.hand&&!busy(),goal=session.goal;
 const ready=editing&&available&&goal.ready;
 document.body.dataset.phase=mode;
 document.body.classList.toggle('calm',reduced);
 const visible={home:!home&&!watch,hint:editing&&!ready,edits:editing,
  watch:editing&&available&&(goal.viewable??goal.ready),save:ready||(review&&goal.ready),
  again:review||saved,replay:review||saved,skip:watch,progress:watch,open:home,caption:home||saved};
 for(const [k,v] of Object.entries(visible))$(k).hidden=!v;
 controls?.display?.(mode,goal);
 $('undo').disabled=!!session.hand||!session.steps;
 $('reset').disabled=!session.canReset;
 if(progressStore&&$('saveWarning'))$('saveWarning').hidden=watch||progressStore.status()!=='memory';
 $('mute').innerHTML=icon(muted?'mute':'volume');
 $('mute').title=muted?'打开声音':'静音';$('mute').setAttribute('aria-label',$('mute').title);
 $('mute').setAttribute('aria-pressed',muted);
 $('hint').disabled=!!session.hand||busy();
 $('open').querySelector('span').textContent=session.draft?'继续上次进度':session.saved?labels.continue:labels.open;
 $('title').textContent=saved?labels.done:labels.title;
 $('overline').textContent=saved?labels.room:home&&labels.home?labels.home(session):labels.section;
 canvas.style.cursor=session.hand?'grabbing':'default';
 wake=sys()+800
}
function action(){
 lastActive=sys();
 if(!session.hand)goalChange();
 display()
}
function settingsChanged(){
 interruptHint();
 goalChange(true);
 display();
}
function settle(id,effect){
 drop={id,at:sys(),effect};
 if(controls?.land?.(id,effect))return;
 audio.trigger({event:'drop',type:session.committed.find(a=>a.id===id)?.type??material,other:surface,id,force:.23,frame:frameId()});
}
controls=bindControls?.({stage,blind,session,active,action,display,mark,audio,frameId,settle,interruptHint,phase,storageKey,
 modal,requestSave,canRecover:()=>!!progressStore?.canRecover(),recover:()=>enter(false,true),
 settingsChanged,bookmark:()=>progressStore.record(false),
 reduced:()=>reduced,layout:()=>{
 gestures.cancel();stage.layout();interruptHint();
}});
if(controls?.bookmarks){
 progressStore=createProgress({scene,session,key:storageKey,blind});
 if($('retrySave'))$('retrySave').onclick=()=>{
  progressStore.retry();
  if(progressStore.status()==='session')controls.notice?.('已保存，可在本标签页继续');
  display();
 };
}
const gestures=bindInput(canvas,{stage,session,surface,enabled:active,action,mark,audio,frame:frameId,drop:settle,interruptHint,feedback,holdMs,interaction:controls});
function pause(reason,on){
 if(on===paused.has(reason))return;
 if(on){
  gestures.cancel();audio.rest();interruptHint();
  if(!paused.size)freezeAt=sys();
  paused.add(reason);mark('pause',{reason});
 }else{
  paused.delete(reason);mark('resume',{reason});
  if(!paused.size){
   if(show)show.at+=sys()-freezeAt;
   controls?.resume?.(sys()-freezeAt);
   freezeAt=null;interruptHint();
  }
 }
}
function beginWatch(evt){
 if(session.hand||home||show||busy())return;
 const fromSaved=session.phase==='saved';
 if(!session.watch())return;
 interruptHint();drop=null;mark(evt);wasReview=true;
 show={at:sys(),duration:reduced?reducedMs:watchMs,fromSaved,sounded:false};
 display()
}
function finishWatch(skip=false){
 if(!show)return;
 const {fromSaved}=show;show=null;
 if(skip)mark('skip');
 session.review();if(fromSaved)session.restoreSaved();else goalChange(true);
 display()
}
function requestSave(completed,write){
 if(progressStore?.editingCopy()&&session.draft&&controls?.replace)controls.replace(completed,write);
 else write();
}
function confirm(){
 if(busy())return;
 if(progressStore){
  if(progressStore.record(true)==='invalid'){
   controls.notice?.('布局未通过复验，已保留上次进度');
   return;
  }
 }else if(!session.save())return;
 mark('confirm');
 if(!blind&&!progressStore)try{
  sessionStorage.setItem(storageKey,JSON.stringify(scene.archive?.(session.saved)??session.saved));
 }catch{/* the per-page snapshot remains available */}
 interruptHint();drop=null;
 audio.trigger({event:'snap',type:material,other:surface,force:.6,frame:frameId()});
 display()
}
function resumeEditing(){
 const saved=session.phase==='saved';
 if(!session.edit())return;
 if(saved)beginRound(true);else mark('again');
 interruptHint();display()
}
function toHome(discard=false){
 if(home)return;
 progressStore?.leaveCopy();
 mark('exit',{reason:discard?'discard':'leave'});
 if(!session.restoreDraft()&&!session.restoreSaved()){
  if(session.phase==='review')session.edit();
  session.reset()
 }
 home=true;show=null;drop=null;interruptHint();display()
}
function enter(finished=false,recover=false){
 if(!home)return;
 if(recover&&!progressStore?.recover())return;
 home=false;
 if(!recover){
  if(!finished&&session.draft)session.restoreDraft();
  else if(session.saved){session.restoreSaved();if(!finished)session.edit()}
 }
 entryAt=sys();interruptHint();if(!finished)beginRound();display()
}
function modal(name){
 pause('menu',true);
 $(name).addEventListener('close',()=>pause('menu',false),{once:true});
 $(name).showModal()
}
$('home').onclick=()=>{
 gestures.cancel();
 controls?.clear?.();
 if(!session.dirty){toHome();return}
 $('exitText').textContent=session.draft?'现在离开会恢复上次保存的进度。':session.saved?'现在离开会放弃这次调整，上次收好的摆法会保留。':(labels.discard??'现在离开会放弃这次调整，回到最初的书架。');
 modal('exit')
};
$('stay').onclick=()=>$('exit').close();
$('discard').onclick=()=>{$('exit').close();toHome(true)};
$('open').onclick=()=>enter();
if($('finished'))$('finished').onclick=()=>enter(true);
$('save').onclick=()=>requestSave(true,confirm);
$('watch').onclick=()=>beginWatch('admire');
$('replay').onclick=()=>beginWatch('replay');
$('again').onclick=resumeEditing;
$('skip').onclick=()=>finishWatch(true);
$('undo').onclick=()=>{
 controls?.clear?.();
 if(!active()||!session.undo())return;
 mark('undo');drop=null;interruptHint();action();
 audio.trigger({event:'undo',type:material,other:surface,force:.27,frame:frameId()})
};
$('reset').onclick=()=>{
 controls?.clear?.();
 if(!active()||!session.reset())return;
 mark('reset',options());previousGoal=false;drop=null;entryAt=sys();
 interruptHint();action()
};
function suggest(manual=false){
 if(!active()||session.hand)return;
 const goal=session.goal;
 if(goal.ready)return;
 heldHint=goal.focus;hintUntil=sys()+1400;lastActive=sys();
 if(manual){mark('hint');controls?.suggest?.(goal)}
 wake=hintUntil+100
}
$('hint').onclick=()=>suggest(true);
$('mute').onclick=()=>{muted=!muted;audio.mute(muted);if(!muted)audio.unlock();display()};
$('level').oninput=e=>{
 audio.volume(+e.target.value/100);
 if(+e.target.value>0&&muted){muted=false;audio.mute(false)}
 display()
};
$('level').onchange=()=>audio.trigger({type:material,other:surface,event:'drop',force:.47,frame:frameId()});
$('delay').onchange=e=>{delay=Number(e.target.value);lastActive=sys()};
$('reduce').onchange=e=>{reduced=e.target.checked;display()};
$('reduce').checked=reduced;
$('settings').onclick=()=>modal('options');
$('close').onclick=$('resume').onclick=()=>$('options').close();
$('csv').onclick=()=>{
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff',study.csv()],{type:'text/csv;charset=utf-8'}));
 a.download=labels.title+'-试玩记录-'+Date.now()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'){if(session.hand)gestures.cancel();else if(show)finishWatch(true);else if(!controls?.escape?.())modal('options')}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('undo').click()}
});
window.addEventListener('resize',()=>{gestures.cancel();stage.layout();wake=sys()+450});
window.addEventListener('blur',()=>pause('blur',true));
window.addEventListener('focus',()=>pause('blur',false));
document.addEventListener('visibilitychange',()=>pause('hidden',document.hidden));
window.addEventListener('pagehide',()=>{gestures.cancel();mark('exit',{reason:'pagehide'})});
window.addEventListener('pageshow',e=>{if(e.persisted&&session.phase==='edit'&&!home)beginRound()});
document.addEventListener('pointerdown',()=>audio.unlock(),true);
function tick(t){

 if(t>=hintUntil)heldHint=null;
 if(delay&&t-lastActive>=delay*1000&&!heldHint&&active()&&!session.hand&&!previousGoal)suggest();
 if(show&&!paused.size){
  const a=progress();
  $('progress').firstChild.style.transform='scaleX('+a+')';
  if(!show.sounded&&a>=.4){show.sounded=true;audio.trigger({event:'drop',type:material,other:surface,force:.54,frame:frameId()})}
  if(a>=1)finishWatch()
 }
 if(!paused.size)controls?.tick?.(t);
 if(!paused.size&&(session.hand||show||busy()||heldHint||stage.animating?.()||t<wake||t-lastRender>(reduced?700:68))){
  const mode=phase(),items=view(),goal=session.goal;
  stage.render(t,items,{held:session.hand?.id??null,gesture:session.hand?.view.effect,hint:heldHint,progress:progress(),drop,
    ...controls?.effects?.(items),goal:items===session.items?goal:null,
    saved:mode==='saved'||mode==='review'||(home&&!session.draft&&!!session.saved),
    ready:home?!!session.saved&&!session.draft:goal.ready,entry:session.hand?1:Math.min(1,(t-entryAt)/560),reduced});
  controls?.update?.(items);
  frame++;lastRender=t
 }
 requestAnimationFrame(tick)
}
if(progressStore)home=progressStore.load();
else if(!blind)try{
 const saved=sessionStorage.getItem(storageKey);
 if(saved&&session.loadSaved(JSON.parse(saved)))home=true;
}catch{/* unavailable storage must not block play */}
audio.volume(.55);audio.mute(muted);
entryAt=sys();display();tick(sys());
if(!home)beginRound();
return {xy:stage.xy,...controls?.api,read:()=>structuredClone({build,phase:phase(),items:view(),committed:session.committed,
 persistence:progressStore?.status(),
 ...controls?.read?.(),
 ready:!busy()&&!session.hand&&session.goal.ready,goal:session.goal,steps:session.steps,held:session.hand?.id??null,
 gesture:session.hand?.view.effect??null,saved:session.saved,dirty:session.dirty,hint:heldHint,delay,muted,progress:progress(),frame,
 reduced,paused:paused.size>0,study:study.read()})};
}
