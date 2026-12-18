import {PlaySession} from '../session.js';
import {createProgress} from '../progress.js';
import {bindButtonTap} from '../buttonTap.js';
import {createScene} from './scene.js';
import {ORIGINAL,parseLevel} from './levels.js';
import {PARK,TRACK,NAMES} from './spec.js';
import {makeStage} from './stage.js';
import {bindToys} from './interaction.js';
import {makeMusic} from './music.js';

const $=id=>document.getElementById(id);
const tau=2*Math.PI;
const clamp=t=>Math.min(1,Math.max(0,t));
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
async function start(){
 const canvas=$('game'),sound=makeMusic();
 const embedded=JSON.parse($('snow-level').textContent);
 const level=embedded?parseLevel(embedded.level):ORIGINAL;
 const preview=embedded?.preview===true&&window.parent!==window;
 document.title=level.title+' · 冬日音乐盒';
 document.querySelector('h1').textContent=level.title;
 if(preview)$('storage-tip').textContent='试玩结束后会回到工坊里的初始布局。';
 const kinds=new Map(level.items.map(p=>[p.id,p.kind]));
 const [stage,scene]=await Promise.all([makeStage(canvas,{theme:level.theme}),createScene(level)]);
 const session=new PlaySession(scene);
 const progress=createProgress({session,scene,blind:preview,
   key:'tidy.snow.musicbox.1'+(scene.id==='snow'?'':'.'+scene.id)});
 progress.load();
 let selected=null,clearTimer,warning=0,clock=0,started=0,angle=PARK,lastReady=session.goal.ready;
 let previous=performance.now(),travel=0,fromSaved=false,score=[];
 const isEdit=()=>session.phase==='edit';
 function select(id){selected=id;refresh()}
 function message(text){$('message').textContent=text}
 function hint(text,ms=2100){
   clearTimeout(clearTimer);message(text);
   clearTimer=setTimeout(refresh,ms);
 }
 function refresh(){
   clearTimeout(clearTimer);
   const {phase,hand,goal}=session;
   $('edit').hidden=!isEdit();$('review').hidden=!['saved','review'].includes(phase);$('watch').hidden=phase!=='watch';
   $('save').hidden=phase==='saved';$('undo').disabled=!session.steps||!!hand;$('reset').disabled=!session.canReset;
   $('depart').classList.toggle('go',goal.ready&&!hand);
   $('ccw').disabled=$('cw').disabled=!selected||!!hand;
   $('help').disabled=phase==='watch';
   if(isEdit()&&!hand){
     if(goal.ready&&!lastReady)sound.chord();
     lastReady=goal.ready;
   }
   if(phase==='saved')message(progress.status()==='session'?'小镇已收好 · 留在本标签页':'小镇已收好 · 仅本页有效');
   else if(phase==='watch')message((level.theme==='aurora'?'极光':'雪夜')+'列车 · 环镇一周');
   else if(phase==='review')message('列车到站，喜欢这样的小镇吗？');
   else if(hand){
     const e=hand.view.effect;
     message(e.dropBlocked?'这里放不下':e.blocked?'碰到边了，换个方向试试':
       e.kind==='carry'?'已拿起 · 松手放下':NAMES[kinds.get(hand.id)]+(e.kind==='turn'?' · 转动':' · 按住片刻可拿起'));
   }else if(goal.ready)message('铁轨畅通，出发吧！');
   else $('message').innerHTML='挪开铁轨上的 <em>'+goal.blocked.length+'</em> 件摆件';
 }
 function undo(){
   if(session.undo()){selected=null;sound.effect('undo');refresh()}
 }
 function depart(){
   if(session.hand||!['edit','review','saved'].includes(session.phase))return;
   if(!session.goal.ready){
     warning=clock+2.4;
     const names=session.goal.blocked.map(p=>NAMES[kinds.get(p.id)]);
     hint('先挪开'+names.slice(0,3).join('、')+(names.length>3?'等 '+names.length+' 件摆件':''),2400);
     sound.note(62,.07,.4);return;
   }
   fromSaved=session.phase==='saved';
   if(!session.watch())return;
   // The toys are music-box pins. Their bearings, not the original array
   // order, determine when their individual voices and sparks are played.
   score=session.items.map(p=>({id:p.id,at:((PARK-Math.atan2(p.y,p.x)+tau)%tau)/tau}))
     .sort((a,b)=>a.at-b.at);
   selected=null;started=clock;angle=PARK;travel=0;sound.note(86,.11,.6);refresh();
 }
 function arrive(){
   if(!session.review())return;
   if(preview)window.parent.postMessage({type:'snow:arrived',steps:session.steps},'*');
   if(fromSaved)session.restoreSaved();
   travel=0;angle=PARK;sound.chord();refresh();
 }
 const input=bindToys({canvas,session,scene,stage,select,selection:()=>selected,refresh,sound,hint,depart,undo});
 bindButtonTap();
 document.addEventListener('pointerdown',sound.unlock,{capture:true});
 document.addEventListener('keydown',sound.unlock,{capture:true});
 $('depart').onclick=depart;$('skip').onclick=arrive;
 $('again').onclick=()=>{session.edit();refresh()};
 $('replay').onclick=depart;
 $('save').onclick=()=>{
    const status=progress.record(true);refresh();
    if(status==='invalid')hint('未能收好，请再试一次');else sound.chord();
 };
 $('undo').onclick=undo;
 $('reset').onclick=()=>{input.cancel();session.reset();select(null);sound.effect('undo')};
 $('ccw').onclick=()=>input.rotate(-15);$('cw').onclick=()=>input.rotate(15);
 $('help').onclick=()=>{input.cancel();$('guide').showModal()};
 $('close').onclick=()=>$('guide').close();
 $('view').onclick=()=>{input.cancel();const top=stage.changeView()>55;
   $('view').setAttribute('aria-pressed',String(top));
   $('view').title=top?'回到斜视':'切换俯视';
 };
 $('sound').onclick=()=>{
   sound.mute(!sound.muted);$('sound').setAttribute('aria-pressed',String(!sound.muted));
   $('sound').querySelector('use').setAttribute('href',sound.muted?'#i-mute':'#i-sound');
   if(!sound.muted)sound.note(79,.09,.58);
 };
 window.addEventListener('resize',()=>{input.cancel();stage.resize()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)input.cancel();previous=performance.now()});
 function tick(now){
   const dt=document.hidden||$('guide').open?0:Math.min(.18,(now-previous)/1000);
   previous=now;clock+=dt;
   let speed=0;
   if(session.phase==='watch'){
    const u=clamp((clock-started-.25)/(reduce.matches?11:9.3));
    // Smooth start and arrival. A gentle slowdown follows the actual station.
    const station=session.items.find(p=>kinds.get(p.id)==='station');
    const base=u-Math.sin(tau*u)*.58/tau;
    travel=base;
    if(station){
     const offset=PARK-Math.atan2(station.y,station.x);
     travel+=.12*(Math.sin(offset-tau*base)-Math.sin(offset))/tau;
    }
    const next=PARK-tau*travel;
    speed=dt>0?(angle-next)*TRACK/dt:0;angle=next;
    sound.beat(travel);
    while(score.length&&score[0].at<=travel){
     const {id}=score.shift();sound.voice(kinds.get(id));stage.ring(id,clock);
    }
    if(u>=1){arrive();speed=0}
   }
   stage.render({time:clock,dt,selected,items:session.items,hand:session.hand,
    hint:clock<warning,blocked:session.goal.blocked,reduce:reduce.matches,running:session.phase==='watch',angle,speed,travel});
   requestAnimationFrame(tick);
 }
 window.snow=Object.freeze({xy:stage.xy,read:()=>({
    phase:session.phase,steps:session.steps,selected,ready:session.goal.ready,angle,
    items:session.items.map(p=>({...p})),blocked:session.goal.blocked.map(p=>p.id),
    held:session.hand?.id??null,kind:session.hand?.view.effect.kind??null
 })});
 refresh();tick(performance.now());$('load').hidden=true;$('controls').hidden=false;
}
start().catch(error=>{
 console.error(error);
 $('load').querySelector('span').textContent='未能启动音乐盒。请使用支持 WebGL 2 的浏览器。';
});
