import {degrees,angleStep} from '../manipulation/rod.js';
import {createPhysics,loadPhysics,onTrack} from './physics.js';
import {BOARD} from './spec.js';
import {ORIGINAL,parseLevel,expandLevel,inspectLevel} from './levels.js';

const version=1;
const baseline=JSON.stringify(ORIGINAL);

export async function createScene(level=ORIGINAL){
  const draft=parseLevel(level);
  await loadPhysics();
  const {errors}=inspectLevel(draft);
  if(errors.length)throw Error(errors[0]);
  // A bounded canonical key keeps a modified layout separate even if it
  // has exactly the same title and object ids. Preserve the v1 original.
  const content=JSON.stringify(draft);
  const id=content===baseline?'snow':'snow:'+content;
  const toys=expandLevel(draft);
  const physics=createPhysics(toys,BOARD);
  const make=()=>toys.map(p=>({...p}));
  const goals=new WeakMap();
  function validate(items){
    if(!Array.isArray(items)||items.length!==toys.length)throw Error('摆件数量不符');
    const poses=toys.map((base,i)=>{
      const p=items[i];
      if(!p||p.id!==base.id||![p.x,p.y,p.angle].every(Number.isFinite)||
        ['kind','w','h','z','depth','shape','type'].some(k=>p[k]!==base[k]))throw Error('无效的摆件姿态');
      return {...base,x:p.x,y:p.y,angle:degrees(p.angle)};
    });
    if(poses.some(p=>physics.obstacle(p,poses)))throw Error('摆件重叠、越界或挡住列车');
    return poses;
  }
  function evaluate(items){
    if(goals.has(items))return goals.get(items);
    let valid=true;
    try{validate(items)}catch{valid=false}
    const blocked=Array.isArray(items)?items.filter(p=>p&&onTrack(p,BOARD)):[];
    const ready=valid&&!blocked.length;
    const result={ready,viewable:ready,valid,blocked,focus:blocked[0]?.id??null};
    if(Object.isFrozen(items)&&Array.isArray(items)&&items.every(Object.isFrozen))goals.set(items,result);
    return result;
  }
  function archive(items){
    return {scene:id,version,items:validate(items).map(({id,x,y,angle})=>({id,x,y,angle}))};
  }
  function reopen(data,completed=false){
    if(data?.scene!==id||data.version!==version||!Array.isArray(data.items)||data.items.length!==toys.length)
      throw Error('关卡记录不符');
    const poses=validate(toys.map((p,i)=>{
      const q=data.items[i];
      if(q?.id!==p.id||Object.keys(q).length!==4)throw Error('摆件记录不符');
      return {...p,x:q.x,y:q.y,angle:q.angle};
    }));
    if(completed&&!evaluate(poses).ready)throw Error('轨道尚未畅通');
    return poses;
  }
  function rotate(items,id,delta){
    const index=items.findIndex(p=>p.id===id);
    if(index<0||!Number.isFinite(delta))return null;
    const result=physics.turn(items,index,delta%360);
    return Math.abs(degrees(result.items[index].angle-items[index].angle))<1e-5?null:result.items;
  }

  function drag(items,id,point,{mode='push'}={}){
    const i=items.findIndex(p=>p.id===id);
    if(i<0)return null;
    const source=items[i];
    let kind=mode==='turn'?'turn':'push',started=false;
    let state=items,previous=point;
    function view({obstacle=null,peers=[],pushed=[]}={}){
      const pose=state[i],blocked=!!obstacle,dropBlocked=kind==='carry'&&blocked;
      const valid=!dropBlocked;
      return {items:state,valid,contacts:[],guides:[],
        effect:{id,kind,blocked,dropBlocked,valid,obstacle,peers,pushed,
          x:pose.x,y:pose.y,angle:pose.angle}};
    }
    function lift(){
      if(started||kind==='carry')return null;
      kind='carry';
      return view();
    }
    function move(x,y){
      if(kind==='carry'){
        const pose={...source,x,y};
        state=items.slice();state[i]=pose;
        return view({obstacle:physics.obstacle(pose,items)});
      }
      const cursor={x:x-source.x+point.x,y:y-source.y+point.y};
      const dx=cursor.x-previous.x,dy=cursor.y-previous.y;
      if(Math.hypot(dx,dy)<1e-8)return view();
      started=true;
      const result=kind==='turn'
        ?physics.turn(state,i,angleStep(source,previous,cursor,source.w*.05)*180/Math.PI)
        :physics.push(state,i,dx,dy);
      previous=cursor;
      state=result.items;
      return view(result);
    }
    return {move,lift};
  }
  return {id,make,validate,evaluate,archive,reopen,rotate,drag};
}
