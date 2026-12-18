// Values and anchors are in scene coordinates. Only this view knows the projection.
import {bounds} from './model.js';
const $=id=>document.getElementById(id);
const ends={x:[bounds.left,bounds.right],y:[bounds.top,bounds.bottom]};
const names={x:['左边缘','中心','右边缘'],y:['上边缘','中心','下边缘']};
const clamp=(axis,v)=>Math.min(ends[axis][1],Math.max(ends[axis][0],v));
const MAX=8;
export function validateLines(lines=[]){
 if(!Array.isArray(lines)||lines.length>MAX||new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('参考线数量不正确');
 return lines.map(({id,axis,anchor,value,locked,hidden})=>{
  if(typeof id!=='string'||!/^L\d{1,10}$/.test(id)||!['x','y'].includes(axis)||![-1,0,1].includes(anchor)||
    !Number.isFinite(value)||clamp(axis,value)!==value||typeof hidden!=='boolean'||typeof locked!=='boolean')throw Error('参考线数据错误');
  return {id,axis,anchor,value,locked,hidden};
 });
}
export function guideEditor({stage,get,notify,close,busy}){
 const svg=$('lines'),list=$('lineList');
 let edit=false,sampling=false,drag=null,serial=0;
 const state=()=>({edit,sampling});
 const setEdit=v=>{edit=v;sampling=false;render()};
 function draw(){
  const line=(a,b,c)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" class="halo"/><line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" class="rule" stroke="'+c+'"/>';
  const knob=(pt,key,text,title,fill)=>'<g class="handle" data-handle="'+key+'" transform="translate('+pt.join(' ')+')"><title>'+title+'</title><circle r="16" fill="transparent"/><circle r="11.5" fill="'+fill+'" stroke="#fffced" stroke-width="2"/><text y="5" text-anchor="middle">'+text+'</text></g>';
  let paths='',handles='';
  get().forEach((l,i)=>{
   if(l.hidden)return;
   const horiz=l.axis==='y',a=horiz?stage.xy(28,l.value):stage.xy(l.value,26),b=horiz?stage.xy(872,l.value):stage.xy(l.value,484);
   paths+=line(a,b,l.locked?'#ffe07d':'#fcfff4');
   if(edit&&!l.locked&&!busy())handles+=knob(b,l.id,i+1,'拖动参考线 '+(i+1),'#226d63');
  });
  if(edit&&!busy()&&get().length<MAX){
   handles+=knob(stage.xy(450,26),'y','＋','向下拖出水平参考线','#b45529')+knob(stage.xy(28,255),'x','＋','向右拖出垂直参考线','#b45529');
  }
  svg.innerHTML=paths+handles;
 }
 function render(){
  draw();
  for(const id of ['ruler','editLines'])$(id).setAttribute('aria-pressed',edit);
  $('sample').setAttribute('aria-pressed',sampling);
  $('sample').textContent=sampling?'取消取线':'从物件取线';
  const lines=get();
  $('lineCount').textContent=lines.length+' / '+MAX+' 条参考线';
  $('clearLines').disabled=!lines.length;
  for(const id of ['newX','newY','sample'])$(id).disabled=lines.length>=MAX;
  list.innerHTML=lines.map((l,i)=>{
   const [min,max]=ends[l.axis],off=l.locked?'disabled':'';
   return '<div class="entry" data-line="'+l.id+'"><div class="label"><b>'+(i+1)+' · '+(l.axis==='x'?'垂直':'水平')+'</b>'+
   '<button data-act="locked" aria-pressed="'+l.locked+'">'+(l.locked?'解锁':'锁定')+'</button><button data-act="hidden" aria-pressed="'+l.hidden+'">'+(l.hidden?'显示':'隐藏')+'</button><button data-act="delete">删除</button></div>'+
   '<div class="pair"><select aria-label="参考线边缘" '+off+'>'+names[l.axis].map((s,k)=>'<option value="'+(k-1)+'" '+(k-1===l.anchor?'selected':'')+'>'+s+'</option>').join('')+'</select>'+
   '<input type="range" aria-label="参考线位置" min="'+min+'" max="'+max+'" step="0.5" value="'+l.value+'" style="--at:'+(l.value-min)*100/(max-min)+'%" '+off+'><output>'+l.value+'</output></div></div>';
  }).join('');
 }
 function add(axis,v,anchor=axis==='y'?1:-1){
  if(busy()||get().length>=MAX)return;
  const next=()=> 'L'+ ++serial;
  let id=next();while(get().some(l=>l.id===id))id=next();
  const record={id,axis,value:clamp(axis,v),anchor,locked:false,hidden:false};
  get().push(record);setEdit(true);return record;
 }
 function toggle(){
  if(busy())return;
  setEdit(!edit);
  if(edit){close();notify('拖动桌垫边的 ＋ 创建参考线，拖数字调整',3300)}
  else notify('参考线已收起手柄，仍可吸附',1500);
 }
 $('editLines').onclick=toggle;
 $('newY').onclick=()=>add('y',375);
 $('newX').onclick=()=>add('x',450);
 $('clearLines').onclick=()=>{if(!busy()){get().splice(0);sampling=false;render()}};
 $('sample').onclick=()=>{
  if(busy())return;
  sampling=!sampling;edit=true;render();
  if(sampling){close();notify('轻点一件物品，取它的'+$('sampleEdge').selectedOptions[0].textContent,7000,true)}
  else notify('已取消取线',900);
 };
 function sample(obj){
  if(!sampling)return false;
  if(!obj){sampling=false;render();notify('已取消取线',950);return true}
  const [axis,...n]=$('sampleEdge').value,anchor=Number(n.join(''));
  const value=obj[axis]+anchor*(axis==='x'?obj.w:obj.h)/2;
  add(axis,value,anchor);
  notify('已取'+names[axis][anchor+1]+'，拖另一件物品靠近',2400);
  return true;
 }
 list.onclick=e=>{
  const b=e.target.closest('[data-act]');if(!b||busy())return;
  const i=get().findIndex(l=>l.id===b.closest('.entry').dataset.line),act=b.dataset.act;
  if(act==='delete')get().splice(i,1);else get()[i][act]=!get()[i][act];
  render();
 };
 list.oninput=e=>{
  const a=e.target,entry=a.closest('.entry');if(!entry||busy())return;
  const l=get().find(v=>v.id===entry.dataset.line);
  if(l.locked)return;
  if(a.tagName==='SELECT')l.anchor=+a.value;
  else{l.value=+a.value;entry.querySelector('output').textContent=a.value;a.style.setProperty('--at',100*(a.value-a.min)/(a.max-a.min)+'%')}
  draw();
 };
 svg.onpointerdown=e=>{
  const key=e.target.closest('[data-handle]')?.dataset.handle;
  if(busy()||!key||drag||e.button!==0||!e.isPrimary)return;
  e.preventDefault();const isNew=key.length===1;
  const l=isNew?add(key,key==='x'?28:26):get().find(x=>x.id===key);
  if(!l||l.locked)return;
  svg.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,l,before:l.value,isNew,start:stage.point(e.clientX,e.clientY)[l.axis]};
 };
 svg.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {l,start,before}=drag;
  l.value=clamp(l.axis,Math.round((before+stage.point(e.clientX,e.clientY)[l.axis]-start)*2)/2);
  draw();notify(names[l.axis][l.anchor+1]+' · '+l.value+' 格',900,true);
 };
 function finish(cancel){
  if(!drag)return;
  const {l,before,isNew}=drag;drag=null;
  if(cancel||isNew&&Math.abs(l.value-before)<3){
   if(isNew)get().splice(get().indexOf(l),1);else l.value=before;
  }
  render();
 }
 svg.onpointerup=e=>{if(e.pointerId===drag?.id)finish(false)};
 svg.onlostpointercapture=svg.onpointercancel=e=>{if(e.pointerId===drag?.id)finish(true)};
 return {render,draw,state,toggle,sample,setEdit,cancel:()=>{finish(true);sampling=false;render()}};
}
