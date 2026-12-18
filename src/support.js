// Logical supports are a forest. A carried subtree is translated rigidly.
// Coordinates are scene units; world z=0 is the table, never a camera offset.
const EPS=1e-7;
export const surfaceBounds={left:28,top:26,right:872,bottom:484};
export const rim=12;
export const top=a=>a.z+a.depth;
export const sameLayer=(a,b)=>a.z===undefined||b.z===undefined||
  (top(a)>b.z+EPS&&top(b)>a.z+EPS);
export const siblings=(a,b)=>a.support===b.id||b.support===a.id;
const covers=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2-EPS &&
  Math.abs(a.y-b.y)<(a.h+b.h)/2-EPS;
const overlaps=(a,b)=>sameLayer(a,b)&&covers(a,b);
const inside=(a,b)=>a.x-a.w/2>=b.left-EPS&&a.x+a.w/2<=b.right+EPS&&
  a.y-a.h/2>=b.top-EPS&&a.y+a.h/2<=b.bottom+EPS;
const accepted={tray:['cup','book','case','pencil'],book:['book','pencil'],cloth:['cloth']};
export function canRestOn(a,b){
  return accepted[b.type]?.includes(a.type)===true;
}
export function subtree(items,id){
  const ids=new Set([id]);
  for(const key of ids)for(const item of items){
    if(item.support===key)ids.add(item.id);
  }
  return [...ids];
}
export function rootOf(items,id){
  const seen=new Set();
  while(!seen.has(id)){
    seen.add(id);
    const a=items.find(q=>q.id===id);
    if(!a?.support)return id;
    id=a.support;
  }
  throw Error('支撑关系不能成环');
}
function whyUnstable(a,b){
  if(!canRestOn(a,b))return '这里不能承托这件物品';
  const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
  if(b.type==='tray'){
    return dx+a.w/2<=b.w/2-rim+EPS&&dy+a.h/2<=b.h/2-rim+EPS ?
      '' : '请把物件完整放进托盘内沿';
  }
  // A pencil may extend beyond both ends of the cover. Its centre of mass
  // must still sit safely on the book, not directly on a corner.
  const centre=dx<=.45*b.w+EPS&&dy<=.45*b.h+EPS;
  const w=Math.min(a.w,b.w,(a.w+b.w)/2-dx);
  const h=Math.min(a.h,b.h,(a.h+b.h)/2-dy);
  if(!centre)return '请把重心移到下层物件上';
  if(a.type==='pencil'){
    if(h<a.h*.55-EPS)return '把笔往书里挪一点';
  }else if(w*h<a.w*a.h*.60-EPS)return '下层支撑不足，请往中间挪';
  return '';
}

// Supply the original scene template for user files. Neither dimensions
// nor asset IDs are trusted on import. Exact pose ordering is preserved.
export function validateLayout(items,bounds=surfaceBounds,template=null){
  if(!Array.isArray(items)||!items.length)throw Error('没有可用的物件');
  if(template&&template.length!==items.length)throw Error('场景物件数量不符');
  const byId=new Map();
  for(const a of items){
    if(typeof a?.id!=='string'||!a.id||a.id==='wall'||byId.has(a.id))throw Error('物件编号错误或重复');
    byId.set(a.id,a);
    if(!['book','case','pencil','cup','cloth','tray'].includes(a.type))throw Error('物件种类不支持');
    if(![a.x,a.y,a.z,a.w,a.h,a.depth].every(Number.isFinite)||
       a.w<=0||a.h<=0||a.depth<=0||a.z<0||a.angle!==0)throw Error('物件坐标、朝向或厚度错误');
    if(!inside(a,bounds))throw Error('物件超出桌面边缘');
    if(template){
      const ref=template.find(o=>o.id===a.id);
      if(!ref||['type','w','h','depth','model','index','rail'].some(k=>a[k]!==ref[k]))
        throw Error('物件与当前场景不一致');
    }
  }
  for(const [i,a] of items.entries()){
    if(a.support===null){
      if(Math.abs(a.z)>EPS)throw Error('物件底下没有支撑');
    }else{
      const b=byId.get(a.support);
      if(!b||a===b)throw Error('下层物件无效');
      rootOf(items,a.id);
      if(Math.abs(top(b)-a.z)>EPS)throw Error('物件与下层高度不吻合');
      const why=whyUnstable(a,b);if(why)throw Error(why);
    }
    for(let j=0;j<i;j++)if(overlaps(a,items[j]))throw Error('同一高度的物件相撞了');
  }
  return items;
}

// Descend the whole group from above. The first face met by ANY part of
// the group sets the landing height. An overhanging child cannot tunnel
// through a taller obstacle to seat the base somewhere underneath it.
export function landing(items,id,carried,x,y,bounds,p){
  const all=items.map(a=>({...a})),a=all.find(o=>o.id===id);
  const live=all.filter(o=>carried.includes(o.id)),rest=all.filter(o=>!carried.includes(o.id));
  const dx=x-a.x,dy=y-a.y,oldZ=a.z;
  const hover=rest.reduce((h,b)=>Math.max(h,top(b)),0)+Math.max(0,p.lift??34);
  for(const q of live){
    q.x+=dx;q.y+=dy;q.z-=oldZ;
  }
  a.support=null;
  let base=0;
  for(const q of live)for(const b of rest)if(covers(q,b)){
    base=Math.max(base,top(b)-q.z);
  }
  const choices=rest.filter(b=>covers(a,b)&&Math.abs(top(b)-base)<=EPS);
  const hit=choices.find(b=>!whyUnstable(a,b));
  let reason='';
  if(live.some(q=>!inside(q,bounds)))reason='请把整组物件移回桌面';
  else if(base>EPS&&!hit)reason=choices.length?whyUnstable(a,choices[0]):'上层会碰到其他物件';
  if(hit)a.support=hit.id;
  for(const q of live)q.z+=base;
  return {items:all,valid:!reason,reason,contacts:[],carried,hover,raise:hover-a.z};
}
