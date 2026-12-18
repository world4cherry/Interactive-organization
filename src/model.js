import {createDrag} from './motion.js';
export {surfaceBounds as bounds,validateLayout} from './support.js';
import {surfaceBounds as bounds} from './support.js';
export const version='M1.1.0';
export const controls={
 snap:['吸附距离',0,28,1,'格'],release:['脱离距离',1,50,1,'格'],pad:['抓取容错',0,24,1,'px'],
 lift:['拿起高度',0,68,1,'格'],settle:['回弹时长',70,550,10,'ms'],soft:['软垫形变',0,100,1,'%'],volume:['音量',0,100,1,'%']
};
export const presets={
 A:{snap:7,release:13,pad:8,lift:34,settle:170,soft:54,volume:55,align:true,even:true},
 B:{snap:15,release:25,pad:12,lift:23,settle:320,soft:84,volume:55,align:true,even:true}
};
export function validated(v){
 if(!v||typeof v!=='object')throw Error('请选择本试验台导出的参数文件');
 const data={};
 for(const [k,[name,min,max,step]] of Object.entries(controls)){
  if(!Number.isFinite(v[k])||v[k]<min||v[k]>max||(v[k]-min)%step)throw Error('请检查'+name+'的范围');
  data[k]=v[k];
 }
 for(const key of ['align','even']){
  if(typeof v[key]!=='boolean')throw Error('请检查辅助设置');
  data[key]=v[key];
 }
 if(v.snap>=v.release)throw Error('脱离距离必须大于吸附距离');
 return data
}
const obj=(type,i,x,y,w,h,rail=false,model)=>({
 type,id:type+i,x,y,w,h,rail,...(model?{model}:{}),index:i,z:0,angle:0,support:null,
 depth:{book:50,case:50,cup:Math.round(w*.456),cloth:Math.round(w*.31),pencil:h,tray:14}[type]
});
const books=['daisy','fruit','planet','boat','moon','cat'];
const row=(type)=>[130,280,500,650].map((x,i)=>obj(type,i,x,270,90,type==='book'?[238,260,224,247][i]:225,type==='case',books[i]));
const pencils=(x,y,w,h)=>['coral','gold','blue'].map((m,i)=>obj('pencil',i,x+[0,45,21][i],y+i*(h+13),w,h,false,m));
export const scenes={
 mix:{name:'全桌',hint:'拖一件喜欢的物品，试试推挤和靠拢',make:()=>[
 ...[97,217,317,425,532].map((x,i)=>obj('book',i,x,146,85,[187,208,190,195,182][i],false,books[i])),
 obj('cloth',0,729,148,208,175),...pencils(212,312,296,40),obj('cup',0,521,387,164,142),obj('cup',1,747,366,164,142)]},
 books:{name:'书册',hint:'推齐书的上沿，或拿起一本叠到另一本上',make:()=>row('book')},
 cases:{name:'笔盒',hint:'把第三个笔盒拖到两侧正中，或切换到交换',make:()=>row('case')},
 pens:{name:'彩铅',hint:'让笔尖对齐，再拉开一点试试',make:()=>pencils(365,172,419,63)},
 glass:{name:'玻璃杯',hint:'轻碰和快碰各试一次，听听杯沿的声音',make:()=>[165,430,705].map((x,i)=>obj('cup',i,x,272,186,161))},
 cloth:{name:'软垫',hint:'按住一角，推向另一只靠垫或桌沿',make:()=>[206,607].map((x,i)=>obj('cloth',i,x,266,253,216))},
 tray:{name:'托盘',hint:'把第二只杯子拿进托盘，再推托盘试试',make:()=>[
  obj('tray',0,241,254,380,290),
  {...obj('cup',0,150,222,146,123),z:14,support:'tray0'},
  obj('cup',1,749,124,146,123),obj('book',0,565,340,122,194,false,'daisy'),
  obj('pencil',0,742,349,212,32,false,'coral')]},
 stack:{name:'叠书',hint:'把大小书叠起来，再放一支笔，试试从底下推动',make:()=>[
  obj('book',0,193,237,235,288,false,'daisy'),obj('book',1,426,187,175,243,false,'fruit'),
  obj('book',2,627,187,146,217,false,'planet'),obj('pencil',0,676,398,272,38,false,'coral')]}
};
export const clone=ps=>ps.map(p=>({...p}));
export const different=(a,b)=>a.some((p,i)=>p.support!==b[i].support||
 Math.max(Math.abs(p.x-b[i].x),Math.abs(p.y-b[i].y),Math.abs((p.z??0)-(b[i].z??0)))>1e-6);
export class Desk{
 constructor(items){this.committed=clone(items);this.history=[];this.hand=null}
 get items(){return this.hand?.view.items??this.committed}
 begin(id,x,y,p,mode){
  const source=this.committed.find(v=>v.id===id);
  if(!source||this.hand)return false;
  const engine=createDrag(this.committed,id,bounds,p,mode);
  this.hand={id,source,engine,ox:x-source.x,oy:y-source.y,mode,point:{x,y},view:engine.move(source.x,source.y)};
  return true;
 }
 move(x,y){
  const h=this.hand;
  if(!h)return;
  h.point={x,y};
  h.view=h.engine.move(x-h.ox,y-h.oy);
  return h.view
 }
 end(accept){
  const h=this.hand;this.hand=null;
  if(!h||!accept||!h.view.valid||!different(this.committed,h.view.items))return false;
  this.history.push(this.committed);if(this.history.length>64)this.history.shift();
  this.committed=h.view.items;return true;
 }
 undo(){if(this.hand||!this.history.length)return false;this.committed=this.history.pop();return true}
}
export const contactKey=v=>[v.a,v.b,v.nx,v.ny].join('/');
export function impacts(previous,current){
 const seen=new Set(previous.map(contactKey));
 return current.filter(c=>!seen.has(contactKey(c)))
}
export const demoPaths={
 slow:[[0,0],[180,0],[1970,735],[2230,735],[2610,646],[2830,646]],
 fast:[[0,0],[170,0],[568,735],[1150,735],[1430,646],[1700,646]],
 place:[[0,0],[180,0],[700,73],[830,73]],
 spacing:[[0,0],[250,0],[790,-32],[1260,-32],[1700,-64],[1970,-64]]
};
export function script(scene,kind){
 if(kind==='spacing'&&!['books','cases'].includes(scene))kind='slow';const start=scenes[scene].make();
 const index=kind==='spacing'?2:0;
 const obj=start[index];
 const pts=demoPaths[kind].map(([t,d])=>({t,x:obj.x+d,y:obj.y}));
 return {scene,start,id:obj.id,mode:'push',points:pts,kind};
}



