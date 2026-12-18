import {BOARD,instance,RADIUS} from '../snow/spec.js';
import {MAX_ITEMS,expandLevel} from '../snow/levels.js';
import {createPhysics} from '../snow/physics.js';

export function position(x,y){
 const k=Math.min(1,RADIUS/(Math.hypot(x,y)||1));
 return {x:Math.round(x*k*100)/100,y:Math.round(y*k*100)/100};
}
export function makePiece(level,kind,angle=0){
 if(level.items.length>=MAX_ITEMS)throw Error('最多可放 '+MAX_ITEMS+' 件摆件');
 let id=kind,n=1;
 while(level.items.some(p=>p.id===id))id=kind+(++n);
 return {id,kind,angle,x:0,y:0};
}

// Palette clicks prefer free starting poses. An explicit drag always honours
// the author, including overlaps, so they can correct them in the inspector.
export function findSpace(level,piece,near){
 const others=expandLevel(level),p=instance(piece);
 const physics=createPhysics([...others,p],BOARD);
 const spots=[];
 for(let r=0;r<6;r+=.42){
   const n=Math.max(1,Math.ceil(r*15));
   for(let i=0;i<n;i++){
     const a=i*2*Math.PI/n;
     const at=position(r*Math.cos(a),r*Math.sin(a));
     const cost=near?Math.hypot(at.x-near.x,at.y-near.y):Math.abs(r-BOARD.track);
     spots.push({...at,cost});
   }
 }
 spots.sort((a,b)=>a.cost-b.cost);
 for(const {x,y} of spots)if(!physics.obstacle({...p,x,y},others))return {...piece,x,y};
 throw Error('找不到空位，请挪开一些摆件，或从摆件库手动拖入');
}
