import {defaults,groups,settings,format,parsePreset} from '../drawing/settings.js';
import {alignmentGroup,alignmentSettings} from './align.js';

const $=id=>document.getElementById(id);
const angles=[45,69,90];
// Gameplay fixes the paper and tolerance. The lab can change both without
// silently changing which player creations a subsequent session accepts.
const panes=[...groups.filter(g=>g.id!=='sheet'),alignmentGroup];
const fields=panes.flatMap(g=>g.rows).filter(([k])=>k!=='volume');
const keys=['passive','align',...fields.map(([k])=>k)];
const pick=p=>Object.fromEntries(keys.map(k=>[k,p[k]]));
const feelDefaults={...defaults,align:true,...alignmentSettings()};
// The optional alignment fields belong to the game. The underlying lab
// preset keeps its three generations and can still ignore this extension.
export function studioPreset(raw,prior=feelDefaults){
 const {params,display}=parsePreset(raw);
 const values=raw.params;
 if(('align' in values&&typeof values.align!=='boolean')||
    alignmentGroup.rows.some(([k])=>k in values&&!Number.isFinite(values[k])))
  throw Error('辅助参数格式不符');
 return {params:pick({...params,...alignmentSettings(values,prior),align:values.align??prior.align??true}),display};
}
export function preferences(storageKey,blind,previousKey){
 const key=storageKey+'.feel';
 let raw;
 if(!blind)try{
  const saved=sessionStorage.getItem(key)??(previousKey&&sessionStorage.getItem(previousKey+'.feel'));
  if(saved)raw=JSON.parse(saved);
 }catch{}
 const align=typeof raw?.params?.align==='boolean'?raw.params.align:raw?.align!==false;
 const p={...defaults,...pick({...settings(raw?.params),...alignmentSettings(raw?.params),align})};
 const state={p,elevation:angles.includes(raw?.elevation)?raw.elevation:69};
 state.persist=()=>{
  if(blind)return;
  try{sessionStorage.setItem(key,JSON.stringify({params:pick(p),elevation:state.elevation}))}
  catch{$('tuneNote').textContent='当前页可用，刷新后将恢复默认手感'}
 };
 return state;
}

export function tune(state,ctx){
 const {p}=state;
 let group=panes[0];
 function update(){
  for(const b of document.querySelectorAll('[data-angle]'))
   b.setAttribute('aria-pressed',Number(b.dataset.angle)===state.elevation);
  $('passive').checked=p.passive;
  $('align').checked=p.align;
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.tab===group.id);
  $('tip').textContent=group.tip;
  $('ranges').replaceChildren();
  for(const [key,label,,lo,hi,step,unit] of group.rows){
   if(key==='volume')continue;
   const row=document.createElement('label');
   row.innerHTML='<span>'+label+'<output></output></span><input id="'+key+'" aria-label="'+label+
    '" type="range" min="'+lo+'" max="'+hi+'" step="'+step+'">';
   const input=row.querySelector('input'),out=row.querySelector('output');
   input.value=p[key];out.value=format(p[key],unit,step);
   input.oninput=()=>{p[key]=input.valueAsNumber;out.value=format(p[key],unit,step);state.persist()};
   $('ranges').append(row);
  }
 }
 for(const b of document.querySelectorAll('[data-angle]'))b.onclick=()=>{
  state.elevation=+b.dataset.angle;state.persist();update();ctx.layout();
 };
 for(const g of panes){
  const b=document.createElement('button');
  b.textContent=g.label;b.dataset.tab=g.id;b.onclick=()=>{group=g;update()};
  $('tabs').append(b);
 }
 $('passive').oninput=e=>{p.passive=e.target.checked;state.persist()};
 $('align').oninput=e=>{p.align=e.target.checked;state.persist()};
 $('defaults').onclick=()=>{
  Object.assign(p,pick(feelDefaults));state.persist();update();
  $('tuneNote').textContent='已恢复手感，保留当前摆法';
 };
 $('download').onclick=()=>{
  const data=JSON.stringify({format:'tidy-drawing-3',params:{...p,volume:+$('level').value/100},
   elevation:state.elevation,debug:false,muted:$('mute').getAttribute('aria-pressed')==='true'},null,2);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  link.download='午后画桌-手感.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
 };
 $('upload').onclick=()=>$('import').click();
 $('import').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{
   if(file.size>65536)throw Error();
   const {params,display}=studioPreset(JSON.parse(await file.text()),p);
   if(!$('options').open)return;
   Object.assign(p,params);state.elevation=display.elevation;
   update();ctx.layout();state.persist();
   $('tuneNote').textContent='已导入手感和视角。画纸、容差和声音保持不变。';
  }catch{$('tuneNote').textContent='无法读取，请选择画桌导出的手感文件'}
 };
 update();
}
