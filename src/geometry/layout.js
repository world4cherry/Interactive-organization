// Oriented measurements in table coordinates. The caller selects the
// sample points (centres, ends or edges), reference axis and tolerances.
const rad=Math.PI/180;
export function axes(angle){
 const x=Math.cos(angle*rad),y=Math.sin(angle*rad);
 return {x,y,along:p=>p.x*x+p.y*y,across:p=>p.y*x-p.x*y};
}
export function span(values){
 return values.length?Math.max(...values)-Math.min(...values):0;
}
export function intervals(items,project){
 const a=items.map(project);
 return a.slice(1).map((v,i)=>v-a[i]);
}

// Connected components, including singletons. Never infer membership
// from the appearance or orientation of the objects.
export function clusters(items,reach){
 const pool=new Set(items),groups=[];
 while(pool.size){
  const group=[pool.values().next().value];
  pool.delete(group[0]);
  for(const q of group)for(const p of pool){
   if(Math.hypot(p.x-q.x,p.y-q.y)<=reach){pool.delete(p);group.push(p)}
  }
  groups.push(group);
 }
 return groups;
}
