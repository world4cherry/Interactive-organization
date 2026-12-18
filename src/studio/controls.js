import {retrieve} from '../drawing/surface.js';
import {tune} from './tuning.js';

const $=id=>document.getElementById(id);
export function studioControls(ctx,prefs){
 const {session,stage,mark,action,active}=ctx;
 let timer,until=0,fall=false;
 const busy=()=>!!until;
 function notice(message){
  clearTimeout(timer);$('toast').textContent=message;$('toast').hidden=!message;
  if(message)timer=setTimeout(()=>$('toast').hidden=true,1700);
 }
 function clear(){
  stage.stopFalls();until=0;fall=false;notice('');
 }
 function finish(hand){
  const {items,valid,reason}=hand.engine.release(hand.view);
  const before=session.committed;
  session.cancel();
  if(!valid){notice(reason||'这里放不下，已放回原处');return false}
  const wasCovered=session.goal.covered;
  const changed=session.apply(items);
  fall=changed&&items.some((q,i)=>q.parked&&!before[i].parked);
  if(changed&&!ctx.blind&&wasCovered&&session.goal.order?.reason)
   notice('画纸已腾空，接下来把彩铅摆齐');
  return changed;
 }
 function land(id,effect){
  // Wait for the visual drop before permitting a bookmark or confirmation.
  if(!ctx.reduced()&&(fall||effect?.kind==='carry'||effect?.kind==='retrieve'))
   until=performance.now()+(fall?335:190);
  fall=false;
  return effect?.parked||effect?.kind==='push'||effect?.kind==='turn';
 }
 function tick(now){
  if(until&&now>=until&&!stage.falling()){until=0;action()}
 }
 function replace(completed,write){
  // Opening the previous artwork never changes an existing bookmark.
  // Ask only if saving this independent copy would actually replace one.
  const dialog=$('replace');
  $('replaceText').textContent=completed?
   '收好这份旧作会更新作品并清除当前草稿。旧版原作仍可找回。':
   '这份旧作会替换已有书签。旧版原作仍可找回。';
  $('acceptReplace').textContent=completed?'确认收好':'替换书签';
  dialog.returnValue='';
  ctx.modal('replace');
  dialog.addEventListener('close',()=>{if(dialog.returnValue==='yes')write()},{once:true});
 }
 $('recover').onclick=()=>{
  ctx.recover();notice('已打开旧作副本，摆齐后可以重新收好');
 };
 function bookmark(){
  const result=ctx.bookmark();
  notice(result==='session'?'已夹好书签，可在本标签页继续':
    result==='memory'?'进度暂时只保留在本页':'请先放稳彩铅');
  ctx.display();
 }
 $('bookmark').onclick=()=>{
  if(session.hand||busy()||ctx.blind)return;
  ctx.requestSave(false,bookmark);
 };
 $('returns').onclick=e=>{
  const id=e.target.closest('button')?.dataset.retrieve;
  if(!id||session.hand||!active())return;
  const next=retrieve(session.items,id,stage.desk);
  if(!next){notice('先给彩铅留一个空位');return}
  const p=next.find(q=>q.id===id);
  if(!session.apply(next))return;
  ctx.interruptHint();mark('start',p);mark('change',p);mark('end',{changed:true});
  ctx.settle(id,{kind:'retrieve',z:26});action();
 };
 function display(mode,goal){
  const edit=mode==='edit',home=mode==='home',review=mode==='review';
  $('finished').hidden=!home||!session.saved;
  $('recover').hidden=!home||!ctx.canRecover();
  $('bookmark').hidden=ctx.blind||!(edit||review);
  $('bookmark').disabled=!!session.hand||busy();
  $('bookmark').setAttribute('aria-pressed',session.draft===session.committed);
  $('chapter').hidden=home||mode==='saved'||mode==='watch'||ctx.blind;
  const waiting=goal.parked.length;
  const message=waiting?'还有 '+waiting+' 支彩铅在暂存区':goal.order?.reason;
  $('pending').hidden=!review||!message;
  if(review&&message)$('pending').textContent=message;
  $('caption').classList.toggle('marked',home&&!!session.draft);
  if((!edit&&!review)||session.hand)notice('');
  if(!edit)$('tray').hidden=true;
  $('tray').inert=busy();
 }
 const read=()=>({scale:stage.scale(),elevation:prefs.elevation,params:prefs.p,cinema:stage.cinema(),
   draft:session.draft,busy:busy()});
 tune(prefs,ctx);
 return {bookmarks:true,busy,clear,land,finish,display,tick,notice,read,replace,
  api:{spot:(u,v,i=0)=>stage.spot(session.items[i],u,v)},
  effects:()=>({phase:ctx.phase()}),
  resume:dt=>{if(until)until+=dt},
  suggest(goal){notice(goal.parked.length?'点一下暂存的彩铅，把它拾回来':goal.order?.reason??'这支彩铅还压着画纸')},
 };
}
