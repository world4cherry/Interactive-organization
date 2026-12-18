import {degrees} from '../manipulation/rod.js';
import {BOARD,PREFABS,NAMES,instance} from './spec.js';
import {createPhysics,onTrack} from './physics.js';
import original from './levels/original.json' with {type:'json'};
import aurora from './levels/aurora.json' with {type:'json'};

export const MAX_ITEMS=16, MAX_TITLE=24;
const levelKeys=['version','title','theme','items'];
const pieceKeys=['id','kind','x','y','angle'];
const exactKeys=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const rounded=n=>Math.round(n*10000)/10000||0;
const coord=n=>Number.isFinite(n)&&Math.abs(n)<=100;

// A draft can be incomplete or temporarily overlap. Never import collision
// dimensions, model paths or logic; these belong to the trusted prefab.
export function parseLevel(raw){
  if(!exactKeys(raw,levelKeys)||raw.version!==1)throw Error('关卡格式或版本不支持');
  const title=typeof raw.title==='string'?raw.title.trim():'';
  if(!title||title.length>MAX_TITLE||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(title))
    throw Error('关卡名称需为 1 至 '+MAX_TITLE+' 个可见字符');
  if(!['night','aurora'].includes(raw.theme))throw Error('未知的场景主题');
  if(!Array.isArray(raw.items)||raw.items.length>MAX_ITEMS)
    throw Error('摆件列表最多允许 '+MAX_ITEMS+' 件');
  const ids=new Set();
  const items=Array.from(raw.items,(p,i)=>{
    const label='第 '+(i+1)+' 件摆件';
    if(!exactKeys(p,pieceKeys))throw Error(label+' 的字段不符');
    const {id,kind,x,y,angle}=p;
    if(typeof id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(id)||
      id==='train'||id==='rim'||id in Object.prototype||ids.has(id))
      throw Error(label+' 的编号无效或重复');
    ids.add(id);
    if(typeof kind!=='string'||!Object.hasOwn(PREFABS,kind))throw Error(label+' 的类型未知');
    if(!coord(x)||!coord(y)||!Number.isFinite(angle)||Math.abs(angle)>1e6)
      throw Error(label+' 的位置或角度无效');
    return {id,kind,x:rounded(x),y:rounded(y),angle:rounded(degrees(rounded(angle)))};
  });
  return {version:1,title,theme:raw.theme,items};
}

export const ORIGINAL=parseLevel(original), AURORA=parseLevel(aurora);
export const expandLevel=level=>level.items.map(instance);
export function labels(items){
  const counts=new Map(),names=new Map();
  for(const {id,kind} of items){
    const n=(counts.get(kind)??0)+1;
    counts.set(kind,n);
    names.set(id,NAMES[kind]+(n===1?'':' '+n));
  }
  return names;
}

// Call after loadPhysics(). The editor and player use the same curved
// parked train, rotated footprints, rim tolerance and whole-track goal.
export function inspectLevel(level){
  const items=expandLevel(parseLevel(level));
  const blocked=items.filter(p=>onTrack(p,BOARD)).map(p=>p.id);
  const errors=[],invalid=new Set();
  if(!items.length)return {errors:['请先添加摆件'],blocked,invalid:[]};
  const physics=createPhysics(items,BOARD);
  const names=labels(items);
  const label=p=>names.get(p.id);
  for(const p of items){
    const hit=physics.obstacle(p,items);
    if(!hit)continue;
    const seen=invalid.has(p.id);
    invalid.add(p.id);
    if(hit==='rim')errors.push(label(p)+' 超出台面');
    else if(hit==='train')errors.push(label(p)+' 碰到停靠的列车');
    else{
      if(!seen||!invalid.has(hit))errors.push(label(p)+' 与 '+names.get(hit)+' 重叠');
      invalid.add(hit);
    }
  }
  if(!blocked.length)errors.push('请把至少一件摆件放在铁轨上');
  return {errors,blocked,invalid:[...invalid]};
}
