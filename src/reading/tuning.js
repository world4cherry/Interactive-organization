import {defaults} from './rules.js';
const $=id=>document.getElementById(id);
const key='tidy.reading.physics.13';
const ranges=Object.keys(defaults).filter(k=>typeof defaults[k]==='number');
const flags=Object.keys(defaults).filter(k=>typeof defaults[k]==='boolean');
export function readSettings(){
 const p={...defaults};
 if(new URLSearchParams(location.search).get('blind')==='1')return p;
 try{
  const last=JSON.parse(sessionStorage.getItem(key));
  for(const k of ranges)if(Number.isFinite(last?.[k])){
   $(k).value=last[k];p[k]=+$(k).value;
  }
  for(const k of flags)if(typeof last?.[k]==='boolean')p[k]=last[k];
 }catch{}
 return p;
}
export function bindTuning(p,ctx,trial){
 function sync(save=true){
  for(const k of ranges){
   $(k).value=p[k];
   document.querySelector('output[for="'+k+'"]').textContent=p[k].toFixed(['gravity','damping'].includes(k)?1:2)+(k==='gravity'?' m/s²':'');
  }
  for(const k of flags)$(k).checked=p[k];
  $('disturbance').disabled=!p.leanEnabled||!p.allowFall;
  $('power').disabled=$('chain').disabled=!p.allowFall;
  $('leanSummary').textContent='重力 '+p.gravity.toFixed(1)+' · 阻尼 '+p.damping.toFixed(1);
  if(save&&!ctx.blind)try{sessionStorage.setItem(key,JSON.stringify(p))}catch{}
  ctx.display();
 }
 function panel(open){
  $('leanPanel').hidden=!open;
  document.body.classList.toggle('tuning',open);
  ctx.layout();ctx.display();
 }
 $('leanOpen').onclick=()=>{$('options').close();panel(true)};
 $('leanClose').onclick=$('leanDone').onclick=()=>panel(false);
 $('leanReset').onclick=()=>{Object.assign(p,defaults);sync()};
 $('tryTip').onclick=trial;
 for(const k of ranges)$(k).oninput=()=>{p[k]=+$(k).value;sync()};
 for(const k of flags)$(k).onchange=()=>{p[k]=$(k).checked;sync()};
 sync(false);
 return panel;
}
