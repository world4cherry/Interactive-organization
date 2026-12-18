// Session-only, no browser storage, network, user identifiers or input text.
// A round starts once a task is operable. Reset closes it and starts another.
// All times are relative to the round. Sampling read()/csv() never changes it.
const errors={miss:'空点',blocked:'受阻',rejected:'拒放',outside:'越界'};
const exits={done:'已收好',leave:'主动退出',select:'切换任务',pagehide:'关页中断',discard:'放弃改动',reset:'重置'};
const pauses=new Set(['menu','hidden','transition','blur','pause','dialog']);
const actions=new Set(['start','change','end','cancel','miss','blocked','rejected','outside','undo','reset',
  'goal','ungoal','admire','replay','again','skip','confirm','exit','pause','resume','hint']);
const token=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(x)?x:'';
const coord=x=>Number.isFinite(x)?Math.round(x*100)/100:null;
const ms=x=>Math.round(x);
const yes=b=>b==null?'':b?'是':'否';
const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
const csvFields=[
  ['回合','round'],['任务','scene'],['构建','build'],['开局提示延时秒','hint'],['开局静音',r=>yes(r.muted)],
  ['首个有效改变毫秒','firstActionMs'],['首动物件','firstActionId'],
  ['首次错误毫秒',r=>r.firstError?.activeMs],['首错原因',r=>r.firstError?.reason],
  ['首错逻辑X',r=>r.firstError?.x],['首错逻辑Y',r=>r.firstError?.y],
  ['最长连续停顿毫秒','longestIdleMs'],['停顿前事件','idleAfter'],['停顿后事件','idleUntil'],
  ['停顿开始毫秒','idleStartMs'],['停顿结束毫秒','idleEndMs'],
  ['首次达标毫秒','firstGoalMs'],['达标次数','goalCount'],['确认耗时毫秒','confirmMs'],['确认次数','confirmCount'],
  ['有效操作','changes'],['空点','misses'],['受阻','blocked'],['拒放','rejected'],['越界','outside'],['撤销','undoCount'],
  ['重置','resetCount'],['暂停','pauseCount'],['欣赏','admireCount'],['重播','replayCount'],['跳过','skipCount'],
  ['再摆点击','againCount'],['再摆后实际调整','adjustedAgainCount'],['看过演出后主动再摆',r=>yes(r.voluntaryAgain)],
  ['活跃毫秒','activeMs'],['总毫秒','durationMs'],['退出阶段','exitStage'],['退出原因',r=>exits[r.exitReason]],
  ['事件轨迹（总毫秒与活跃毫秒）',(_,events)=>JSON.stringify(events)]
];
function newRound(number,data){
  return {round:number,scene:token(data.scene)||'S1',build:token(data.build),
    hint:Number.isFinite(data.hint)&&data.hint>=0?data.hint:null,muted:typeof data.muted==='boolean'?data.muted:null,
    firstActionMs:null,firstActionId:null,firstError:null,longestIdleMs:0,idleAfter:null,idleUntil:null,
    idleStartMs:null,idleEndMs:null,firstGoalMs:null,goalCount:0,confirmMs:null,confirmCount:0,
    changes:0,misses:0,blocked:0,rejected:0,outside:0,undoCount:0,resetCount:0,pauseCount:0,
    admireCount:0,replayCount:0,skipCount:0,againCount:0,adjustedAgainCount:0,voluntaryAgain:null,
    activeMs:0,durationMs:0,exitReason:null,exitStage:null};
}
function point(data){
  return {id:token(data.id),x:coord(data.x),y:coord(data.y)};
}
export class Study {
  #rounds=[];
  #events=[];
  #r=null;
  #last=0;
  #since=0;
  #active=0;
  #paused=new Set();
  #hand=null;
  #watch=false;
  #ready=false;
  #adjusting=false;
  #clock;
  constructor(clock=()=>performance.now()){ this.#clock=clock }
  #begin(data,t){
    this.#r=newRound(this.#rounds.length+1,data);
    this.#rounds.push(this.#r);
    this.#last=this.#since=t;
    this.#active=0;
    this.#hand=null;
    this.#watch=this.#ready=this.#adjusting=false;
    if(data.reviewed)this.#r.voluntaryAgain=false;
    this.#record('ready');
    if(data.again)this.mark('again',{},t);
  }
  #record(event,fields={}){
    const {round,durationMs:ms,activeMs}=this.#r;
    this.#events.push({round,event,ms,activeMs,...fields});
  }
  #tick(r,event,t){
    const dt=Math.max(0,t-this.#last);
    const active=this.#active+(this.#paused.size||this.#watch?0:dt);
    r.durationMs=ms(t-this.#since);
    r.activeMs=ms(active);
    // A pause splits two separate periods of inaction. An open drag is
    // active play even if the finger is still, and cannot be an idle gap.
    if(!this.#paused.size&&!this.#watch&&!this.#hand&&ms(dt)>r.longestIdleMs){
      r.longestIdleMs=ms(dt);
      r.idleStartMs=ms(this.#active);
      r.idleEndMs=r.activeMs;
      r.idleAfter=this.#events.at(-1).event;
      r.idleUntil=event;
    }
    return active;
  }
  #finish(reason){
    const r=this.#r;
    r.exitReason=reason;
    r.exitStage=this.#watch?'admire':this.#hand?'drag':this.#ready?'goal':r.changes?'edit':'start';
    this.#record('exit',{reason,stage:r.exitStage});
    this.#r=null;
  }
  mark(event,data={},time=this.#clock()){
    if(!Number.isFinite(time))return;
    const r=this.#r,t=Math.max(this.#last,time);
    if(event==='ready'){
      if(r)this.mark('exit',{reason:'select'},t);
      this.#paused.clear();
      this.#begin(data,t);
      return;
    }
    if(!r||!actions.has(event))return;
    const pause=pauses.has(data.reason)?data.reason:'pause';
    const h=this.#hand;
    // Ignore duplicate callbacks entirely: they must not split an idle gap.
    if((event==='pause'&&this.#paused.has(pause))||(event==='resume'&&!this.#paused.has(pause))||
       (event==='goal'&&this.#ready)||(event==='ungoal'&&!this.#ready)||
       (event==='start'&&(h||this.#watch||this.#paused.size))||
       (event==='change'&&(!h||h.first))||((event==='end'||event==='cancel')&&!h)||
       (event==='blocked'&&h?.blocked)||(event==='rejected'&&(!h||h.rejected))||
       (event==='admire'&&this.#watch))return;
    this.#active=this.#tick(r,event,t);
    this.#last=t;
    let fields={};
    switch(event){
      case 'pause':this.#paused.add(pause);fields.reason=pause;r.pauseCount++;break;
      case 'resume':this.#paused.delete(pause);fields.reason=pause;break;
      case 'start':fields=point(data);this.#hand={id:fields.id};break;
      case 'change':
        fields=point(data);
        h.first={id:fields.id||h.id,activeMs:r.activeMs};break;
      case 'end':{
        const changed=data.changed??!!h.first;
        fields={changed:!!changed,id:h.id};
        // Count the onset of a committed gesture. A rejected preview must
        // not earn a first move or a voluntary rearrangement.
        if(changed){
          if(!r.changes){
            r.firstActionMs=h.first?.activeMs??r.activeMs;
            r.firstActionId=h.first?.id||h.id;
          }
          r.changes++;
          if(this.#adjusting){
            r.adjustedAgainCount++;
            if(r.voluntaryAgain!==null)r.voluntaryAgain=true;
            this.#adjusting=false;
          }
        }
        this.#hand=null;break;
      }
      case 'cancel':this.#hand=null;break;
      case 'miss':case 'blocked':case 'rejected':case 'outside':
        fields={...point(data),reason:errors[event]};
        r.firstError??={event,...fields,activeMs:r.activeMs};
        if(event==='miss')r.misses++;
        if(event==='blocked'){r.blocked++;if(h)h.blocked=true}
        if(event==='rejected'){r.rejected++;h.rejected=true}
        if(event==='outside'){r.outside++;this.#hand=null}
        break;
      case 'undo':r.undoCount++;break;
      case 'goal':this.#ready=true;r.firstGoalMs??=r.activeMs;r.goalCount++;break;
      case 'ungoal':this.#ready=false;break;
      case 'admire':case 'replay':
        this.#watch=true;r.voluntaryAgain??=false;
        if(event==='admire')r.admireCount++;else r.replayCount++;
        break;
      case 'skip':r.skipCount++;break;
      case 'again':
        this.#watch=false;this.#adjusting=true;r.againCount++;break;
      case 'confirm':
        r.confirmCount=1;r.confirmMs=r.activeMs;
        this.#record(event);
        this.#finish('done');return;
      case 'exit':
        this.#finish(Object.hasOwn(exits,data.reason)?data.reason:'leave');return;
      case 'reset':
        r.resetCount++;this.#record(event);this.#finish('reset');
        this.#begin({scene:r.scene,build:r.build,hint:r.hint,muted:r.muted,...data},t);
        return;
    }
    this.#record(event,fields);
  }
  read(time=this.#clock()){
    const rounds=structuredClone(this.#rounds),current=this.#r?rounds.at(-1):null;
    if(current&&Number.isFinite(time))this.#tick(current,'now',Math.max(time,this.#last));
    return {rounds,current,events:structuredClone(this.#events)};
  }
  csv(time=this.#clock()){
    const {rounds,events}=this.read(time);
    const groups=rounds.map(()=>[]);
    for(const entry of events)groups[entry.round-1].push(entry);
    const header=csvFields.map(([label])=>cell(label)).join(',');
    const body=rounds.map((r,i)=>csvFields.map(([,field])=>
      cell(typeof field==='string'?r[field]:field(r,groups[i]))).join(','));
    return [header,...body].join('\r\n')+'\r\n';
  }
}
