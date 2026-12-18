import {outline} from './footprint.js';
import {anchor} from '../manipulation/rod.js';
import {impactMarkup} from './impactOverlay.js';

export function trace(svg,stage,items,layout,params,goal,fx,debug,impact){
 const p=items.find(q=>q.id===fx?.id)??items[0];
 const rect=stage.rect();
 const pt=(a,z=1.7)=>{const [x,y]=stage.xy(a.x,a.y,z);return [x-rect.left,y-rect.top]};
 let html='';
 const point=(a,z=1.7)=>pt(a,z).map(f=>f.toFixed(2)).join(',');
 function line(points,color,z,dashed=false,fill='none'){
  html+='<polygon points="'+points.map(q=>point(q,z)).join(' ')+'" stroke="'+color+
    '" stroke-width="'+params.lineWidth+'" fill="'+fill+'" stroke-linejoin="round"'+
    (dashed?' stroke-dasharray="5 4"':'')+'/>';
 }
 function box({x,y,w,h},color,level,dashed=true){
  line([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:x+u*w/2,y:y+v*h/2})),color,level,dashed);
 }
 function ring(a,z,r,color){
  const [x,y]=pt(a,z);
  html+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="white" stroke-width="4" fill="none"/>'+
   '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="'+color+'" stroke-width="2" fill="none"/>';
 }
 const sheet=goal.covered?'#cc5320':'#00836a';
 const high=p.h/2+1.25+(fx?.z??0);
 if(debug){
  box(layout.paper,sheet,1.7,false);box(layout.block,'#17474c',0);
  const {x,y,w,h,r}=layout.surface;
  const [l,t]=pt({x:x-w/2,y:y-h/2}),[right,bottom]=pt({x:x+w/2,y:y+h/2});
  html+='<rect x="'+l+'" y="'+t+'" width="'+(right-l)+'" height="'+(bottom-t)+
   '" rx="'+r*(right-l)/w+'" ry="'+r*(bottom-t)/h+'" fill="none" stroke="#695031" stroke-dasharray="5 4"/>';
 }
 for(const item of items){
  if(item.parked)continue;
  const z=item===p?high:item.h/2+1.25;
  const clash=goal.clashes.some(ids=>ids.includes(item.id));
  const moving=fx?.pushed?.includes(item.id);
  const blocked=fx?.blocked&&fx?.peers?.includes(item.id);
  if(debug||moving||blocked||clash){
   const color=clash||blocked?'#c32e24':moving?'#138173':goal.coveredIds.includes(item.id)?'#952640':'#165953';
   line(outline(item),color,z,false,moving?'#12c27818':'none');
  }
  if(debug)for(const u of [params.end,1-params.end]){
   const [x,y]=pt(anchor(item,u,-1),z),[ex,ey]=pt(anchor(item,u,1),z);
   html+='<path d="M'+x+' '+y+'L'+ex+' '+ey+'" stroke="white" stroke-width="2"/>';
  }
 }
 if(fx?.kind==='carry'&&!p.parked){
  const color=goal.valid?'#00886d':'#b62419';
  line(outline(p),color,2,true,color+'44');
 }else if(fx?.blocked&&fx.obstacle==='block'){
  box(layout.block,'#a43319',40,false);
 }
 if(fx?.pivot&&!p.parked)ring(fx.pivot,high,9,'#135951');
  if(fx?.grip&&!p.parked)ring(fx.grip,high,5,fx.blocked||fx.dropBlocked?'#b62419':'#18796e');
 if(impact&&!impact.flat)html+=impactMarkup(stage,items.find(q=>q.id===impact.id),impact,rect.width<600);
 if(svg.innerHTML||html)svg.innerHTML=html;
}
