import {parseLevel} from '../snow/levels.js';

// One storage entry per draft, so switching templates can't overwrite a design.
// Disabled or full storage degrades to the same UI backed by in-page memory.
const prefix='tidy.snow.workshop.1.', last=prefix+'active';
export function library(){
 const records=new Map();
 let active;
 try{
   for(let i=0;i<localStorage.length;i++){
     const key=localStorage.key(i);
     if(!key.startsWith(prefix+'doc.'))continue;
     try{
       const {level,time}=JSON.parse(localStorage.getItem(key));
       records.set(key,{key,time:Number(time)||0,level:parseLevel(level)});
     }catch{}
   }
   active=localStorage.getItem(last);
 }catch{}
 return {
   current(){return records.get(active)},
   recent(){return Array.from(records.values()).sort((a,b)=>b.time-a.time)},
   save(level){
     if(!active)active=prefix+'doc.'+Date.now()+'.'+Math.random().toString(36).slice(2);
     const record={key:active,time:Date.now(),level};
     records.set(active,record);
     try{
       localStorage.setItem(active,JSON.stringify(record));
       localStorage.setItem(last,active);
       return true;
     }catch{return false}
   },
   open(key){active=key},
   remove(key){
     if(key===active)return false;
     try{localStorage.removeItem(key)}catch{}
     return records.delete(key);
   }
 };
}

export async function importDraft(file){
 if(file.size>65536)throw Error('请选择小于 64 KB 的关卡 JSON 文件');
 let raw;
 try{raw=JSON.parse(await file.text())}catch{throw Error('文件无法读取，请选择关卡 JSON')}
 return parseLevel(raw);
}
export function download(title,data,type){
 const ext=type==='text/html'?'html':'json';
 const name=title.replace(/[<>:"/\\|?*]/g,'_').replace(/[ .]+$/,'')||'小镇';
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'}));
 a.download='冬日音乐盒-'+name+'.'+ext;
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
