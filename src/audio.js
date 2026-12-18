import {defaults,validateSound,unit,response,synthesize} from './foley.js';

const friction=e=>e==='slide'||e==='squeeze';
const contactKey=c=>c.b==='wall'?[c.a,'wall',c.nx,c.ny].join(':'):[c.a,c.b].sort().join(':');
const byId=items=>new Map(items.map(o=>[o.id,o]));
function links(id,after,contacts){
  // Carried items share their support's transfer depth. Other touching
  // neighbours are one hop farther away. Walls do not transmit to objects.
  const graph=new Map(),dist=new Map([[id,0]]),queue=[id];
  function connect(a,b,cost){
    if(!graph.has(a))graph.set(a,[]);
    if(!graph.has(b))graph.set(b,[]);
    graph.get(a).push([b,cost]);graph.get(b).push([a,cost]);
  }
  for(const o of after)if(o.support)connect(o.id,o.support,0);
  for(const c of contacts)if(c.b!=='wall')connect(c.a,c.b,1);
  for(let i=0;i<queue.length;i++){
    const a=queue[i];
    for(const [b,cost] of graph.get(a)||[]){
      const n=dist.get(a)+cost;
      if(n<(dist.get(b)??Infinity)){dist.set(b,n);queue.push(b)}
    }
  }
  return dist;
}

// Stateless kinematics so tests can inspect the energies without WebAudio.
// dx,dy use scene units, dt uses ms, with incoming speeds capped at 1.6.
export function impactsForMotion({before,after,contacts=[],previous=[],id,dx=0,dy=0,dt=16,frame=0,volume}){
  const now=byId(after),start=byId(before),current=now.get(id);
  if(!current)return [];
  const known=new Set(previous.map(contactKey)),dist=links(id,after,contacts);
  const travel=(i,c)=>{
    const p=start.get(i),q=now.get(i);
    return p&&q?(q.x-p.x)*c.nx+(q.y-p.y)*c.ny:0;
  };
  const result=[];
  for(const c of contacts){
    if(known.has(contactKey(c)))continue;
    const {a,b,nx,ny}=c;
    if(!now.has(a))continue;
    const da=dist.get(a)??Infinity,db=dist.get(b)??Infinity;
    const depth=Math.min(da,db);
    if(!Number.isFinite(depth))continue;
    const sign=da<=db?1:-1;
    const incoming=Math.max(0,sign*(dx*nx+dy*ny));
    const approach=Math.max(0,travel(a,c)-travel(b,c));
    // A swept step can already have moved the newly struck object. Its
    // post-contact velocity would underestimate the incoming impact speed.
    const speed=Math.max(approach,incoming)/Math.max(6,dt);
    result.push({event:'hit',a,b,nx,ny,id:a,otherId:b,type:now.get(a).type,
      other:b==='wall'?'wood':now.get(b)?.type,normalSpeed:speed,
      force:unit(speed/1.6),pressure:unit(c.pressure??.5),driver:current.type,depth,frame,volume});
  }
  return result.sort((x,y)=>x.depth-y.depth||y.force-x.force);
}

export function makeAudio(){
  let ctx,muted=false,master=.55,params=defaults();
  const active=new Set(),cache=new Map(),recent=new Map();
  let lastFrame=-1,lastRub=-Infinity,lastPress=0,frameCount=0,lastGuide=-Infinity;
  const pairs=new Set();
  function unlock(){
    if(muted)return;
    try{
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio)return;
      if(!ctx||ctx.state==='closed'){
        ctx=new Audio({latencyHint:'interactive'});
        cache.clear();active.clear();
      }
      if(ctx.state!=='running')ctx.resume()?.catch(()=>{});
    }catch{/* A blocked audio device must never block input. */}
  }
  function stop(t){
    active.delete(t);
    try{t.voice.stop()}catch{}
    try{t.voice.disconnect()}catch{}
  }
  function rest(){
    for(const t of active)if(friction(t.event))stop(t);
    lastRub=-Infinity;lastPress=0;lastGuide=-Infinity;
  }
  function silence(){
    for(const t of active)stop(t);
    rest();recent.clear();pairs.clear();frameCount=0;
  }
  function mute(on){muted=!!on;if(muted)silence()}
  function volume(v){master=unit(v);if(!master)silence()}
  function configure(v){params=validateSound(v);return read()}
  function read(){return structuredClone(params)}
  function reset(){return configure(defaults())}
  function trigger(request){
    const opt={event:'hit',frame:0,...request,volume:request.volume??master};
    const {event,id,frame,preview=false}=opt;
    const record={event,id,frame,...response(params,opt),soundFrame:null,suppressed:''};
    for(const k of ['a','b','nx','ny','normalSpeed','driver','preview','otherId'])
      if(opt[k]!==undefined)record[k]=opt[k];
    const reject=reason=>({...record,gain:0,suppressed:reason});
    if(muted||!unit(opt.volume))return reject('静音');
    if(event==='cancel')return reject('取消');
    if(record.gain<.0004)return reject('低于阈值');
    if(!ctx||ctx.state!=='running')unlock();
    if(!ctx||ctx.state!=='running')return reject('音频未就绪');
    const time=ctx.currentTime*1000;
    if(frame!==lastFrame){lastFrame=frame;pairs.clear();frameCount=0}
    for(const [key,t] of recent)if(time-t>250)recent.delete(key);
    const hit=event==='hit'&&!preview;
    const k=contactKey({a:id,b:opt.otherId??record.pair,nx:opt.nx,ny:opt.ny});
    if(hit){
      if(pairs.has(record.pair))return reject('同帧同材质合并');
      if(frameCount>=2)return reject('同帧限声');
      if(time-(recent.get(k)??-Infinity)<params.merge)return reject('重复接触合并');
    }
    if(event==='snap'&&time-lastGuide<115)return reject('连续吸附合并');
    let headroom=.79;
    for(const t of active){
      const age=time-t.time;
      if(age>=t.life){active.delete(t);continue}
      headroom-=t.gain*Math.exp(-3*age/t.life);
    }
    if(active.size>=7||headroom<.002)return reject('并发限声');
    record.gain=Math.min(record.gain,headroom);
    try{
      const key=[record.pair,event,record.bright].join('/');
      if(!cache.has(key)){
        if(cache.size>=48)cache.delete(cache.keys().next().value);
        cache.set(key,synthesize(ctx.sampleRate,event,record.pair,record.bright));
      }
      const dry=cache.get(key),buffer=ctx.createBuffer(1,dry.length,ctx.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=dry[i]*record.gain;
      const voice=ctx.createBufferSource(),token={voice,event,time,life:dry.length*1000/ctx.sampleRate,gain:record.gain};
      voice.buffer=buffer;voice.connect(ctx.destination);
      voice.onended=()=>{if(active.delete(token))voice.disconnect()};
      voice.start();
      active.add(token);
      if(hit){pairs.add(record.pair);frameCount++;recent.set(k,time)}
      if(event==='snap')lastGuide=time;
      record.soundFrame=frame;
      return record;
    }catch{return reject('音频不可用')}
  }
  function motion(opt){
    const records=impactsForMotion(opt).map(trigger);
    const {id,frame,volume,support='table',before,after,contacts=[],dt=16,dx=0,dy=0}=opt;
    const p=before.find(o=>o.id===id),q=after.find(o=>o.id===id);
    if(!p||!q||!params.rub||muted||!(volume??master))return records;
    const dist=Math.hypot(q.x-p.x,q.y-p.y),speed=dist/Math.max(6,dt);
    const soft=contacts.find(c=>(c.a===id||c.b===id)&&(
      q.type==='cloth'||after.find(o=>o.id===(c.a===id?c.b:c.a))?.type==='cloth'));
    const pressure=unit(soft?.pressure??0),delta=Math.max(0,pressure-lastPress);
    lastPress=pressure;
    // Bounded, overlapping grains fade out without further pointer motion.
    // Holding a loaded contact stationary cannot retrigger a sound.
    const squeeze=soft&&delta>.025&&Math.hypot(dx,dy)>.12;
    if(records.length||(!squeeze&&(dist<.15||speed>1.18)))return records;
    const now=(ctx?.currentTime??0)*1000;
    if(now-lastRub<(squeeze?80:67))return records;
    const otherId=squeeze?(soft.a===id?soft.b:soft.a):q.support;
    const other=squeeze?(otherId==='wall'?'wood':after.find(o=>o.id===otherId)?.type):
      (typeof support==='function'?support(q):support);
    if(other===null)return records;
    lastRub=now;
    records.push(trigger({event:squeeze?'squeeze':'slide',id,frame,volume,type:q.type,other,otherId,
      pressure,force:squeeze?Math.min(1,delta*2.2):unit(speed/.85)}));
    return records;
  }
  function play(type,event,force=.5,gain=1){
    return trigger({type,event,force,volume:gain,frame:Math.floor((ctx?.currentTime||0)*60)}).gain;
  }
  return {unlock,play,mute,volume,trigger,motion,rest,read,configure,reset,validate:validateSound};
}
