import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeAudio,impactsForMotion} from '../src/audio.js';
import {materials,defaults,validateSound,response,synthesize,pairKey} from '../src/foley.js';

const peak=pcm=>pcm.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
function device(t){
  const voices=[];
  let ctx;
  class WebAudioStub{
    constructor(){this.currentTime=0;this.state='running';this.sampleRate=44100;ctx=this}
    createBuffer(ch,n,rate){
      assert.equal(ch,1);assert.equal(rate,this.sampleRate);
      const pcm=new Float32Array(n);return {getChannelData:()=>pcm};
    }
    createBufferSource(){
      return {
        connect(){this.connected=true}, disconnect(){this.connected=false},
        start(){this.peak=peak(this.buffer.getChannelData(0));voices.push(this)},
        stop(){this.stopped=true}
      };
    }
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  function restore(){
    if(original)Object.defineProperty(globalThis,'AudioContext',original);
    else delete globalThis.AudioContext;
  }
  globalThis.AudioContext=WebAudioStub;
  t.after(restore);
  const audio=makeAudio();audio.unlock();
  return {audio,voices,advance:ms=>ctx.currentTime+=ms/1000,restore};
}
const hit=(type,other,extra={})=>({event:'hit',type,other,force:.7,pressure:.5,volume:.55,frame:7,...extra});
const impact=(...args)=>response(defaults(),hit(...args));
const body=(id,type,x,y=50,support=null)=>({id,type,x,y,support});
const link=(a,b,pressure=.5,nx=1,ny=0)=>({a,b,pressure,nx,ny});
function train(type='cloth'){
  return {
    before:[body('C',type,0),body('B','book',100),body('G','cup',200)],
    after:[body('C',type,80),body('B','book',145),body('G','cup',210)],
    contacts:[link('C','B'),link('B','G'),link('G','wall')],
    id:'C',dx:80,dy:0,dt:40,volume:.55,frame:42
  };
}
test('全部 36 种材质组合正反互换，响应与合成波形一致',()=>{
  const keys=new Set(),profiles=new Set();
  for(const a of Object.keys(materials))for(const b of Object.keys(materials)){
    const forward=impact(a,b),back=impact(b,a);
    assert.equal(forward.pair,back.pair);
    assert.equal(forward.gain,back.gain);
    keys.add(forward.pair);
    const f=synthesize(22050,'hit',forward.pair),r=synthesize(22050,'hit',back.pair);
    assert.deepEqual(f,r);assert.equal(peak(f),1);
    profiles.add(f.slice(1,9).join(','));
  }
  assert.equal(keys.size,36);assert.equal(profiles.size,36);
});
test('同速同压软硬碰撞、承载面落音、法向速度与压力分别可辨',()=>{
  const loudness=(a,b,extra)=>impact(a,b,extra).gain;
  const soft=loudness('cloth','book'),clothGlass=loudness('cloth','cup'),
    book=loudness('book','book'),glass=loudness('cup','cup');
  assert.ok(soft<book*.4&&clothGlass<glass*.25&&book<glass);
  assert.equal(loudness('cup','cup',{force:0}),0);
  assert.ok(loudness('cup','cup',{force:.1})<glass);
  assert.ok(loudness('cup','cup',{pressure:1})>glass);
  const dropped=['cloth','table','tray','wood'].map(b=>loudness('cup',b,{event:'drop'}));
  for(let i=1;i<dropped.length;i++)assert.ok(dropped[i]>dropped[i-1]);
  console.log('模拟 55% 音量、速度 0.7、压力 0.5 下的归一化波形峰值',
    {soft,clothGlass,book,glass,dropped});
});
test('相对法向过滤切向滑动，对调物件身份后法线跟随，非连通物体无声',()=>{
  const normal={before:[body('A','cup',0),body('B','book',100)],after:[body('A','cup',8),body('B','book',104)],
    id:'A',dx:0,dt:16,contacts:[link('A','B')]};
  assert.equal(impactsForMotion(normal)[0].normalSpeed,.25);
  assert.equal(impactsForMotion({...normal,dx:8,contacts:[link('B','A',.2,-1)]})[0].normalSpeed,.5);
  assert.equal(impactsForMotion({...normal,dx:8,contacts:[link('B','A',.2,0,1)]})[0].normalSpeed,0);
  assert.equal(impactsForMotion({...normal,contacts:[link('B','wall')]}).length,0);
  assert.equal(impactsForMotion({...normal,previous:[link('B','A',.4,-1)]}).length,0);
});
test('软垫推书再撞杯，再撞桌沿，同帧限声，日志增益与 PCM 峰值一致',t=>{
  const {audio,voices}=device(t);
  const logs=audio.motion(train());
  assert.deepEqual(logs.map(r=>r.depth),[0,1,2]);
  assert.deepEqual(logs.map(r=>r.pair),['book+cloth','book+cup','cup+wood']);
  assert.equal(voices.length,2);
  assert.ok(logs[0].gain>logs[1].gain&&logs[1].gain>0);
  assert.equal(logs[2].gain,0);assert.equal(logs[2].suppressed,'同帧限声');
  assert.deepEqual(logs.map(r=>r.soundFrame),[42,42,null]);
  for(const [i,v] of voices.entries())assert.ok(Math.abs(v.peak-logs[i].gain)<1e-7);
  assert.ok(logs[1].gain<impact('book','cup',{force:1}).gain*.15);
  console.log('同帧连锁',logs.map(({pair,gain,suppressed})=>({pair,gain,suppressed})));
});
test('托盘带杯同属第一层，下一层撞桌沿，再衰减一次',()=>{
  const opt=train('tray');
  for(const set of [opt.before,opt.after])set[1].support='C';
  opt.contacts=opt.contacts.slice(1);
  assert.deepEqual(impactsForMotion(opt).map(r=>r.depth),[0,1]);
});
test('软垫带杯的次响、滑动与短时连续提示不会盖过首次接触',t=>{
  const {audio,advance}=device(t);
  const main=impact('cloth','cup',{force:1}).gain;
  const second=impact('cup','wood',{force:1,driver:'cloth',depth:1}).gain;
  assert.ok(second<main*.50);
  assert.ok(impact('cloth','table',{event:'slide',force:1}).gain<main*.6);
  const guide=hit('cloth','table',{event:'snap',force:.26});
  assert.ok(audio.trigger(guide).gain<main*.4);
  advance(59);
  assert.equal(audio.trigger(guide).suppressed,'连续吸附合并');
  advance(96);
  assert.ok(audio.trigger(guide).gain>0);
});
test('同渲染帧的多次输入合并，同一触点在窗口后恢复，静音立即断开声源',t=>{
  const {audio,voices,advance}=device(t);
  const a=hit('book','cup',{id:'A',otherId:'B'});
  assert.equal(audio.trigger(a).soundFrame,7);
  assert.equal(audio.trigger(hit('cup','book')).suppressed,'同帧同材质合并');
  advance(29);
  assert.equal(audio.trigger({...a,id:'B',otherId:'A',frame:8}).suppressed,'重复接触合并');
  advance(34);
  assert.ok(audio.trigger({...a,frame:9}).gain>0);
  audio.mute(true);assert.ok(voices.every(v=>v.stopped&&!v.connected));
  assert.equal(audio.trigger({...a,preview:true}).suppressed,'静音');
  audio.mute(false);assert.ok(audio.trigger(a).gain>0);
  audio.volume(0);assert.ok(voices.every(v=>v.stopped&&!v.connected));
  assert.equal(audio.trigger({...a,volume:undefined}).gain,0);
});
test('缓慢摩擦、支撑面选择与停手，持续受压不循环响',t=>{
  const {audio,voices,advance}=device(t);
  const opt=train();
  opt.after[0].x=4;opt.dx=4;opt.dt=20;opt.support=()=> 'tray';
  const [slide]=audio.motion({...opt,contacts:[]});
  assert.equal(slide.event,'slide');assert.equal(slide.pair,'cloth+tray');
  assert.equal(audio.motion({...opt,contacts:[]}).length,0);
  advance(100);opt.contacts=[opt.contacts[0]];opt.previous=opt.contacts;
  const [press]=audio.motion({...opt,before:opt.after});
  assert.equal(press.event,'squeeze');assert.equal(press.pair,'book+cloth');
  advance(100);assert.equal(audio.motion({...opt,before:opt.after,dx:0}).length,0);
  audio.rest();assert.ok(voices.at(-1).stopped);
});
test('声效配置可往返导入、复位，局部调节不影响其他组合，非法导入不改当前配置',()=>{
  const audio=makeAudio(),custom=defaults(),k=pairKey('cloth','book');
  custom.pairs[k]={gain:50,bright:70};custom.chain=21;
  audio.configure(JSON.parse(JSON.stringify(custom)));
  assert.deepEqual(audio.read(),custom);
  const a=response(audio.read(),hit('book','cloth'));
  assert.equal(a.gain,impact('cloth','book').gain*.5);
  assert.equal(a.bright,70);
  assert.equal(response(audio.read(),hit('cup','book')).gain,impact('cup','book').gain);
  assert.notDeepEqual(synthesize(22050,'hit',k,50),synthesize(22050,'hit',k,70));
  assert.throws(()=>audio.configure({...custom,absorb:-2}));
  assert.throws(()=>validateSound({...custom,pairs:{'cloth+book':custom.pairs[k]}}));
  assert.throws(()=>validateSound({...custom,pairs:{[k]:{gain:100,bright:101}}}));
  assert.deepEqual(audio.read(),custom);
  assert.deepEqual(audio.reset(),defaults());
});
test('高并发试听设上限，没有音频设备时仍可交互',t=>{
  const {audio,voices,restore}=device(t);
  const logs=Array.from({length:15},()=>audio.trigger(hit('cloth','cloth',{preview:true})));
  assert.ok(voices.length<=7);assert.equal(logs.at(-1).suppressed,'并发限声');
  restore();
  if(!globalThis.AudioContext&&!globalThis.webkitAudioContext){
    const record=makeAudio().trigger(hit('cup','wood'));
    assert.equal(record.gain,0);assert.equal(record.suppressed,'音频未就绪');
  }
});

