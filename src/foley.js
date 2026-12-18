// Material response and offline PCM synthesis. A and B are sorted before
// synthesis: their contact has one timbre regardless of which one is held.
export const materials={
  book: {name:'书册', hard:.49, root:184, life:128, ring:.32, rough:.80},
  case: {name:'笔盒', hard:.72, root:382, life:149, ring:.55, rough:.38},
  cup:  {name:'玻璃杯',hard:.99, root:1197,life:368,ring:1.0, rough:.15},
  pencil:{name:'彩铅',hard:.74,root:667,life:112,ring:.68,rough:.45},
  cloth: {name:'软垫',hard:.07,root:111,life:188,ring:.06,rough:.92},
  tray: {name:'托盘',hard:.69,root:326,life:183,ring:.66,rough:.42},
  table:{name:'桌垫',hard:.25,root:136,life:92,ring:.13,rough:.68},
  wood: {name:'木桌 / 桌沿',hard:.82,root:264,life:155,ring:.57,rough:.55}
};
export const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export function material(k){
  if(k==='wall')return 'wood';
  return Object.hasOwn(materials,k)?k:'table';
}
export const pairKey=(a,b)=>[material(a),material(b)].sort().join('+');
export const pairName=key=>key.split('+').map(k=>materials[k].name).join(' × ');
export const defaults=()=>({chain:48,absorb:82,rub:55,merge:60,pairs:{}});
export const pairDefaults=()=>({gain:100,bright:50});
export const ranges={
  gain:['这组响度',0,140,'%'],bright:['这组明亮度',0,100,'%'],
  chain:['连锁传声',0,85,'%'],absorb:['软物吸声',0,100,'%'],
  rub:['滑动与挤压',0,100,'%'],merge:['碰撞合并',0,160,' ms']
};
function value(o,k){
  const v=o[k],[label,min,max]=ranges[k];
  if(!Number.isInteger(v)||v<min||v>max)throw Error(label+'超出有效范围');
  return v;
}
export function validateSound(v){
  if(v===undefined)return defaults();
  if(!v||typeof v!=='object'||!v.pairs||typeof v.pairs!=='object'||Array.isArray(v.pairs))throw Error('缺少材质参数');
  const checked=defaults();
  for(const k of ['chain','absorb','rub','merge'])checked[k]=value(v,k);
  for(const [key,m] of Object.entries(v.pairs)){
    const [a,b]=key.split('+');
    if(!m||!Object.hasOwn(materials,a)||!Object.hasOwn(materials,b)||pairKey(a,b)!==key)throw Error('材质组合无效');
    checked.pairs[key]={gain:value(m,'gain'),bright:value(m,'bright')};
  }
  return checked;
}
const base={pick:.128,drop:.32,hit:.385,slide:.085,squeeze:.089,snap:.067,undo:.15};
export function response(params,opt){
  const {event='hit',force=.5,pressure=.4,depth=0}=opt;
  const a=material(opt.type),b=material(opt.other);
  const pair=pairKey(a,b),over=params.pairs[pair]??pairDefaults();
  const hard=Math.sqrt(materials[a].hard*materials[b].hard);
  const softness=1-Math.min(materials[a].hard,materials[b].hard);
  const absorb=1-(params.absorb/100)*softness**1.8;
  const attenuation=(params.chain/100)**Math.min(64,Math.max(0,depth));
  // A soft driver cannot excite a loud glass/wood clink farther down the train.
  const drive=depth>0&&opt.driver ? .07+.93*materials[material(opt.driver)].hard:1;
  const propagation=attenuation*drive;
  const v=unit(force),p=unit(pressure),r=params.rub/100;
  let amp;
  switch(event){
    case 'hit':
      amp=v**.66*(.72+.28*p)*(.36+.64*hard)*absorb*propagation;break;
    case 'drop':
      amp=(.23+.77*v**.69)*(.49+.51*hard)*(.19+.81*absorb);break;
    case 'slide':
      amp=r*v**.36*(.25+.75*(materials[a].rough+materials[b].rough)*.5)*(.45+.55*absorb);break;
    case 'squeeze':
      amp=r*(.3+.7*softness)*Math.sqrt(v*p)*(.58+.42*absorb);break;
    case 'snap':
      amp=(.48+.52*v)*(.31+.69*materials[a].hard);break;
    case 'pick':
      amp=(.38+.62*v)*(.5+.5*materials[a].hard);break;
    default:amp=.48+.52*v;
  }
  let gain=(base[event]||0)*amp*unit(opt.volume??1);
  if(['hit','drop','slide','squeeze'].includes(event))gain*=over.gain/100;
  return {materialA:a,materialB:b,pair,pairName:pairName(pair),velocity:v,pressure:p,
    hardness:hard,depth,propagation,gain:Math.min(.47,gain),bright:over.bright};
}

const tau=Math.PI*2;
export function synthesize(rate,event,pair,brightness=50){
  const [a,b]=pair.split('+').map(k=>materials[k]);
  const bright=brightness/100;
  const length=({pick:146,undo:170,snap:108,slide:142,squeeze:172})[event]??385;
  const pcm=new Float32Array(Math.ceil(length*rate/1000));
  let seed=12345;
  function layer(delay,ms,amp,attack,wave,decay=4.3){
    const start=Math.floor(delay*rate/1000),n=Math.min(pcm.length-start,Math.ceil(rate*ms/1000));
    for(let i=0;i<n;i++){
      const t=i/rate,r=i/n;
      const e=Math.min(1,t*1000/attack)*Math.exp(-decay*r)*(1-r*r);
      pcm[start+i]+=e*amp*wave(t);
    }
  }
  function tone(d,ms,amp,f0,f1=f0,attack=1.25){
    const glide=.012;
    layer(d,ms,amp,attack,t=>Math.sin(tau*(f1*t+(f0-f1)*glide*(1-Math.exp(-t/glide)))));
  }
  function noise(d,ms,amp,lo,hi,attack,decay){
    let low=0,high=0;
    const x=1-Math.exp(-tau*lo/rate),y=1-Math.exp(-tau*hi/rate);
    layer(d,ms,amp,attack,t=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const rnd=seed/2147483648-1;
      low+=x*(rnd-low);high+=y*(rnd-high);
      return (high-low)*(.82+.18*Math.cos(tau*26*t));
    },decay);
  }
  const soft=Math.min(a.hard,b.hard),hard=Math.sqrt(a.hard*b.hard);
  const shimmer=(.11+1.78*bright)*(.08+.92*soft),air=390+(3950+4100*bright)*hard;
  if(event==='snap'||event==='undo'){
    tone(0,92,.85,810,752,2);
    tone(22,117,.66,event==='undo'?588:1097);
  }else if(event==='slide'||event==='squeeze'){
    const rough=(a.rough+b.rough)*.5;
    const squeeze=event==='squeeze';
    noise(0,length,.83,65,squeeze?1020:air*.69,18,1.15);
    noise(4,length-8,.38*rough,130,570+air*.57,20,1.7);
    tone(0,length,.018+.036*rough,88+rough*60,68+rough*65,14);
  }else if(event==='pick'){
    noise(0,115,.84,180,air,7);
    tone(0,118,.52,146+hard*230,163+hard*300,5);
  }else{
    const drop=event==='drop';
    // Contact excites resonances on both bodies. Soft surfaces shorten the
    // ringing itself as well as reducing the gain of the entire collision.
    for(const m of [a,b]){
      const ring=m.ring*shimmer;
      const life=m.life*(.31+.69*soft)*(drop?.85:1);
      const f=m.root*(drop?.83:1);
      tone(0,life,.83*ring,f*1.015,f,1.75-soft);
      tone(.7,life*.78,.35*ring*(.52+bright),f*(m===materials.cup?1.701:2.15));
      tone(1.4,life*.48,.19*ring*bright,f*2.68);
      noise(0,36+m.rough*55,.46*m.rough+.08,135,air,1.6);
      if(m===materials.cloth||m===materials.table)
        noise(3,169,1.2,93,890+750*bright,9,3);
    }
    tone(0,100+64*(1-soft),.29+.48*(1-soft)+(drop?.15:0),201+148*hard,91+148*hard,4.7-4*soft);
    if(drop&&(a===materials.pencil||b===materials.pencil))tone(29,51,.155,734,678);
  }
  let peak=1e-7;
  for(const s of pcm)peak=Math.max(peak,Math.abs(s));
  for(let i=0;i<pcm.length;i++)pcm[i]/=peak;
  return pcm;
}
