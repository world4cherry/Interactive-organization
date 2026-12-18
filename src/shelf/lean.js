import {clamp} from './projection.js';

export const defaultLean=Object.freeze({enabled:true,angle:7,gap:40,delay:250});
export const radians=Math.PI/180;
export function leanSettings(values={},base=defaultLean){
 const value=(key,lo,hi)=>Number.isFinite(values[key])?clamp(values[key],lo,hi):base[key];
 return {enabled:typeof values.enabled==='boolean'?values.enabled:base.enabled,
  angle:value('angle',0,12),gap:value('gap',4,160),delay:value('delay',0,1200)};
}

// The foot nearest the opening remains planted while the opposite corner lifts.
export function footPivot(width,angle){
 const foot=Math.sign(angle)*width/2;
 return {x:foot*(1-Math.cos(angle)),z:foot*Math.sin(angle)};
}
const gap=(a,b)=>Math.max(0,b.x-a.x-(a.w+b.w)/2);

// Positive angles lean to the right. The visual row can contain an opening
// while a book is in the hand. Carried and parked books are excluded.
export function leanController(){
 let settings={...defaultLean},angles={};
 const states=new Map();
 function setLean(values){settings=leanSettings(values,settings);return {...settings}}
 const readLean=()=>({...angles});
 function sample(now,items,{held,gesture,reduced=false}={}){
  const inserting=gesture?.kind==='insert';
  const carry=inserting||gesture?.kind==='carry'?gesture.id:null;
  const row=items.filter(b=>!b.parked&&b.id!==carry).sort((a,b)=>a.x-b.x);
  const spaces=row.slice(1).map((b,i)=>gap(row[i],b));
  const release=inserting?clamp(1-gesture.progress*1.18):1;
  const next=Object.fromEntries(items.map(b=>[b.id,0]));
  for(const b of items)if(b.parked||b.id===carry)states.delete(b.id);
  const limits=spaces.map((s,i)=>Math.max(0,s-2)*(inserting&&i+1===gesture.slot?release:1));
  row.forEach((b,i)=>{
   const left=spaces[i-1]??0,right=spaces[i]??0;
   let side=Math.max(left,right)>=settings.gap?Math.sign(right-left):0;
   if(!settings.enabled||held===b.id||!settings.angle)side=0;
   const state=states.get(b.id)??{side:0,at:now,previous:now};
   if(side!==state.side){state.at=now;state.side=side}
   const near=inserting&&((i===gesture.slot&&side<0)||(i+1===gesture.slot&&side>0));
   const wanted=side*settings.angle*(near?release:1);
   // Delay only the fall into a newly opened space. Restoring a book to
   // upright, tightening the row or changing the live angle is immediate.
   const wait=now-state.at<settings.delay;
   const target=wait?0:wanted;
   const old=angles[b.id]??0;
   const rate=1-Math.exp(-Math.max(0,now-state.previous)/(Math.abs(old)>Math.abs(target)?40:94));
   const value=reduced||!settings.enabled||!settings.angle?target:old+(target-old)*rate;
   next[b.id]=clamp(Math.abs(value-target)<.015?target:value,-settings.angle,settings.angle);
   state.previous=now;states.set(b.id,state);
  });
  // Enforce the actual available width every frame, also on skipped frames
  // and abrupt reversals. Reserve two scene units for the rounded bindings.
  for(let i=0;i<limits.length;i++){
   const a=row[i],b=row[i+1];
   const da=a.depth*Math.sin(Math.max(0,next[a.id])*radians);
   const db=b.depth*Math.sin(Math.max(0,-next[b.id])*radians);
   if(da+db<=limits[i])continue;
   const k=limits[i]/(da+db);
   if(da)next[a.id]=Math.asin(da*k/a.depth)/radians;
   if(db)next[b.id]=-Math.asin(db*k/b.depth)/radians;
  }
  angles=next;
  return readLean();
 }
 return {sample,setLean,readLean};
}
