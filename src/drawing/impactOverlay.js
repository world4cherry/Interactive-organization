const rad=Math.PI/180;
const fixed=n=>Number(n.toFixed(2));
const xy=([x,y])=>fixed(x)+' '+fixed(y);
const offset=([x,y],[u,v],d,side=0)=>[x+d*u-side*v,y+d*v+side*u];
function unit(a,b){
 const x=b[0]-a[0],y=b[1]-a[1],length=Math.hypot(x,y);
 return length>1e-7?[x/length,y/length]:null;
}
function stroke(path,color,width,dash=''){
 const attrs=' d="'+path+'"'+(dash?' stroke-dasharray="'+dash+'"':'');
 return '<path'+attrs+' stroke="#fffbee" stroke-width="'+(width+2.2)+'"/>'+
        '<path'+attrs+' stroke="'+color+'" stroke-width="'+width+'"/>';
}

// All marks are in CSS pixels local to the existing SVG. Never inject a
// supplied string (including the item's id) into the markup.
export function impactMarkup(stage,p,impact,compact=false){
 if(!p||!impact||impact.id!==p.id)return '';
 const {point,force,total,origin,blocked}=impact;
 const {left=0,top=0,width,height}=stage.rect();
 if(![p.x,p.y,p.w,p.h,p.angle,origin?.angle,point?.x,point?.y,force?.x,force?.y,
      total,left,top,width,height].every(Number.isFinite)||p.w<=0||p.h<=0)return '';
 const z=p.h/2+1.25;
 function project(x,y){
  const [u,v]=stage.xy(x,y,z);
  return [u-left,v-top];
 }
 const center=project(p.x,p.y),contact=project(point.x,point.y);
 const push=unit(contact,project(point.x+force.x,point.y+force.y));
 const along=(a,r)=>project(p.x+r*Math.cos(a*rad),p.y+r*Math.sin(a*rad));
 const tip=along(p.angle,p.w/2),axis=unit(center,tip);
 if(!push||!axis||![...center,...contact,...push,...axis].every(Number.isFinite))return '';

 const ink=blocked?'#b73722':'#bd501b',teal='#10665c';
 const r=compact?3.3:4.3,arrow=compact?18:26;
 const head=offset(contact,push,arrow),wing=compact?3:4;
 let forcePath='M'+xy(contact)+' L'+xy(head)+' M'+xy(offset(head,push,-wing*1.65,wing))+
   ' L'+xy(head)+' L'+xy(offset(head,push,-wing*1.65,-wing));
 if(blocked)forcePath+=' M'+xy(offset(head,push,3,wing+1))+' L'+xy(offset(head,push,3,-wing-1));
 const forceMark=stroke(forcePath,ink,compact?1.65:2.15)+
  '<circle cx="'+fixed(contact[0])+'" cy="'+fixed(contact[1])+'" r="'+r+'" fill="'+ink+'" stroke="#fffbee" stroke-width="2"/>';

 // Project the old direction at the *current* centre. Otherwise translation
 // would look like extra turning when the same impact pushes the pencil.
 const radius=Math.hypot(tip[0]-center[0],tip[1]-center[1]);
 const outside=compact?7:11,halfW=compact?26:31,halfH=compact?10:12;
 const inset=compact?48:69;
 const distance=radius+outside+6+Math.abs(axis[0])*halfW+Math.abs(axis[1])*halfH;
 function candidate(side){
  const [x,y]=offset(center,axis,distance*side);
  const bx=Math.max(halfW+3,Math.min(width-halfW-3,x));
  const by=Math.max(inset+halfH,Math.min(height-inset-halfH,y));
  const clearance=Math.hypot(bx-contact[0],by-contact[1]);
  return {side,bx,by,cost:Math.hypot(bx-x,by-y)*4-Math.min(clearance,radius*2)};
 }
 const a=candidate(1),b=candidate(-1);
 const {side,bx,by}=a.cost<=b.cost?a:b;
 const length=side*p.w/2;
 const rim=length*(1+outside/radius);
 const amount=Math.round(Math.abs(total)*10)/10;
 let turn='';
 if(amount>0){
  const arc=['M'+xy(along(origin.angle,rim))];
  // Sample the curve in table space, so a circle foreshortens correctly at
  // 45 degrees. The accumulated angle crosses ±180° without a long detour.
  const steps=Math.min(72,Math.ceil(Math.abs(total)/5));
  for(let i=1;i<steps;i++)arc.push('L'+xy(along(origin.angle+total*i/steps,rim)));
  arc.push('L'+xy(along(p.angle,rim)));
  const old='M'+xy(along(origin.angle,length*.57))+' L'+xy(along(origin.angle,rim));
  const now='M'+xy(along(p.angle,length))+' L'+xy(along(p.angle,rim));
  turn=stroke(old,teal,1.25,'3 4')+stroke(arc.join(' ')+now,teal,1.6);
 }
 const icon=amount>0?
  '<path transform="translate('+(-halfW+11)+' 0) scale('+(total<0?-1:1)+' 1)" '+
  'd="M-2 4 A4.5 4.5 0 1 1 4.4 0 M1.5 -1.6 L4.4 .7 L6.1 -2.6" stroke="'+teal+'" stroke-width="1.55"/>':'';
 const badge='<g transform="translate('+xy([bx,by])+')">'+
  '<rect x="'+(-halfW)+'" y="'+(-halfH)+'" width="'+2*halfW+'" height="'+2*halfH+'" rx="'+halfH+
  '" fill="#fffdf3" stroke="#87b6a5"/>'+icon+
  '<text x="'+(icon?6:0)+'" y="'+(compact?4:4.5)+'" text-anchor="middle" fill="'+teal+
  '" font-size="'+(compact?11:13)+'" font-weight="650">'+amount+'°</text></g>';
 return '<g data-impact="true" pointer-events="none" fill="none" stroke-linejoin="round" stroke-linecap="round">'+
  turn+forceMark+badge+'</g>';
}
