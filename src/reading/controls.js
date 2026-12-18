import {bindTuning} from './tuning.js';
import {resolve} from './rules.js';
import {rack,flat,upright,replace,stand,restFlat} from './handling.js';
import {canLift} from './surfaces.js';

const $=id=>document.getElementById(id);
export function bindReading(ctx,settings,tools={}){
 const {session,stage,mark,active,action,settle,interruptHint,display,audio,frameId}=ctx;
 let selected=null,wide=false,lastPhysics=null,flight=null,timer;
 const lookup=id=>session.committed.find(b=>b.id===id);
 const current=()=>lookup(selected);
 function notice(message){
  clearTimeout(timer);$('toast').textContent=message;$('toast').hidden=!message;
  timer=setTimeout(()=>$('toast').hidden=true,1750);
 }
 function select(id){
  selected=id;
  $('toast').hidden=true;
  display();
 }
 function commit(offer,id,drive){
  const before=session.committed;
  const result=resolve(before,offer,id,settings,drive);
  if(!result.valid){notice(result.reason??'这里放不稳');return false}
  const f=result.flight;
  const moved=session.apply(result.items);
  if(!moved&&result.items.some((b,i)=>['x','y','angle','z'].some(k=>Math.abs(b[k]-before[i][k])>.001))){
   notice('这里放不稳，已恢复上一步');return false;
  }
  if(f?.duration){
   const tilt=Math.max(...f.frames.flatMap(v=>v.items.map(b=>Math.abs(b.angle))));
   lastPhysics={drive:f.drive,duration:f.duration,contacts:f.contacts.length,settled:f.settled,tilt};
   $('leanStatus').textContent=tilt.toFixed(1)+'° · '+(f.duration/1000).toFixed(2)+' 秒';
   if(!ctx.reduced()){
    const transfer=lookup(id).zone!==before.find(b=>b.id===id).zone;
    flight={...f,at:performance.now(),delay:transfer?145:0,index:0,contact:0,sound:-100,paused:false,pose:f.base};
   }
  }
  return moved;
 }
 function finish(hand){
  const offer=hand.engine.release(hand.view);
  session.cancel();
  return commit(offer,hand.id,offer.drive);
 }
 function command(id,kind,side){
  if(!active()||session.hand||!id)return;
  const b=lookup(id),items=session.committed;
  interruptHint();selected=null;
  mark('start',b);
  const tip=kind==='tip';
  const offer=tip?{valid:true,items}:kind==='up'?stand(items,id,tools.insert):restFlat(items,id,kind);
  const changed=commit(offer,id,tip?{type:'tip',id,side,power:settings.power}:null);
  if(changed){mark('change',lookup(id));settle(id)}
  if(!offer.valid)mark('blocked',b);
  // A tight group can leave no room to rotate in place. Still let the
  // player move the trapped book out without first dismantling the row.
  if(!changed&&!tip&&settings.assist!==false)selected=id;
  mark('end',{changed});action();
 }
 function tap(id){
  const b=lookup(id);
  if(!canLift(session.committed,id)){notice('推底层可挪动整摞，拿书请从上面开始');return}
  if(!upright(b)&&!flat(b))command(id,'up');
  else if(settings.assist!==false)select(id);
  else tools.tap?.(b,notice);
 }
 function tick(t){
  const f=flight;
  if(!f)return;
  if(!f.paused){mark('pause',{reason:'transition'});f.paused=true}
  const dt=t-f.at-f.delay;
  while(f.index+1<f.frames.length&&f.frames[f.index+1].t<=dt)f.index++;
  f.pose=replace(f.base,f.frames[f.index].items);
  while(f.contact<f.contacts.length&&f.contacts[f.contact].t<=dt){
   const c=f.contacts[f.contact++];
   if(c.t-f.sound<110||c.t<45)continue;
   f.sound=c.t;
   audio.trigger({event:'hit',id:c.a,type:'book',other:lookup(c.a)&&lookup(c.b)?'book':'wood',force:.27,frame:frameId()});
  }
  if(dt>=f.duration){clearFlight();action()}
 }
 function clearFlight(){
  if(flight?.paused)mark('resume',{reason:'transition'});
  flight=null;
 }
 function trial(){
  const b=current()??rack(session.committed).filter(upright).sort((a,b)=>a.x-b.x)[0];
  if(!b||b.zone!=='shelf'||!upright(b))return notice('先选一本架上的直立书');
  command(b.id,'tip',b.x>450?-1:1);
 }
 const panel=(tools.tuning??bindTuning)(settings,ctx,trial);
 $('wide').onclick=()=>{wide=!wide;display()};
 const up=$('standUp')??$('upright');
 for(const [btn,kind,side] of [['tipL','tip',-1],['tipR','tip',1],[up.id,'up'],['lay','shelf'],['toDesk','desk']])
  $(btn).onclick=()=>command(selected,kind,side);
 $('cancelPick').onclick=()=>select(null);
 return {tap,finish,select,tick,notice,
  clear(){selected=null;clearFlight();$('toast').hidden=true;display()},
  busy:()=>!!flight,poses:()=>flight?.pose,resume:ms=>{if(flight)flight.at+=ms},
  effects:()=>({physics:!!flight&&flight.index>0,selected,wide:wide||undefined}),
  read:()=>({settings,selected,lastPhysics,camera:stage.getCamera(),busy:!!flight}),
  api:{center:stage.center},
  escape(){if(selected)select(null);else if(!$('leanPanel').hidden)panel(false);else return false;return true},
  display(mode){
   if(settings.assist===false)selected=null;
   const edit=mode==='edit',b=current();
   $('wide').hidden=!edit;
   $('wide').setAttribute('aria-pressed',wide);
   $('wide').title=wide?'恢复自动取景':'保持全景';
   $('wide').setAttribute('aria-label',$('wide').title);
   $('tryTip').disabled=!edit||!!flight||!settings.allowFall||!!session.hand;
   $('hint').hidden=!edit||!!b||!!flight||session.goal.ready;
   $('picker').hidden=!edit||!b||!!flight||!!session.hand;
   if(!b)return;
   up.hidden=!flat(b);
   up.textContent=b.zone==='desk'?'立回架上':'扶正';
   $('lay').hidden=b.zone==='shelf'&&flat(b);
   $('toDesk').hidden=b.zone==='desk';
   $('tipL').hidden=$('tipR').hidden=!upright(b)||!settings.allowFall;
  }
 };
}
