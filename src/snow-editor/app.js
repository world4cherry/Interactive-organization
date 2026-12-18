import {makeStage} from '../snow/stage.js';
import {loadPhysics} from '../snow/physics.js';
import {ORIGINAL,AURORA,inspectLevel,expandLevel,labels,MAX_ITEMS,MAX_TITLE} from '../snow/levels.js';
import {NAMES} from '../snow/spec.js';
import {publish} from '../snow/publication.js';
import {createEditor} from './model.js';
import {library,importDraft,download} from './files.js';
import {bindEditing} from './gestures.js';
import {makePiece,findSpace} from './placement.js';

const $=id=>document.getElementById(id);
const buttons=selector=>Array.from(document.querySelectorAll(selector));
const fields=['x','y','angle'];
const element=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e};
const player=JSON.parse($('player-source').textContent);
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
function tab(name){
 document.body.dataset.tab=name;
 for(const b of buttons('[data-show]'))b.setAttribute('aria-pressed',b.dataset.show===name);
}
let timeout;
function notify(text){
 clearTimeout(timeout);$('toast').textContent=text;$('toast').hidden=false;
 timeout=setTimeout(()=>{$('toast').hidden=true},3000);
}
function image(src){
 const img=element('img');img.alt='';img.src=src;img.draggable=false;return img;
}

async function start(){
 const drafts=library();
 const canvas=$('game');
 const [stage]=await Promise.all([makeStage(canvas,{editor:true}),loadPhysics()]);
 const icons=await stage.thumbnails();
 let model,level,scene,inspection,tested,frame;
 const selected=()=>level.items.find(p=>p.id===model.selected);
 const rows=new Map();

 // Keep the displayed tree stable throughout a drag, including its scroll position.
 function tree(){
   const scroll=$('objects').scrollTop;
   rows.clear();$('objects').replaceChildren();
   const names=labels(level.items);
   for(const {id,kind} of level.items){
     const name=names.get(id);
     const row=element('button'),tag=element('small');
     row.append(image(icons[kind]),element('span',name),tag);
     row.dataset.object=id;row.onclick=()=>select(id);
     $('objects').append(row);rows.set(id,{row,tag,name});
   }
   if(!rows.size)$('objects').append(element('p','从摆件库添加第一件物品。'));
   $('objects').scrollTop=scroll;
   $('count').textContent=level.items.length+' / '+MAX_ITEMS;
   for(const b of $('palette').children)b.disabled=level.items.length>=MAX_ITEMS;
 }
 function display(data,active=model.selected){
   const check=inspectLevel(data),items=expandLevel(data);
   scene={items,selected:active,blocked:items.filter(p=>check.blocked.includes(p.id)),invalid:check.invalid};
   const info=id=>check.invalid.includes(id)?['error','冲突']:check.blocked.includes(id)?['blocked','占轨']:['clear',''];
   for(const [id,{row,tag}] of rows){
     row.setAttribute('aria-pressed',id===active);
     const [state,text]=info(id);
     tag.dataset.state=state;tag.textContent=text;
   }
   const p=data.items.find(a=>a.id===active);
   $('empty').hidden=!!p;$('fields').hidden=!p;
   if(p){
     const [state,text]=info(active);
     $('positionStatus').dataset.state=state;
     $('positionStatus').textContent=text||'空地';
     $('itemName').textContent=rows.get(active)?.name??NAMES[p.kind];
     if($('image').dataset.kind!==p.kind){
       $('image').src=icons[p.kind];$('image').dataset.kind=p.kind;
     }
     for(const f of fields)$(f).value=p[f];
     $('scrub').value=p.angle;
   }
   $('clone').disabled=data.items.length>=MAX_ITEMS;
   const count=check.blocked.length;
   $('blocked').textContent=count;
   $('segments').replaceChildren(...items.map((_,i)=>{
     const segment=element('i');if(i<count)segment.className='lit';return segment;
   }));
   const error=check.errors[0];
   $('advice').textContent=error||(count<4?'占轨较少，适合入门。可再放几件到轨道上。':'留出可摆放的空地，试玩确认能清空铁轨。');
   $('advice').classList.toggle('error',!!error);
   $('advice').title=check.errors.join('\n');
   $('verified').textContent=tested===JSON.stringify(data)?'已试玩通关':error?'待调整':'待试玩';
   return check;
 }
 function sync(save=true){
   level=model.level;
   $('name').textContent=$('title').value=level.title;
   document.title=level.title+' · 雪境工坊';
   $('undoBtn').disabled=!model.canUndo;$('redoBtn').disabled=!model.canRedo;
   for(const b of buttons('[data-theme]'))b.setAttribute('aria-pressed',b.dataset.theme===level.theme);
   stage.setTheme(level.theme);
   tree();
   inspection=display(level);
   if(save)$('autosave').textContent=drafts.save(level)?'已自动保存':'仅本页保存';
 }
 function open(data,key){
   model=createEditor(data);
   drafts.open(key);
   tested=null;
   const focus=data.items.find(p=>p.kind==='station')??data.items[0];
   model.select(focus?.id);
   sync();tab('library');$('objects').scrollTop=0;
   $('libraryDialog').close();
 }
 function select(id){
   model.select(id);display(level);
   rows.get(id)?.row.scrollIntoView({block:'nearest'});
 }
 function change(fn){
   try{fn()}catch(error){notify(error.message)}
   sync();
 }
 function update(id,patch){change(()=>model.update(id,patch))}
 function add(piece,kind,near){
   change(()=>model.add(piece??findSpace(level,makePiece(level,kind,near?.angle),near)));
   rows.get(model.selected)?.row.scrollIntoView({block:'nearest'});
 }
 function rotate(step){
   const p=selected();if(p)update(p.id,{angle:p.angle+step});
 }
 function undo(){change(()=>model.undo())}
 function redo(){change(()=>model.redo())}
 function duplicate(){const p=selected();if(p)add(null,p.kind,p)}
 function remove(){if(selected())change(()=>model.remove(model.selected))}
 for(const [kind,name] of Object.entries(NAMES)){
   const button=element('button');button.dataset.kind=kind;button.title='添加'+name;
   button.append(image(icons[kind]),name);$('palette').append(button);
 }
 for(const b of buttons('[data-show]'))b.onclick=()=>tab(b.dataset.show);
 for(const b of buttons('[data-theme]'))b.onclick=()=>change(()=>model.meta({theme:b.dataset.theme}));
 $('title').maxLength=MAX_TITLE;
 $('title').onchange=()=>change(()=>model.meta({title:$('title').value}));
 $('scrub').oninput=()=>{
   const angle=$('scrub').valueAsNumber;
   const items=level.items.map(p=>p.id===model.selected?{...p,angle}:p);
   display({...level,items});
 };
 $('scrub').onchange=()=>update(model.selected,{angle:$('scrub').valueAsNumber});
 $('scrub').onpointercancel=()=>display(level);
 for(const k of fields)$(k).onchange=()=>{
   const value=$(k).valueAsNumber;
   if(Number.isFinite(value))update(model.selected,{[k]:value});
   else{notify('请填写有效数字');display(level)}
 };
 $('undoBtn').onclick=undo;$('redoBtn').onclick=redo;
 $('left').onclick=()=>rotate(-15);$('right').onclick=()=>rotate(15);
 $('remove').onclick=remove;$('clone').onclick=duplicate;
 $('view').onclick=()=>{
   stage.changeView();updateView();
 };
 function updateView(){
   $('view').querySelector('span').textContent=stage.elevation>56?'斜视':'俯视';
 }
 const gestures=bindEditing({canvas,stage,palette:$('palette'),getLevel:()=>level,select,update,add,
   reset:()=>display(level),warn:notify,
   preview(item,fresh){
     const items=fresh?[...level.items,item]:level.items.map(p=>p.id===item.id?item:p);
     display({...level,items},item.id);
   }
 });
 document.addEventListener('keydown',e=>{
   if(document.querySelector('dialog[open]')||e.isComposing)return;
   const k=e.key.toLowerCase();
   if((e.ctrlKey||e.metaKey)&&k==='s'){
     e.preventDefault();
     if(!gestures.active){e.target.blur();save()}
     return;
   }
   if(e.target instanceof HTMLInputElement){
     if(k==='enter'){e.preventDefault();e.target.blur()}
     if(k==='escape'){e.target.value=e.target.id==='title'?level.title:selected()?.[e.target.id];e.target.blur()}
     return;
   }
   if(k==='escape'){if(gestures.active)gestures.cancel();else select(null);return}
   if(gestures.active||e.altKey)return;
   if(e.ctrlKey||e.metaKey){
     const fn={z:e.shiftKey?redo:undo,y:redo,d:duplicate}[k];
     if(fn){e.preventDefault();fn()}return;
   }
   const p=selected();if(!p)return;
   if(k==='delete')return remove();
   if(k==='q'||k==='e')return rotate(k==='q'?-15:15);
   const dir={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
   if(dir){
     e.preventDefault();const d=e.shiftKey?.25:.05;
     update(p.id,{x:p.x+dir[0]*d,y:p.y+dir[1]*d});
   }
 });

 // File operations never replace the active draft before a full parse.
 function list(){
   $('drafts').replaceChildren();
   for(const {key,level:entry} of drafts.recent()){
     const row=element('div'),b=element('button'),del=element('button','删除'),copy=element('button','复制');
     const current=key===drafts.current().key;
     b.append(element('span',entry.title),element('small',(current?'当前 · ':'')+entry.items.length+' 件'));
     b.onclick=()=>current?$('libraryDialog').close():open(entry,key);
     del.disabled=current;
     del.onclick=()=>{
       if(confirm('删除本机草稿「'+entry.title+'」？')){drafts.remove(key);list()}
     };
     copy.onclick=()=>{
       const base=entry.title.slice(0,MAX_TITLE-3).replace(/[\uD800-\uDBFF]$/,'');
       open({...entry,title:base+' 副本'});
     };
     row.append(b,copy,del);$('drafts').append(row);
   }
 }
 $('projects').onclick=()=>{list();$('libraryDialog').showModal()};
 $('blank').onclick=()=>open({version:1,title:'我的小镇',items:[],theme:'night'});
 $('original').onclick=()=>open(ORIGINAL);$('aurora').onclick=()=>open(AURORA);
 $('helpBtn').onclick=()=>$('help').showModal();
 for(const b of buttons('.close'))b.onclick=()=>b.closest('dialog').close();
 $('import').onclick=()=>$('file').click();
 $('file').onchange=async()=>{
   const file=$('file').files[0];$('file').value='';
   if(!file)return;
   try{open(await importDraft(file));notify('已作为新草稿打开')}
   catch(error){notify(error.message)}
 };
 function save(){
   download(level.title,JSON.stringify(level,null,2),'application/json');
   notify('已生成可编辑的关卡 JSON');
 }
 $('saveBtn').onclick=save;
 function valid(){
   if(!inspection.errors.length)return true;
   notify(inspection.errors[0]);
   if(inspection.invalid.length)select(inspection.invalid[0]);
   return false;
 }
 $('publishBtn').onclick=()=>{
   if(!valid())return;
   download(level.title,publish(player,level),'text/html');
   notify(tested===JSON.stringify(level)?'已导出独立游戏 HTML':'已导出 HTML，建议先试玩至发车再交付');
 };
 $('preview').onclick=()=>{
   if(!valid()||frame)return;
   frame=element('iframe');
   frame.title='试玩 '+level.title;
   frame.setAttribute('sandbox','allow-scripts');
   frame.srcdoc=publish(player,level,true);
   $('playStatus').textContent='不改动草稿';
   $('playtest').showModal();$('player').append(frame);
 };
 window.addEventListener('message',e=>{
   if(!frame||e.source!==frame.contentWindow||e.data?.type!=='snow:arrived')return;
   tested=JSON.stringify(level);$('playStatus').textContent='已通关';
 });
 $('return').onclick=()=>$('playtest').close();
 $('playtest').addEventListener('close',()=>{
   frame?.remove();frame=null;
   display(level);
 });
 open(drafts.current()?.level??ORIGINAL,drafts.current()?.key);
 let last=performance.now(),clock=0;
 function tick(now){
   const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now;
   if(!document.hidden&&!frame){
     clock+=dt;stage.render({...scene,time:clock,dt,reduce:reduce.matches,running:false});
     if(gestures.active)updateView();
   }
   requestAnimationFrame(tick);
 }
 window.workshop=Object.freeze({xy:stage.xy,read:()=>structuredClone({level,selected:model.selected,inspection})});
 tick(performance.now());$('loading').hidden=true;
}
start().catch(error=>{console.error(error);$('loading').textContent='工坊启动失败，请用支持 WebGL 2 的浏览器重新打开。'});
