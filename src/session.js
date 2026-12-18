// A scene owns its geometry, solver and goal. The session owns gestures,
// undo and confirmation. Scene data consists of flat piece records keyed
// by a stable id. Frozen commits can be shared with history and animation.
const snapshot=items=>Object.freeze(items.map(a=>Object.freeze({...a})));
const changed=(a,b)=>a.length!==b.length||a.some((p,i)=>{
  const q=b[i];
  return p.id!==q.id||p.zone!==q.zone||p.support!==q.support||!!p.parked!==!!q.parked||
    ['x','y','z','angle'].some(k=>Math.abs((p[k]??0)-(q[k]??0))>1e-6);
});

export class PlaySession{
  #scene;
  #initial;
  #committed;
  #history=[];
  #hand=null;
  #phase='edit';
  #saved=null;
  #draft=null;
  #baseline=null;

  constructor(scene){
    this.#scene=scene;
    this.#initial=this.#capture(scene.validate(scene.make()));
    this.#committed=this.#initial;
  }
  // A scene can associate validation data with the immutable pose. Undo and
  // restoration reuse that same pose, even after the live settings change.
  #capture(items,record){
    const pose=snapshot(items);
    this.#scene.trackSnapshot?.(pose,record);
    return pose;
  }
  get items(){return this.#hand?.view.items??this.#committed}
  get committed(){return this.#committed}
  get hand(){return this.#hand}
  get steps(){return this.#history.length}
  get phase(){return this.#phase}
  get saved(){return this.#saved}
  get draft(){return this.#draft}
  get goal(){return this.#scene.evaluate(this.items)}
  get dirty(){return changed(this.items,this.#baseline??this.#initial)}
  get canReset(){return this.#phase==='edit'&&!this.#hand&&changed(this.#committed,this.#initial)}

  begin(id,x,y,options){
    if(this.#phase!=='edit'||this.#hand||!Number.isFinite(x)||!Number.isFinite(y))return false;
    const source=this.#committed.find(a=>a.id===id);
    if(!source)return false;
    const point={x,y},engine=this.#scene.drag(this.#committed,id,point,options);
    if(!engine)return false;
    const view=engine.move(source.x,source.y);
    this.#hand={id,source,point,engine,ox:x-source.x,oy:y-source.y,view};
    return true;
  }

  // Optional solver capability. Stay in the same capture and undo transaction.
  lift(){
    const h=this.#hand;
    if(!h||!h.engine.lift)return null;
    const next=h.engine.lift();
    if(!next)return null;
    return h.view=next;
  }

  move(x,y){
    const h=this.#hand;
    if(!h)return null;
    if(!Number.isFinite(x)||!Number.isFinite(y)){this.cancel();return null}
    h.point={x,y};
    return h.view=h.engine.move(x-h.ox,y-h.oy);
  }

  // The input layer decides whether release was on the stage. Pushing
  // past a physical stop within the stage is still a legitimate action.
  end(accept=true){
    const h=this.#hand;this.#hand=null;
    if(!accept||!h?.view.valid)return false;
    return this.apply(h.view.items);
  }
  // Each settled cascade or direct manipulation becomes one undo entry.
  apply(items){
    if(this.#hand||this.#phase!=='edit')return false;
    let next;
    try{next=this.#scene.validate(items)}
    catch{return false}
    if(!changed(next,this.#committed))return false;
    this.#history.push(this.#committed);
    this.#committed=this.#capture(next);
    return true;
  }

  cancel(){
    if(!this.#hand)return false;
    this.#hand=null;
    return true;
  }
  undo(){
    if(this.#phase!=='edit'||this.#hand||!this.steps)return false;
    this.#committed=this.#history.pop();
    return true;
  }
  reset(){
    if(this.#phase!=='edit')return false;
    this.cancel();
    this.#committed=this.#initial;
    this.#history.length=0;
    return true;
  }
  watch(){
    if(this.#phase==='watch'||this.#hand||!(this.goal.viewable??this.goal.ready))return false;
    this.#phase='watch';
    return true;
  }
  review(){
    if(this.#phase!=='watch')return false;
    this.#phase='review';
    return true;
  }
  edit(){
    if(this.#phase!=='review'&&this.#phase!=='saved')return false;
    this.#phase='edit';
    return true;
  }

  #confirm(items){
    this.#saved=items;
    this.#baseline=items;
    this.#committed=items;
    this.#phase='saved';
    this.#history.length=0;
    return true;
  }
  save(){
    if(this.#hand||!['edit','review'].includes(this.#phase)||!this.goal.ready)return false;
    this.#draft=null;
    return this.#confirm(this.#committed);
  }
  // A bookmark records progress without promoting it to a finished work.
  bookmark(){
    if(this.#hand||!['edit','review'].includes(this.#phase)||!this.goal.viewable)return false;
    this.#draft=this.#baseline=this.#committed;
    return true;
  }
  restoreDraft(){
    if(!this.#draft)return false;
    this.cancel();this.#committed=this.#baseline=this.#draft;
    this.#phase='edit';this.#history.length=0;
    return true;
  }
  // A recovered copy is an independent editing baseline. Opening it
  // counts no gesture, starts fresh history and leaves both slots intact.
  // Callers offer this on the home screen only.
  openCopy(items){
    if(this.#hand||this.#phase==='watch')return false;
    try{
      const layout=this.#scene.reopen?.(items,false)??this.#scene.validate(items);
      if(!this.#scene.evaluate(layout).viewable)return false;
      this.#committed=this.#baseline=this.#capture(layout,items);
      this.#phase='edit';this.#history.length=0;
      return true;
    }catch{return false}
  }
  loadDraft(items){
    if(!this.openCopy(items))return false;
    this.#draft=this.#committed;
    return true;
  }
  restoreSaved(){
    if(!this.#saved)return false;
    this.cancel();
    return this.#confirm(this.#saved);
  }
  loadSaved(items){
    if(this.#hand||this.#phase==='watch')return false;
    try{
      const archive=this.#scene.reopen?.(items,true);
      const layout=archive??this.#scene.validate(items);
      if(!archive&&!this.#scene.evaluate(layout).ready)return false;
      return this.#confirm(this.#capture(layout,items));
    }catch{return false}
  }
}
