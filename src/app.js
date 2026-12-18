import {version,presets,controls,scenes,Desk,clone} from './model.js';
import {makeAudio} from './audio.js';
import {mountSound} from './soundPanel.js';
import {table} from './stage.js';
import {icon} from './icons.js';
import {neutralCamera} from './camera.js';
import {guideEditor} from './guides.js';
import {bindGesture} from './input.js';
import {newSession,checkFile,example,moves,exportData} from './records.js';
const $=id=>document.getElementById(id),canvas=$('canvas'),audio=makeAudio();
const each=(q,fn)=>document.querySelectorAll(q).forEach(fn);
const press=(el,b)=>el.setAttribute('aria-pressed',!!b);
const narrow=matchMedia('(max-width:960px),(max-height:580px)');
document.body.classList.toggle('open',!narrow.matches);
each('[data-icon]',el=>el.innerHTML=icon(el.dataset.icon));
let stage;
try{stage=table(canvas)}catch(e){$('error').hidden=false;throw e}
let settings={...presets.A},preset='A',options=newSession(),scene='mix',desk,muted=false,swap=false,slow=false,frame=0,wake=0,then=-100,now=0,landing={id:null,at:-10000,speed:1};
let playing=null,gesture=null,recent=null,input,transient=0,log=[],seq=0;
const desks={},info=$('feedback'),names={book:'书',pencil:'彩铅',cloth:'软垫',cup:'玻璃杯',tray:'托盘',case:'笔盒'};
let guides=Object.fromEntries(Object.keys(scenes).map(k=>[k,[]]));
const lines=()=>playing?.run.lines??guides[scene];
const items=()=>desk.items;
function tell(t,ms=0,hot=false){
 info.textContent=t;info.classList.toggle('hot',hot);transient=ms?performance.now()+ms:0;
}
function hint(){
 const special=swap?'拖到另一只笔盒上交换位置':editor.state().sampling?'轻点要取线的物件':null;
 const mixHint={auto:'直接拖动推移 · 长按拿起，试着叠两本书',assist:'拿起后，在放不稳的位置停留可切换推移',push:'贴着桌面推移，试试用软垫推动杯子',lift:'拿起跨过其他物品，跟着落点轮廓松手'};
 tell(special||(scene==='mix'?mixHint[options.scheme]:scenes[scene].hint));
}
function dirty(){wake=performance.now()+1250}
function layout(){stage.layout();editor.draw();dirty()}
function showPanel(on){document.body.classList.toggle('open',on);layout()}
function closeMobile(){if(narrow.matches)showPanel(false)}
const editor=guideEditor({stage,get:lines,notify:tell,close:closeMobile,busy:()=>!!playing||!!desk?.hand||input?.busy()});
const sound=mountSound($('audition'),audio,dirty,append);
function update(){
 $('undo').disabled=!desk.history.length||!!playing||!!desk.hand;
 $('swap').hidden=scene!=='cases'||!!playing;$('swap').textContent=swap?'改为推挤':'切换交换';
 $('stop').hidden=!playing;$('play').innerHTML=icon('play')+(playing?'停止':'播放');
 const opts=$('which').options;
 opts[0].disabled=!recent||recent.scene!==scene;
 opts[1].disabled=!moves[scene];
 opts[5].disabled=scene!=='books'&&scene!=='cases';
 if($('which').selectedOptions[0]?.disabled)$('which').value=moves[scene]?'lift':'slow';
 $('mute').innerHTML=icon(muted?'mute':'volume');$('mute').title=muted?'打开声音':'静音';$('mute').setAttribute('aria-label',$('mute').title);
 press($('slow'),slow);
 each('[data-scene]',b=>press(b,b.dataset.scene===scene));
 each('[data-mode]',b=>{const v=b.dataset.mode;press(b,!swap&&(v===options.scheme||v==='lift'&&options.scheme==='assist'));b.disabled=!!playing});
 $('ruler').disabled=!!playing;
 $('lineTab').inert=!!playing;
 editor.draw();dirty();
}
function setRange(k,v,suffix){
 const r=$(k);r.value=v;$('v'+k).textContent=v+' '+suffix;
 r.style.setProperty('--at',100*(v-r.min)/(r.max-r.min)+'%')
}
const viewControls={elevation:['俯仰角',30,90,1,'°'],yaw:['水平角',-40,40,1,'°'],zoom:['缩放',75,145,1,'%']};
function syncCamera(){
 const view=stage.getCamera();
 for(const [k,d] of Object.entries(viewControls))setRange(k,view[k],d[4]);
 each('[data-camera]',b=>press(b,+b.dataset.camera===view.elevation));
 $('angle').querySelector('b').textContent=view.elevation+'°';editor.draw();dirty();
}
function camera(v){
 if(!playing)input.abort();
 stage.setCamera(v);syncCamera()
}
function sync(){
 each('[data-preset]',b=>press(b,b.dataset.preset===preset));
 for(const [k,s] of Object.entries(controls))setRange(k,settings[k],s[4]);
 for(const k of ['align','even'])press($(k),settings[k]);
 $('edited').textContent=Object.keys(settings).some(k=>settings[k]!==presets[preset][k])?'已自定义':'';
 setRange('hold',options.hold,'ms');$('holdTime').hidden=options.scheme!=='auto';
 $('scheme').value=options.scheme;audio.volume(settings.volume/100);audio.mute(muted);
 syncCamera()
}
function append(event){log.push({seq:++seq,scene,time:Math.round(performance.now()),...event});if(log.length>480)log.shift()}
const under=(o,ps)=>ps.find(p=>p.id===o?.support)?.type??'table';
function note(event,obj,force,extra={}){
 const req={event,id:obj?.id,type:obj?.type??'book',other:under(obj,items()),otherId:obj?.support,force,frame:frame+1,volume:settings.volume/100,...extra};
 const rec=event==='cancel'?{event,id:obj?.id,gain:0,frame:frame+1}:audio.trigger(req);
 append({...rec,...extra});
}
function begin(obj,p,mode,t){
 desk.begin(obj.id,p.x,p.y,{...settings,lines:lines()},mode);
 const h=desk.hand;h.lastMove=t;h.vel=0;
}
function start(obj,p,mode,isLive){
 const t=isLive?performance.now():0;
 begin(obj,p,mode,t);
 if(isLive)gesture={scene,start:clone(desk.committed),id:obj.id,mode,lines:structuredClone(lines()),at:t,points:[{...p,t:0}]};
 note('pick',obj,mode==='lift'?.46:.19,{mode});
 landing.id=null;
 if(!playing)tell(mode==='lift'?'已拿起 · 移到上方松手':mode==='push'?'贴桌推移':'拖到另一只笔盒上',0,true);
 update()
}
function move(p,time,live=false){
 const h=desk.hand;if(!h)return;
 const prev=h.view,dx=p.x-h.point.x,dy=p.y-h.point.y,dt=Math.max(1,time-h.lastMove);
 if(live)gesture.points.push({x:p.x,y:p.y,t:time-gesture.at});
 const dist=Math.hypot(dx,dy);
 if(dist>.001){h.vel=Math.min(1,dist/Math.max(6,dt)/1.6);h.lastMove=time}
 const view=desk.move(p.x,p.y);
 if(h.mode==='push'&&dist>.001){
  audio.motion({before:prev.items,after:view.items,contacts:view.contacts,previous:prev.contacts,id:h.id,dx,dy,dt,frame:frame+1,
   volume:settings.volume/100,support:o=>under(o,view.items)}).forEach(append);
 }
 if(h.mode==='push'&&view.valid&&view.guides.length&&!prev.guides.length&&!view.contacts.length)note('snap',h.source,.26);
 if(!playing){
  const v=view.items.find(v=>v.id===h.id),support=view.items.find(o=>o.id===v.support);
  const tag=view.guides.some(g=>g.kind==='line')?'贴齐参考线':view.guides.some(g=>g.kind==='even')?'间距相等':view.guides.length?'边缘对齐':'';
  const chain=new Set(view.contacts.flatMap(v=>[v.a,v.b]).filter(k=>k!=='wall'));
  const lift=support?'松手放到'+names[support.type]+'上':view.carried?.length>1?'松手放下整组':'已拿起 · 松手放下';
  tell(!view.valid?view.reason||'请拖到另一只笔盒上':h.mode==='swap'?'松手交换':h.mode==='lift'?(tag||lift):
   view.contacts.some(v=>v.b==='wall')?'已抵达桌沿，反向拖回':tag||(chain.size?'接触 '+chain.size+' 件':'贴桌推移'),0,true);
 }
 dirty();return view;
}
// Assisted lift may change intent only on an invalid resting place. Recompute a
// swept push from the original grab, keeping cancel and undo atomic.
function transfer(t,live=true){
 const h=desk.hand;if(!h||h.mode!=='lift')return false;
 const p=h.point,initial=live?gesture.points[0]:playing.run.points[0];
 if(live)gesture.points.push({x:p.x,y:p.y,turn:true,t:t-gesture.at});
 desk.end(false);begin(h.source,initial,'push',t-400);move(p,t);return true;
}
function end(accept){
 const h=desk.hand;if(!h)return;
 const valid=accept&&h.view.valid,obj=h.source,t=performance.now();
 const changed=desk.end(valid);
 if(gesture&&valid&&gesture.points.length>1){
  recent=gesture;delete recent.at;$('which').value='recent'
 }
 gesture=null;audio.rest();
 if(valid){
  const landed=desk.committed.find(p=>p.id===h.id);
  const drop=h.mode==='lift'?{landed,force:Math.max(.34,h.vel*.65),changed}:null;
  if(h.mode==='swap')note('drop',landed,.38,{changed,mode:h.mode});
  if(h.mode==='push')append({event:'rest',frame:frame+1,id:h.id,changed,gain:0});
  landing={at:t,id:obj.id,speed:playing?.speed??1,drop,settle:settings.settle};
 }else note('cancel',obj,0);
 if(!playing){
  if(!accept)tell('已还原本次抓取',1100);
  else if(!valid)tell((h.view.reason||'这里不能放置')+' · 已还原',1900);
  else if(changed)tell('已放好 · 第 '+desk.history.length+' 步',950);
  else hint();
 }
 update();
}
function stop(message=true){
 if(!playing)return;
 audio.rest();$('finger').hidden=true;desk=playing.back;playing=null;gesture=null;landing.id=null;
 $('meter').firstChild.style.width='0';editor.render();update();if(message)tell('回放结束，已回到你的摆法',1350)
}
function interrupt(){input?.abort();stop(false);editor.cancel();hint()}
function change(id,reset=false){
 if(!Object.hasOwn(scenes,id))return;
 if(desk)interrupt();
 scene=id;swap=false;
 if(reset)guides[id]=[];
 if(reset||!desks[id])desks[id]=new Desk(scenes[id].make());
 desk=desks[id];landing.id=null;$('which').value=recent?.scene===id?'recent':moves[id]?'lift':'slow';
 editor.render();hint();update()
}
for(const [key,s] of Object.entries(scenes)){
 const el=document.createElement('button');el.dataset.scene=key;el.innerHTML=icon(key)+s.name;
 el.onclick=()=>change(key);$('scenes').append(el)
}
input=bindGesture({canvas,stage,read:()=>({items:items(),pad:settings.pad,playing,swap,...options}),sample:editor.sample,start,move,finish:end,notify:tell,transfer});
$('close').onclick=$('scrim').onclick=()=>showPanel(false);
$('tune').onclick=()=>showPanel(true);
new ResizeObserver(()=>{input.abort();layout()}).observe($('desk'));
window.addEventListener('resize',()=>{input.abort();layout()});
window.addEventListener('blur',interrupt);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
document.addEventListener('pointerdown',()=>audio.unlock(),true);
$('swap').onclick=()=>{interrupt();swap=!swap;hint();update()};
$('reset').onclick=()=>{change(scene,true);tell('桌面已重置，保留参数和回放',1300)};
$('mute').onclick=()=>{muted=!muted;audio.mute(muted);update();tell(muted?'静音':'已打开声音',1000)};
$('undo').onclick=()=>{interrupt();if(desk.undo()){landing.id=null;note('undo',null,.45);update();tell('已撤销整次操作',1100)}};
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){interrupt();if(narrow.matches)showPanel(false)}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('undo').click()}
});
function tab(id){
 each('.tab',s=>s.hidden=s.id!==id);
 each('[data-tab]',b=>press(b,b.dataset.tab===id));
 $('settings').querySelector('.inner').scrollTop=0;
}
each('[data-tab]',b=>b.onclick=()=>{tab(b.dataset.tab);if(b.dataset.tab==='lineTab')editor.setEdit(true)});
$('ruler').onclick=()=>{
 editor.toggle();
 if(editor.state().edit&&!narrow.matches){showPanel(true);tab('lineTab')}
 if(!editor.state().edit&&!$('lineTab').hidden)tab('feelTab')
};
function mode(v){
 interrupt();options.scheme=v;swap=false;sync();update();hint()
}
each('[data-mode]',b=>b.onclick=()=>mode(b.dataset.mode));
$('scheme').onchange=e=>mode(e.target.value);
const views=[90,69,45,30];
for(const [i,deg] of views.entries()){
 const b=document.createElement('button');b.dataset.camera=deg;
 b.innerHTML='<b>'+deg+'°</b>'+['俯视','整理','立体','欣赏'][i];
 b.onclick=()=>{camera({...neutralCamera,elevation:deg});closeMobile()};
 document.querySelector('.cameras').append(b)
}
$('angle').onclick=()=>{
 const k=views.indexOf(stage.getCamera().elevation),d=views[(k+1)%4];
 camera({...neutralCamera,elevation:d});tell(['俯视','整理','立体','欣赏'][views.indexOf(d)]+'视角 · '+d+'°',900)
};
$('homeView').onclick=()=>camera(neutralCamera);
function range(container,key,[name,lo,hi,step],fn){
 $(container).insertAdjacentHTML('beforeend','<label for="'+key+'">'+name+'<output id="v'+key+'"></output></label><input type="range" id="'+key+'" min="'+lo+'" max="'+hi+'" step="'+step+'">');
 $(key).oninput=e=>fn(+e.target.value);
}
for(const [k,s] of Object.entries(viewControls))range('cameraSliders',k,s,v=>camera({[k]:v}));
range('holdTime','hold',['长按拿起',100,500,10],v=>{options.hold=v;sync()});
for(const [i,[k,s]] of Object.entries(controls).entries()){
 range(k==='volume'?'loudness':i<3?'distance':'feel',k,s,v=>{
  if(desk.hand&&!playing)input.abort();
  settings[k]=v;
  if(k==='release')settings.snap=Math.min(settings.snap,settings.release-1);
  if(k==='snap')settings.release=Math.max(settings.release,settings.snap+1);
  sync();dirty()
 })
}
for(const key of ['even','align'])$(key).onclick=()=>{settings[key]=!settings[key];sync()};
function apply(id){interrupt();preset=id;settings={...presets[id]};sync();update()}
each('[data-preset]',el=>el.onclick=()=>apply(el.dataset.preset));
$('defaults').onclick=()=>{options=newSession();audio.reset();sound.sync();camera(neutralCamera);apply(preset);tell('已恢复预设 '+preset+' 和默认操作、视角、音效',1400)};
$('slow').onclick=()=>{stop(false);slow=!slow;update()};
$('stop').onclick=()=>stop();$('again').onclick=()=>$('play').click();
$('play').onclick=()=>{
 if(playing){stop();return}
 input.abort();editor.cancel();
 const kind=$('which').value,run=kind==='recent'?recent:example(scene,kind);
 if(!run||run.scene!==scene)return;
 closeMobile();
 const speed=slow?.5:1,back=desk;desk=new Desk(run.start);
 const time=performance.now();
 playing={run,back,at:time,index:1,speed};
 const p=run.points[0];start(desk.items.find(o=>o.id===run.id),p,run.mode,false);
 tell('回放中　'+(slow?'0.5×':'1×')+'　·　'+$('which').selectedOptions[0].textContent,0,true)
};
function replay(){
 const a=playing,ps=a.run.points,last=ps.at(-1).t,elapsed=(now-a.at)*a.speed;
 $('meter').firstChild.style.width=Math.min(100,100*elapsed/(last+settings.settle+330))+'%';
 if(desk.hand){
  while(a.index<ps.length&&ps[a.index].t<=elapsed){const q=ps[a.index++];q.turn?transfer(q.t,false):move(q,q.t)}
  if(elapsed>=last)end(true);
  else if(a.run.kind){
   const p=ps[a.index-1],q=ps[a.index],t=(elapsed-p.t)/(q.t-p.t);
   move({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t},elapsed)
  }
  const h=desk.hand;
  $('finger').hidden=!h;
  if(h){
   const [x,y]=stage.xy(h.point.x,h.point.y,stage.readDepth(h.source));
   $('finger').style.left=x+'px';$('finger').style.top=y+'px'
  }
 }else if(elapsed>last+settings.settle+330)stop()
}
function save(all){
 exportData((all?'试验记录':'手感参数')+'-'+preset,{preset,settings,muted,slow,scene,guides,options,sound:audio.read(),view:stage.getCamera(),
  ...all?{recent,log,layout:(playing?.back??desk).committed}:{}})
}
$('export').onclick=()=>save(false);$('saveLog').onclick=()=>save(true);
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  const v=checkFile(JSON.parse(await f.text()),audio);
  interrupt();preset=v.preset;settings=v.settings;muted=v.muted;slow=v.slow;
  options=v.options;guides=v.guides;audio.configure(v.sound);sound.sync();
  if(v.recent)recent=v.recent;
  camera(v.view);change(v.recent?.scene??v.scene);sync();update();tell(v.recent?'已载入参数和手势':'已载入手感参数',1250)
 }catch{tell('文件无效，保留原设置',2200)}
 e.target.value=''
};
$('log').onclick=()=>{
 const tx={pick:'拿起',drop:'放下',rest:'停稳',hit:'触碰',undo:'撤销',snap:'吸附',cancel:'取消',slide:'滑动',squeeze:'挤压'};
 $('rows').replaceChildren();
 for(const r of log.slice(-80).reverse()){
  const el=document.createElement('div');
  el.textContent=(r.preview?'试听 · ':'')+(tx[r.event]||r.event)+'　'+(r.pairName||r.id||'')+(r.suppressed?' · '+r.suppressed:'');
  const time=document.createElement('time');time.textContent='帧 '+r.frame+'　'+(r.gain?r.gain.toFixed(3):'—');el.prepend(time);$('rows').append(el)
 }
 if(!log.length)$('rows').textContent='先去桌上拿起一件物品吧。';
 $('journal').showModal()
};
$('dismiss').onclick=()=>$('journal').close();
function tick(t){
 now=t;if(transient&&now>transient)hint();
 if(playing)replay();input.tick(t);
 if(playing||desk.hand||now<wake||now-then>85){
  if(landing.drop&&landing.id&&(now-landing.at)*landing.speed>=landing.settle*.65){
   const {landed,force,changed}=landing.drop;
   note('drop',landed,force,{changed,mode:'lift',contactMs:Math.round(now-landing.at)});
   landing.drop=null
  }
  stage.render(now,items(),desk.hand,settings,landing,playing?.speed||1);
  frame++;then=now
 }
 requestAnimationFrame(tick)
}
tab('feelTab');sync();change('mix');tick(performance.now());
window.lab={xy:stage.xy,read:()=>structuredClone({version,items:items(),committed:desk.committed,scene,dragging:!!desk.hand,playing:!!playing,steps:desk.history.length,settings,log,preset,muted,frame,guides:desk.hand?.view.guides||[],contacts:desk.hand?.view.contacts||[],mode:desk.hand?.mode,valid:desk.hand?.view.valid,hover:desk.hand?.view.hover,carried:desk.hand?.view.carried,lines:lines(),view:stage.getCamera(),options,sound:audio.read()})};
