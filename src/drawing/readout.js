const $=id=>document.getElementById(id);
const paint={coral:'#e95042',gold:'#eca720',blue:'#337ddf',sage:'#51a886',lilac:'#946ac9'};
function mode(f){
 if(!f)return '待操作';
 if(f.parked)return f.kind==='carry'?'松手滑落':'已滑落';
 if(f.dropBlocked)return '不能放下';
 if(f.blocked){
  if(f.limit)return '达到上限';
  return {wall:'抵住桌沿',block:'抵住刀座',pencil:'抵住邻笔'}[f.obstacle]??'遇阻';
 }
 if(f.pushed?.length)return (f.kind==='turn'?'拨动 ':'连推 ')+(1+f.pushed.length)+' 支';
 return {pending:'已抓住',turn:'旋转',push:'推移',carry:'拿起'}[f.kind];
}
export function readout(items,active,v,f){
 const count=v.coveredIds.length;
 const covered=items.length===1?'压纸中':count+' 支压纸';
 const label=!v.valid?'落点被挡':f?.parked&&f.kind==='carry'?'松手将滑落':
     v.parked.length&&!count?'待拾回 '+v.parked.length+' 支':f?.kind==='carry'?(v.covered?'落下后'+covered:'可以放下'):
     v.covered?covered:v.pressed?'容差内':'纸面已腾空';
 $('state').classList.toggle('ok',v.ready);
 const text=$('state').querySelector('strong');
 if(text.textContent!==label)text.textContent=label;
 const swatches=$('swatches');
 const dots=items.length>1&&v.valid?items.filter(q=>v.coveredIds.includes(q.id)).map(q=>paint[q.model]):[];
 if(swatches.dataset.colors!==dots.join()){
  swatches.dataset.colors=dots.join();
  swatches.replaceChildren(...dots.map(c=>{const b=document.createElement('b');b.style.background=c;return b}));
 }
 $('mode').textContent=mode(f);
 $('angle').textContent=+active.angle.toFixed(1)+'°';
 $('pressure').textContent=Math.round((f?.pressure??0)*100)+'%';
 $('overlap').textContent=(v.overlap>1e-5&&v.overlap<.05?'<0.1':+v.overlap.toFixed(1))+' 格';
 tray(items.filter(q=>q.parked&&!(q.id===f?.id&&f.kind==='carry')),!!f);
}

const names={coral:'红',gold:'黄',blue:'蓝',sage:'绿',lilac:'紫'};
export function tray(stored,busy){
 const tray=$('tray'),list=$('returns');
 const ids=stored.map(q=>q.id).join();
 tray.hidden=!stored.length;
 if(list.dataset.ids!==ids){
  list.dataset.ids=ids;
  list.replaceChildren(...stored.map(q=>{
   const b=document.createElement('button');
   b.dataset.retrieve=q.id;
   b.title='拾回'+names[q.model]+'笔';b.setAttribute('aria-label',b.title);
   b.style.setProperty('--paint',paint[q.model]);
   b.innerHTML='<i></i>';
   return b;
  }));
 }
 for(const b of list.children)b.disabled=busy;
}
