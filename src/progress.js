// One sessionStorage write publishes both slots. A failed write leaves the
// last readable pair intact. Retry uses the requested snapshots, never the
// player's later edits. Only scenes with bookmarks opt in to this format.
export function createProgress({scene,session,key,blind=false}){
 let pair={version:2,saved:null,draft:null};
 let pending=false,recovery=null,fromCopy=false;
 function read(name){
  try{return JSON.parse(sessionStorage.getItem(name))}
  catch{return null}
 }
 function slots(name){
  const raw=read(name);
  // A v2 record supersedes both legacy keys, including a leftover .draft.
  return raw?.version===2?raw:{saved:raw,draft:read(name+'.draft')};
 }
 function load(){
  if(blind)return false;
  const current=slots(key);
  const prior=scene.previous&&slots(scene.previous.key);
  const {saved,draft}=prior&&!current.saved&&!current.draft?prior:current;
  if(saved&&session.loadSaved(saved))pair.saved=saved;
  if(draft&&session.loadDraft(draft))pair.draft=draft;
  if(prior?.saved){
   try{recovery=scene.previous.recover(prior.saved)}catch{recovery=null}
   if(!pair.saved&&!pair.draft&&recovery&&session.loadDraft(recovery))pair.draft=recovery;
  }
  return !!(pair.saved||pair.draft);
 }
 function canRecover(){
  return !!recovery&&JSON.stringify(recovery)!==JSON.stringify(pair.draft);
 }
 function recover(){
  if(!canRecover()||!session.openCopy(recovery))return false;
  fromCopy=true;
  return true;
 }
 function flush(){
  if(blind||!pending)return;
  try{
   sessionStorage.setItem(key,JSON.stringify(pair));
   pending=false;
  }catch{return}
  // Cleanup is optional. Failure must not undo the successful transaction.
  try{sessionStorage.removeItem(key+'.draft')}catch{}
 }
 function record(completed){
  let data;
  try{
   // Rehearse the actual round trip before replacing even the in-page slot.
   data=JSON.parse(JSON.stringify(scene.archive(session.committed)));
   if(!scene.reopen(data,completed))return 'invalid';
  }catch{return 'invalid'}
  if(!(completed?session.save():session.bookmark()))return 'invalid';
  fromCopy=false;
  if(completed){pair.saved=data;pair.draft=null}
  else pair.draft=data;
  pending=true;
  flush();
  return status();
 }
 function status(){return blind?'blind':pending?'memory':'session'}
 return {load,record,retry:flush,status,canRecover,recover,
  editingCopy:()=>fromCopy,leaveCopy:()=>{fromCopy=false}};
}
