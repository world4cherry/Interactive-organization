import {rodGrip,anchor,angleStep,slidePath,turnPath} from '../manipulation/rod.js';
import {approach} from '../manipulation/approach.js';
import {inspect,sweep} from './footprint.js';
import {settings} from './settings.js';
import {advance,pencilUnder} from './chain.js';
import {passiveResponse} from './passive.js';
import {supported} from './surface.js';

// PlaySession supplies a desired centre (pickup offset already removed).
// Carried height is presentation only. A lifted pencil can return over the
// table until release. A sliding pencil loses support at the first exit.
export function pencilDrag(items,id,point,intent,params,layout){
 const source=items.find(a=>a.id===id);
 if(!source||source.parked)return null;
 const p=settings(params);
 const response=items.length>1&&p.passive&&p.yawPower?passiveResponse(items,p,layout):null;
 const {hit,side,pivot,beyondSlop,decide}=rodGrip(source,point,intent?.hit,p);
 const start=anchor(source,hit.u,hit.v);
 const probe=(at,travel)=>sweep(at,travel,layout);
 let pose=source,kind='pending',previous=start,block=null,normal=null,pressure=0;
 let state=items,chain=null;

 function view(){
  const lifted=kind==='carry';
  const location=inspect(pose,layout);
  const under=lifted&&!pose.parked&&pencilUnder(state,pose);
  const obstacle=pose.parked?null:lifted?location.blocked||(under?'pencil':null):block;
  const valid=!!pose.parked||location.valid&&!under;
  const impact=response?.impact;
  const grip=anchor(pose,hit.u,hit.v);
  const effect={kind,id,x:pose.x,y:pose.y,z:lifted?p.liftHeight:0,angle:pose.angle,
   hit,grip,heldEnd:side>0?'tip':side<0?'eraser':null,pivot:kind==='turn'?pivot:null,
   blocked:!lifted&&(chain?.blocked??!!obstacle),dropBlocked:lifted&&!valid,
   obstacle,pressure,valid,pressed:!lifted&&location.pressed,
   hits:chain?.hits??chain?.peers??[],
   contact:!!block&&!lifted,pushed:chain?.pushed??[],peers:chain?.peers??(under?[under.id]:[]),
   parked:!!pose.parked,escaped:chain?.escaped??[],limit:chain?.limit??false,
   impact:impact&&!state.some(q=>q.parked&&(q.id===impact.id||q.id===impact.driver))?impact:null};
  const contacts=chain?.contacts??[];
  if(block&&!lifted&&!chain?.contacts){
   const dx=previous.x-grip.x,dy=previous.y-grip.y,n=Math.hypot(dx,dy)||1;
   contacts.push({a:id,b:block,nx:normal?-normal.x:dx/n,ny:normal?-normal.y:dy/n,pressure});
  }
  const reason=valid?undefined:obstacle==='wall'?'请放回桌面内':obstacle==='pencil'?'请避开其他彩铅':'请避开卷笔刀';
  return {items:chain?.items??(pose===source?items:items.map(a=>a.id===id?pose:a)),
   valid,contacts,guides:[],effect,reason};
 }
 function lift(){
  if(kind!=='pending')return null;
  kind='carry';
  return view();
 }
 function move(x,y){
  const dx=x-source.x,dy=y-source.y;
  if(kind==='pending')kind=decide(dx,dy);
  if(kind==='pending')return view();
  if(kind==='carry'){
   pose=dx||dy?{...source,x,y}:source;
   if(layout.surface&&!supported(pose,layout.surface))pose.parked=true;
   return view();
  }
  if(pose.parked){chain={...chain,escaped:[]};return view()}
  const next={x:start.x+dx,y:start.y+dy};
  const path=kind==='turn'?
    turnPath(pose,pivot,angleStep(pivot,previous,next,source.w*.05)*p.gain):
    slidePath(pose,previous,next);
  // Update even at a hard stop so the first reverse sample moves freely.
  previous=next;
  if(path.length>1e-8){
   const free=approach(path,probe,p);
   if(items.length>1||layout.surface){
    chain=advance(state,id,path,kind==='turn',p,layout,free,response);
    state=chain.items;
   }
   const result=chain??free;
   // Pressure can accumulate at a stop. Motion never does: backing away
   // one unit releases both the contact and its pressure immediately.
   pressure=block&&block===result.obstacle&&result.blocked?
    Math.min(1,result.pressure+Math.max(0,pressure-.5)):result.pressure;
   pose=result.pose;block=result.obstacle;normal=result.normal;
  }
  return view();
 }
 function release(last=view()){
  return last.valid?last:{...last,items};
 }
 const commitOutside=layout.surface?view=>view.items.some((q,i)=>q.parked&&!items[i].parked):null;
 return {beyondSlop,move,lift,release,commitOutside};
}
