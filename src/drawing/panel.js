import {bindButtonTap} from '../buttonTap.js';
import {icon} from '../icons.js';
import {groups,defaults,format,parsePreset} from './settings.js';

const $=id=>document.getElementById(id);
const help='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.8 2.4Q12 12.7 12 14M12 17v.1"/></svg>';
export function panel(p,state,update,notify){
 let tab='grip';
 bindButtonTap();
 for(const el of document.querySelectorAll('[data-icon]')){
  const id=el.dataset.icon;
  el.insertAdjacentHTML('afterbegin',id==='help'?help:icon(id));
 }
 $('help').onclick=()=>$('guide').showModal();
 $('tabs').innerHTML=groups.map(g=>'<button data-tab="'+g.id+'">'+g.label+'</button>').join('');
 const refresh=(key,v,step,unit,lo,hi)=>{
  const input=$(key);input.value=v;
  input.style.setProperty('--value',((v-lo)*100/(hi-lo))+'%');
  $(key+'Out').value=format(v,unit,step);
 };
 function draw(){
  const g=groups.find(q=>q.id===tab);
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.tab===tab);
  $('tip').textContent=g.tip;
  $('controls').replaceChildren();
  for(const [key,label,,lo,hi,step,unit] of g.rows){
   const row=document.createElement('label');row.className='field';
   row.innerHTML='<span class="rowTop">'+label+'<output id="'+key+'Out"></output></span>'+
    '<input type="range" id="'+key+'" min="'+lo+'" max="'+hi+'" step="'+step+'" aria-label="'+label+'">';
   $('controls').appendChild(row);
   $(key).oninput=e=>{
    p[key]=e.target.valueAsNumber;
    if(key==='lineWidth')state.debug=true;
    refresh(key,p[key],step,unit,lo,hi);sync();
   };
   refresh(key,p[key],step,unit,lo,hi);
  }
 }
 function sync(){
  $('passive').checked=p.passive;
  $('debug').checked=state.debug;
  for(const b of document.querySelectorAll('[data-angle]'))b.setAttribute('aria-pressed',+b.dataset.angle===state.elevation);
  $('sound').innerHTML=icon(state.muted?'mute':'volume');
  $('sound').title=state.muted?'打开声音':'静音';
  $('sound').setAttribute('aria-label',$('sound').title);
  update();
 }
 for(const b of $('tabs').children)b.onclick=()=>{tab=b.dataset.tab;draw()};
 for(const b of document.querySelectorAll('[data-angle]'))b.onclick=()=>{state.elevation=+b.dataset.angle;sync()};
 $('sound').onclick=()=>{state.muted=!state.muted;sync()};
 $('debug').oninput=e=>{state.debug=e.target.checked;sync()};
 $('panelToggle').onclick=()=>{
  const hidden=document.body.classList.toggle('hide');
  $('panelToggle').setAttribute('aria-expanded',String(!hidden));
  $('panelToggle').title=hidden?'打开参数面板':'收起参数面板';
  update();
 };
 $('passive').oninput=e=>{p.passive=e.target.checked;sync();notify(p.passive?'被动偏转已开启':'已恢复原版推移，参数保留')};
 $('defaults').onclick=()=>{Object.assign(p,defaults);draw();sync();notify('已恢复六组手感参数，摆法保留')};
 $('download').onclick=()=>{
  const data=JSON.stringify({format:'tidy-drawing-3',params:p,...state},null,2);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  a.download='午后画桌-S2.1.1-手感.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 };
 $('upload').onclick=()=>$('import').click();
 $('import').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{
   if(file.size>65536)throw Error();
   const d=JSON.parse(await file.text()),preset=parsePreset(d);
   Object.assign(p,preset.params);Object.assign(state,preset.display);
   draw();sync();notify(d.format==='tidy-drawing-3'?'参数已导入':'已导入旧版，保留原版推移');
  }catch{notify('无法读取，请使用本试验台导出的 JSON 文件')}
 };
 draw();sync();
 return {show(id){tab=id;draw()}};
}
