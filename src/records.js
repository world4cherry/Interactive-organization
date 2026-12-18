import {version,scenes,clone,bounds,script,validateLayout,validated} from './model.js';
import {validateLines} from './guides.js';
import {cameraSettings} from './camera.js';

export const newSession=()=>({scheme:'auto',hold:180});
export const moves={mix:['book0','book3'],books:['book0','book2'],tray:['cup1','tray0',326,222],stack:['book2','book0'],cloth:['cloth0','cloth1']};
export function example(scene,kind){
 const start=scenes[scene].make();
 if(kind==='lift'&&moves[scene]){
  const [id,to,x,y]=moves[scene],a=start.find(o=>o.id===id),b=start.find(o=>o.id===to);
  const points=[[0,0],[290,0],[1320,1],[1650,1]].map(([t,r])=>({t,x:a.x+((x??b.x)-a.x)*r,y:a.y+((y??b.y)-a.y)*r}));
  return {scene,id,start,mode:'lift',kind,points,lines:[]};
 }
 const run=script(scene,kind==='lift'?'place':kind);
 if(kind==='place'||kind==='lift'){
  const a=run.start[0],dy=scene==='glass'?66:scene==='books'?64:scene==='mix'?30:scene==='stack'?48:scene==='tray'?46:0;
  const dx=dy?0:scene==='cases'?36:58;
  run.mode='lift';run.points=[[0,0],[300,0],[910,1],[1140,1]].map(([t,r])=>({t,x:a.x+r*dx,y:a.y+r*dy}));
 }
 return run;
}
export function checkGesture(r){
 const valid=Number.isFinite;
 if(!Object.hasOwn(scenes,r.scene)||!['push','lift','swap'].includes(r.mode)||r.mode==='swap'&&r.scene!=='cases'||
   !Array.isArray(r.points)||r.points.length<2||r.points.length>120000||!Array.isArray(r.start))throw Error('手势格式');
 const template=scenes[r.scene].make();
 if(!template.some(o=>o.id===r.id)||r.start.length!==template.length)throw Error('未知物件');
 const start=template.map((o,i)=>{
  const v=r.start[i];
  if(v.id!==o.id)throw Error('物件顺序');
  return {...o,x:v.x,y:v.y,z:v.z,support:v.support};
 });
 validateLayout(start,bounds,template);
 let prior=0,transition=false;
 const points=r.points.map(({x,y,t,turn},i)=>{
  if(!valid(x)||!valid(y)||Math.abs(x)>50000||Math.abs(y)>50000||!valid(t)||t<prior||t>3600000||!i&&t!==0)throw Error('轨迹错误');
  prior=t;
  if(turn){
   if(!i||r.mode!=='lift'||transition)throw Error('切换错误');
   transition=true;
  }
  return {x,y,t,...turn?{turn:true}:{}};
 });
 return {start,scene:r.scene,id:r.id,mode:r.mode,points,lines:validateLines(r.lines)};
}
export function checkFile(data,engine){
 const {preset,options,view,recent,sound}=data;
 if(data.version!==version||!['A','B'].includes(preset)||!Object.hasOwn(scenes,data.scene)||
  !['auto','assist','push','lift'].includes(options.scheme)||!Number.isInteger(options.hold)||options.hold<100||options.hold>500||
  typeof data.muted!=='boolean'||typeof data.slow!=='boolean'||!view||
  Object.entries(cameraSettings(view)).some(([k,v])=>view[k]!==v))throw Error('版本或参数错误');
 const guides=Object.fromEntries(Object.keys(scenes).map(id=>[id,validateLines(data.guides?.[id])]));
 return {preset,settings:validated(data.settings),options:{hold:options.hold,scheme:options.scheme},view:cameraSettings(view),
  muted:data.muted,slow:data.slow,recent:recent?checkGesture(recent):null,guides,sound:engine.validate(sound),scene:data.scene};
}
export function exportData(filename,values){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version,...values},null,2)],{type:'application/json'}));
 a.download='整理小屋-M1.1-'+filename+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2200)
}
