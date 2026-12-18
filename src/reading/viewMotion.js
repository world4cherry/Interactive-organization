import {clamp} from '../shelf/projection.js';
import {mix,smooth} from './viewCamera.js';

const same=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z&&a.angle===b.angle;
const table=b=>b.zone==='desk'||b.y>500;

// A direct command has no pointer path. Pull the book out in front of the
// rack before turning it, reversing the same arc when returning it.
function transfer(from,to,time){
 const forward=table(to);
 const a=forward?from:to,b=forward?to:from,t=forward?time:1-time;
 const turn=smooth((t-.37)/.52);
 return {...to,
  x:mix(a.x,b.x,smooth((t-.30)/.70)),
  y:mix(a.y,b.y,smooth(t*1.25)),
  angle:mix(a.angle,b.angle,turn),
  z:mix(a.z,b.z,smooth((t-.40)/.60))+92*Math.sin(Math.PI*t)};
}

export function movingBooks(){
 const poses=new Map(),animations=new Map(),dropped=new Map();
 return (now,items,fx={})=>{
  const hand=fx.gesture?.kind==='carry'?fx.gesture:null;
  return items.map(item=>{
   const id=item.id,gripped=!fx.physics&&hand?.id===id;
   const target=gripped?{...item,...hand}:item;
   const previous=poses.get(id)??item;
   const dropping=fx.drop?.id===id&&fx.drop.at!==dropped.get(id);
   if(dropping)dropped.set(id,fx.drop.at);
   let effect=animations.get(id),pose=target;
   if(fx.reduced||fx.physics){
    effect=null;
   }else if(gripped){
    if(!effect?.held||effect.to.angle!==target.angle){
     effect={from:previous,to:target,at:now,held:true};
    }
    const t=smooth((now-effect.at)/125);
    // Follow lateral and depth movement immediately, softening only the
    // change in attitude and the initial lift away from the resting plane.
    pose={...target,angle:mix(effect.from.angle,target.angle,t),
     y:mix(effect.from.y,target.y,t),z:mix(effect.from.z,target.z,t)};
   }else{
    if(dropping){
     const cross=table(previous)!==table(target);
     effect={from:previous,to:target,at:fx.drop.at,cross,held:false};
    }
    if(effect?.held||effect&&!same(effect.to,target))effect=null;
    if(effect){
     const t=clamp((now-effect.at)/(effect.cross?285:125));
     const u=smooth(t);
     const {from}=effect;
     if(t>=1)effect=null;
     else pose=effect.cross?transfer(from,target,t):{...target,
      x:mix(from.x,target.x,u),y:mix(from.y,target.y,u),
      angle:mix(from.angle,target.angle,u),z:mix(from.z,target.z,u)};
    }
   }
   if(effect)animations.set(id,effect);else animations.delete(id);
   poses.set(id,{...pose});
   return pose;
  });
 };
}
