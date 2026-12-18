// Per-tab preferences are separate from the work and its undo history.
import {defaultLean as defaults,leanSettings} from './lean.js';
const fields=[
 ['angle','leanAngle','°',.5],
 ['gap','leanGap',' 格',1],
 ['delay','leanDelay',' ms',50]
];
const key='tidy.shelf.lean.1';
export function sanitizeLean(raw){
 const v=leanSettings(raw??{});
 for(const [k,,,step] of fields)v[k]=Math.round(v[k]/step)*step;
 return v;
}
export function bindLeanPanel({stage,blind,layout}){
 const $=id=>document.getElementById(id),panel=$('leanPanel');
 let cfg={...defaults};
 const colors={daisy:'#298d72',boat:'#3d89af',fruit:'#e88464',cat:'#d95947',rainbow:'#f2b057',moon:'#8662bf',planet:'#e8a231'};
 if(!blind)try{cfg=sanitizeLean(JSON.parse(sessionStorage.getItem(key)))}catch{}
 function sync(save=true){
  stage.setLean({...cfg});
  $('leanEnabled').checked=cfg.enabled;
  for(const [k,id,unit] of fields){
   const input=$(id);
   input.disabled=!cfg.enabled;
   input.value=cfg[k];
   input.nextElementSibling.value=cfg[k]+unit;
   input.setAttribute('aria-valuetext',cfg[k]+unit);
  }
  $('leanSummary').textContent=cfg.enabled?[cfg.angle+'°',cfg.gap+' 格',cfg.delay+' ms'].join(' · '):'关闭';
  if(save&&!blind)try{sessionStorage.setItem(key,JSON.stringify(cfg))}catch{}
 }
 function toggle(open){
  document.body.classList.toggle('tuning',open);
  panel.hidden=!open;
  layout();
  if(open)panel.scrollTop=0;
 }
 $('leanOpen').onclick=()=>{$('options').close();toggle(true)};
 $('leanDone').onclick=$('leanClose').onclick=()=>toggle(false);
 $('leanReset').onclick=()=>{cfg={...defaults};sync()};
 $('leanEnabled').onchange=e=>{cfg.enabled=e.target.checked;sync()};
 for(const [k,id] of fields)$(id).oninput=e=>{
  cfg[k]=e.target.valueAsNumber;
  sync();
 };
 sync(false);
 const strip=panel.querySelector('.leanBooks');
 function update(items){
  if(panel.hidden)return;
  const angles=stage.readLean(),values=[];
  const row=items.slice().sort((a,b)=>a.x-b.x);
  for(const [i,a] of row.entries()){
   let el=strip.children[i];
   if(!el){el=document.createElement('i');strip.append(el)}
   const deg=angles[a.id]||0;
   el.style.height=Math.round(a.depth*.14)+'px';
   el.style.background=colors[a.model];
   el.style.transform='rotate('+deg.toFixed(1)+'deg)';
   el.style.visibility=a.parked?'hidden':'visible';
   if(Math.abs(deg)>.05)values.push(Math.abs(deg));
  }
  const line=!cfg.enabled?'倾斜已关闭':!values.length?'书本直立':values.length+' 册倾斜 · '+Math.max(...values).toFixed(1)+'°';
  if($('leanStatus').textContent!==line)$('leanStatus').textContent=line;
 }
 return {update,api:{parkedXY:()=>stage.parkedXY()},
  read:()=>({lean:{...cfg},angles:stage.readLean()}),
  escape(){if(panel.hidden)return false;toggle(false);return true}};
}
