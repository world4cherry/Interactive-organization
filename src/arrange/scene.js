import {createReading} from '../reading/rules.js';
import {arrangeDrag} from './actions.js';
import {judgeOrder,orderSettings} from './order.js';

// The solver validates a layout once at commit. Changing e.g. friction only
// affects the next motion, while the visual standards apply immediately.
const equilibrium=new WeakMap();
const physics=({gravity,friction,damping})=>({gravity,friction,damping});
export function archive(items,settings){
 const settled=equilibrium.get(items)??physics(settings);
 return {items,criteria:{...settled,...orderSettings(settings)}};
}
function reopen(data,completed){
 if(!data?.criteria)return undefined;
 const savedScene=createReading(data.criteria);
 const items=savedScene.validate(data.items);
 if(completed&&(!savedScene.evaluate(items).ready||!judgeOrder(items,data.criteria).tidy))
  throw Error('存档未满足收好条件');
 return items;
}

export function arrangement(settings){
 const scene=createReading(settings);
 return {...scene,archive:items=>archive(items,settings),reopen,
  trackSnapshot(items,record){
   equilibrium.set(items,physics(record?.criteria??settings));
  },
  drag:(items,id,point,intent)=>arrangeDrag(items,id,point,intent,{...settings}),
  evaluate(items){
   const base=scene.evaluate(items);
   if(!base.valid)return {...base,viewable:false,issues:[],groups:[]};
   const order=judgeOrder(items,settings);
   return {...order,valid:true,viewable:true,ready:base.ready&&order.tidy,focus:order.focus??base.focus};
  }
 };
}
