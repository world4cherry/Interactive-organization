// All distances are scene units except the explicit CSS-pixel hit padding.
export const groups=[
 {id:'grip',label:'抓取',tip:'拖动笔身平移。按住不动，拿起后可越过卷笔刀。',rows:[
 ['slop','微动过滤',3.5,1,10,.5,'格'],['padding','拾取扩区',8,0,20,1,'px'],
 ['hold','长按拿起',180,120,500,10,'ms'],['liftHeight','抬起高度',75,50,110,1,'格']]},
 {id:'turn',label:'旋转',tip:'从笔尖或橡皮端向侧面划弧。顺着笔杆拖，仍可平移。',rows:[
 ['end','单端抓取范围',.2,.1,.32,.01,'%'],['turnStart','起转距离',9,3,24,1,'格'],
 ['ratio','切向优先比',1.25,1,2.4,.05,'×'],['gain','旋转灵敏度',1,.5,1.8,.05,'×']]},
 {id:'contact',label:'碰撞',tip:'推到卷笔刀再回拉。阻力调到零，笔仍会被挡住。',rows:[
 ['resistance','接近阻力',.55,0,1,.01,'%'],['brake','减速距离',18,0,42,1,'格'],
 ['roll','笔杆滚动',.48,0,1,.01,'%'],['volume','接触音量',.55,0,1,.01,'%']]},
 {id:'chain',label:'连推',tip:'上限指带动的邻笔数。法向传力越高，越容易沿笔身抽出。',rows:[
 ['chainResistance','每支附加阻力',.18,0,1,.01,'%'],['turnPush','旋转推力',.65,0,1,.01,'%'],
 ['transfer','法向传力',1,0,1,.01,'%'],['pushLimit','连推上限',4,0,4,1,'支']]},
 {id:'impact',label:'偏转',tip:'拖红笔向下，越靠近黄笔两端，转动越明显。',rows:[
 ['yawPower','偏转强度',.60,0,1,.01,'%'],['yawDead','中心保护',.12,0,.50,.01,'%'],
 ['yawLimit','单次角度上限',12,1,24,1,'°'],['yawChain','多笔传递',0,0,1,.01,'%']]},
 {id:'sheet',label:'压纸',tip:'容差对每支笔分别生效，读数显示压纸最深的一支。',rows:[
 ['tolerance','压纸容差',0,0,8,.1,'格'],['paperW','画纸宽度',300,226,364,2,'格'],
 ['paperH','画纸高度',216,154,272,2,'格'],['lineWidth','轮廓线宽',1.5,1,4,.5,'px']]}
];
export const rows=groups.flatMap(g=>g.rows);
export const defaults=Object.freeze({...Object.fromEntries(rows.map(([k,,v])=>[k,v])),passive:true});
const schemas=new Map([
 ['tidy-drawing-1',groups.filter(g=>!['chain','impact'].includes(g.id)).flatMap(g=>g.rows)],
 ['tidy-drawing-2',groups.filter(g=>g.id!=='impact').flatMap(g=>g.rows)],
 ['tidy-drawing-3',rows]
]);
export function parsePreset(d){
 const required=schemas.get(d?.format);
 if(!required||!required.every(([k])=>Number.isFinite(d.params?.[k]))||
    (required===rows&&typeof d.params.passive!=='boolean')||
    ![45,69,90].includes(d.elevation)||typeof d.debug!=='boolean'||typeof d.muted!=='boolean')
  throw Error('未知的画桌参数格式');
 const values=Object.fromEntries(required.map(([k])=>[k,d.params[k]]));
 return {params:settings({...values,passive:required===rows&&d.params.passive}),
  display:{debug:d.debug,muted:d.muted,elevation:d.elevation}};
}
export function settings(data,prior=defaults){
 const out={...prior};
 if(typeof data?.passive==='boolean')out.passive=data.passive;
 for(const [k,,,lo,hi,step] of rows){
  const x=data?.[k];if(!Number.isFinite(x))continue;
  out[k]=Number((lo+Math.round((Math.max(lo,Math.min(hi,x))-lo)/step)*step).toFixed(4));
 }
 return out;
}
export function format(v,unit,step){
 if(unit==='°')return v+'°';
 return unit==='%'?Math.round(v*100)+'%':v.toFixed(step>=1?0:step>=.1?1:2)+' '+unit;
}
