import test from 'node:test';
import assert from 'node:assert/strict';
import {Study} from '../src/study.js';

function parse(csv){
  // Exported metadata is single-line. The trace column contains JSON with
  // embedded commas and quote marks escaped according to CSV conventions.
  const rows=csv.trimEnd().split('\r\n').map(line=>
    Array.from(line.matchAll(/"((?:""|[^"])*)"(?:,|$)/g),m=>m[1].replaceAll('""','"')));
  return rows.slice(1).map(row=>{
    assert.equal(row.length,rows[0].length);
    return Object.fromEntries(rows[0].map((k,i)=>[k,row[i]]));
  });
}
const ready={scene:'S1',build:'M2-S1.0.0',hint:0,muted:true};
const spot={id:'book3',x:450.21,y:342.72};
function sample(){
  const study=new Study();
  const script=[
    [100,'ready',ready],[600,'miss',{x:617.14,y:90.78}],
    [1500,'start',spot],[1600,'blocked',spot],[1700,'blocked',spot],[1800,'end',{changed:false}],
    [1900,'pause',{reason:'menu'}],[11900,'resume',{reason:'menu'}],
    [13400,'start',spot],[13500,'change',spot],[15500,'end',{changed:true}],
    [15500,'goal'],[15800,'admire'],[20800,'replay'],[21800,'skip'],[22800,'again'],
    [23200,'start',spot],[23400,'change',spot],[23500,'end',{changed:true}],
    [23500,'ungoal'],[23600,'undo'],[23600,'goal'],[24000,'confirm'],[24100,'confirm'],
    [24200,'exit',{reason:'done'}]
  ];
  for(const [time,event,data] of script)study.mark(event,data,time);
  return study;
}
test('QA-01 预置事件与导出逐列核对，拖动计活跃时长，暂停、欣赏和重播扣时',()=>{
  const study=sample();
  const {events,rounds,current}=study.read();
  assert.equal(current,null);assert.equal(rounds.length,1);
  const [r]=rounds;
  assert.equal(r.firstActionMs,3400);assert.equal(r.firstActionId,'book3');
  assert.equal(r.blocked,1);assert.equal(r.changes,2);
  assert.equal(r.firstGoalMs,5400);assert.equal(r.goalCount,2);
  assert.equal(r.confirmMs,6900);assert.equal(r.activeMs,6900);assert.equal(r.durationMs,23900);
  assert.equal(r.confirmCount,1);assert.equal(r.againCount,1);assert.equal(r.adjustedAgainCount,1);
  assert.equal(r.voluntaryAgain,true);
  assert.equal(r.longestIdleMs,1500);assert.equal(r.idleAfter,'resume');assert.equal(r.idleUntil,'start');
  assert.deepEqual([r.idleStartMs,r.idleEndMs],[1800,3300]);
  assert.equal(events.filter(e=>e.event==='confirm').length,1);
  assert.equal(events.filter(e=>e.event==='exit').length,1);
  const [row]=parse(study.csv());
  assert.equal(row['首错原因'],'空点');assert.equal(row['首错逻辑X'],'617.14');assert.equal(row['首错逻辑Y'],'90.78');
  assert.equal(row['首次错误毫秒'],'500');
  assert.equal(row['受阻'],'1');assert.equal(row['重播'],'1');assert.equal(row['跳过'],'1');
  assert.equal(row['最长连续停顿毫秒'],'1500');assert.equal(row['确认次数'],'1');
  assert.equal(row['确认耗时毫秒'],'6900');assert.equal(row['退出原因'],'已收好');
  assert.deepEqual(JSON.parse(row['事件轨迹（总毫秒与活跃毫秒）']),events);
});
test('操作中越界、取消、无效预览不计起手，再摆点击与再摆后实际调整分开',()=>{
  const s=new Study();s.mark('ready',ready,0);
  s.mark('start',spot,120);s.mark('change',spot,160);
  s.mark('outside',{x:-23.59,y:327},200);
  s.mark('end',{changed:true},220);
  assert.equal(s.read(240).current.firstActionMs,null);
  s.mark('start',spot,270);s.mark('end',{changed:true},480);
  s.mark('goal',{},480);s.mark('admire',{},520);s.mark('again',{},870);
  s.mark('start',spot,900);s.mark('change',spot,922);s.mark('cancel',{},970);
  s.mark('exit',{reason:'discard'},1022);
  const [r]=s.read().rounds;
  assert.equal(r.firstActionMs,480);
  assert.equal(r.againCount,1);assert.equal(r.adjustedAgainCount,0);assert.equal(r.voluntaryAgain,false);
  assert.equal(r.firstError.x,-23.59);assert.equal(r.firstError.reason,'越界');
  assert.equal(r.exitReason,'discard');assert.equal(r.confirmMs,null);
});
test('重叠暂停分别恢复，重复通知不割裂停顿，连续采样不改变时钟',()=>{
  let now=0;
  const s=new Study(()=>now);
  s.mark('ready',ready);
  now=500;s.mark('pause',{reason:'menu'});
  now=900;s.mark('pause',{reason:'hidden'});
  now=1300;s.mark('resume',{reason:'menu'});
  now=7300;assert.equal(s.read().current.activeMs,500);
  s.mark('resume',{reason:'hidden'});
  now=8100;s.mark('resume',{reason:'hidden'});
  assert.equal(s.read().current.longestIdleMs,800);
  now=8400;s.csv();s.read().current.longestIdleMs=0;
  now=9600;s.mark('exit',{reason:'pagehide'});
  const r=s.read().rounds[0];
  assert.equal(r.pauseCount,2);assert.equal(r.activeMs,2800);assert.equal(r.longestIdleMs,2300);
  assert.equal(r.exitStage,'start');assert.equal(r.exitReason,'pagehide');
});
test('重置、选关和主动退出逐轮区分，回合无相互污染',()=>{
  const s=new Study();s.mark('ready',ready,100);
  s.mark('start',spot,210);s.mark('blocked',spot,220);s.mark('end',{changed:false},240);
  s.mark('reset',{},320);
  s.mark('ready',{scene:'S2'},720);
  s.mark('exit',{reason:'leave'},825);
  const rows=parse(s.csv());
  assert.deepEqual(rows.map(r=>r['退出原因']),['重置','切换任务','主动退出']);
  assert.deepEqual(rows.map(r=>r['任务']),['S1','S1','S2']);
  assert.deepEqual(rows.map(r=>r['首错原因']),['受阻','','']);
  assert.equal(rows[0]['重置'],'1');assert.equal(rows[1]['开局静音'],'是');
  assert.equal(rows[1]['最长连续停顿毫秒'],'400');
  assert.equal(s.read().rounds[1].voluntaryAgain,null);
});
test('零毫秒起手和达标保留，已收好作品再摆独立计时',()=>{
  const s=new Study();s.mark('ready',{...ready,again:true,reviewed:true},100);
  s.mark('start',spot,100);s.mark('change',spot,100);s.mark('end',{changed:true},100);
  s.mark('goal',{},100);s.mark('goal',{},200);s.mark('confirm',{},500);
  const [row]=parse(s.csv());
  assert.equal(row['首个有效改变毫秒'],'0');assert.equal(row['首次达标毫秒'],'0');
  assert.equal(row['达标次数'],'1');assert.equal(row['最长连续停顿毫秒'],'400');
  assert.equal(row['看过演出后主动再摆'],'是');
});
test('白名单不收集任意输入文本和身份数据，导出前后数据互不影响',()=>{
  const s=new Study();assert.deepEqual(parse(s.csv()),[]);
  s.mark('ready',{...ready,name:'secret',build:'=secret()'},0);
  s.mark('miss',{x:0,y:1,reason:'secret',id:'@secret',email:'secret'},100);
  s.mark('exit',{reason:'secret'},200);
  const copy=s.read();copy.rounds[0].firstError.x=99;
  assert.equal(s.read().rounds[0].firstError.x,0);
  assert.ok(!s.csv().includes('secret'));assert.ok(!JSON.stringify(s.read()).includes('secret'));
});

