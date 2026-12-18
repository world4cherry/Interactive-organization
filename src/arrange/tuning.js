import {defaults} from '../reading/rules.js';
import {gripDefaults} from './grip.js';
import {pivotDefaults} from './pivot.js';
import {orderDefaults} from './order.js';

const $=id=>document.getElementById(id);
const key='tidy.arrange.params.14';
export const presets=Object.freeze({...defaults,...gripDefaults,...pivotDefaults,...orderDefaults,
 hold:180,seamTolerance:30,alignSnap:14,insertTravel:54,turnTravel:116,standSnap:5,
 flickSpeed:1.25,inertia:.82,assist:false});
const panels={
 Grip:['抓取',[
  ['hold','长按拿起',120,400,10,'ms'],['top','书顶起点',.6,.9,.01,'%'],
  ['foot','书脚范围',.1,.35,.01,'%'],['end','横书端头',.1,.35,.01,'%'],
  ['slop','微动过滤',1,8,.5],['ratio','主方向比',1.1,2.2,.1],
  ['seamTolerance','书缝容差',8,48,1],['insertTravel','插入行程',30,86,2]],
  '中部横拖推书，顶部横拖拨书。长按拿起后对准书缝往里送。浅黄色为待推入，红色为受阻。'],
 Turn:['旋转',[
  ['travel','起拨距离',8,38,1],['upTravel','提起距离',10,45,1],
  ['gain','拨动灵敏度',.5,2.5,.05],['standSnap','扶正吸附',0,12,1,'°'],
  ['turnTravel','空中转书',70,200,2],['flickSpeed','快拨速度',.35,3,.05,'格/ms'],
  ['inertia','松手惯性',0,1,.01,'%']],
  '抓斜书上端往回拉，或拖动书脚。平书抓端头向上提。长按书顶后向侧下方划弧，再往架里送，可横放。'],
 Physics:['物理',[
  ['gravity','重力',2,20,.1,'m/s²'],['friction','摩擦系数',.15,1.2,.05],
  ['damping','阻尼',.2,6,.1],['power','试拨力度',.15,1,.01],['disturbance','抽书扰动',0,.45,.01]],
  '拨倒开关控制额外冲量。手动旋转与失去支撑后的重力仍然有效。下次操作生效。'],
 Order:['整齐',[
  ['front','前沿偏差',2,20,1],['upright','直立容差',0,5,.5,'°'],
  ['lean','成组倚靠',6,20,1,'°'],['gap','分组间隙',10,100,1],
  ['stack','书摞偏差',2,30,1],['row','桌面行列',2,30,1],['alignSnap','对齐吸附',0,30,1]],
  '留白和顺序随你。架上共用一条前沿，斜书要有同向支撑，桌上多摞要成行或成列。']
};
const flags=['leanEnabled','chain','allowFall','assist'];
export function readParams(){
 const params={...presets};
 let last={};
 if(new URLSearchParams(location.search).get('blind')!=='1')
  try{last=JSON.parse(sessionStorage.getItem(key))??{}}catch{}
 for(const k of flags)if(typeof last[k]==='boolean')params[k]=last[k];
 for(const [id,[label,rows]] of Object.entries(panels)){
  const btn=document.createElement('button');btn.textContent=label;btn.id='tab'+id;
  $('tabs').append(btn);
  const panel=document.createElement('div');panel.id='rows'+id;
  panel.innerHTML=rows.map(([k,name,l,h,s])=>'<label for="'+k+'"><span>'+name+'</span><input id="'+k+'" type="range" min="'+l+'" max="'+h+'" step="'+s+'"><output for="'+k+'"></output></label>').join('');
  $('knobs').append(panel);
  for(const [k] of rows)if(Number.isFinite(last[k])){$(k).value=last[k];params[k]=+$(k).value}
 }
 return params;
}
export function tuning(p,ctx,trial){
 let tab='Grip';
 function choose(next){
  tab=next;
  for(const id of Object.keys(panels)){
   $('rows'+id).hidden=id!==tab;
   $('tab'+id).setAttribute('aria-pressed',id===tab);
  }
  $('physicsSwitches').hidden=$('meter').hidden=tab!=='Physics';
  $('help').textContent=panels[tab][2];
  $('scroll').scrollTop=0;
 }
 function sync(save=true){
  for(const [,rows] of Object.values(panels))for(const [k,,,,step,unit='格'] of rows){
   $(k).value=p[k];
   $(k).nextElementSibling.textContent=unit==='%'?Math.round(p[k]*100)+'%':
    p[k].toFixed(step===1||step>1?0:step>=.1?1:2)+(['gain','ratio','power','friction','disturbance','damping'].includes(k)?'':unit);
  }
  for(const k of flags)$(k).checked=p[k];
  $('disturbance').disabled=!p.leanEnabled||!p.allowFall;
  $('power').disabled=$('chain').disabled=!p.allowFall;
  if(save&&!ctx.blind)try{sessionStorage.setItem(key,JSON.stringify(p))}catch{}
  if(save)ctx.settingsChanged();
  else ctx.display();
 }
 function panel(open){
  $('leanPanel').hidden=!open;document.body.classList.toggle('tuning',open);
  ctx.layout();ctx.display();
 }
 $('leanOpen').onclick=()=>{$('options').close();panel(true)};
 $('leanClose').onclick=$('leanDone').onclick=()=>panel(false);
 $('leanReset').onclick=()=>{Object.assign(p,presets);sync()};
 $('tryTip').onclick=trial;
 for(const [id,[,rows]] of Object.entries(panels)){
  $('tab'+id).onclick=()=>choose(id);
  for(const [k] of rows)$(k).oninput=()=>{p[k]=+$(k).value;sync()};
 }
 for(const k of flags)$(k).onchange=()=>{p[k]=$(k).checked;sync()};
 choose(tab);sync(false);
 return panel;
}
