// Fully synthetic trajectories with known labels. This is an algorithm
// comparison, not a sample of human gestures or a device latency test.
import {writeFile,mkdir} from 'node:fs/promises';
import {createGrip,gripDefaults as settings} from '../src/arrange/grip.js';
const dir=new URL('../evidence/s14/grip/',import.meta.url);
await mkdir(dir,{recursive:true});
const scenarios=[
  // contact height, starting angle, dx, dy and expected intent
  [.50,0,105,12,'push'],[.12,0,120,-12,'push'],[.88,0,8,-112,'push'],
  [.90,0,74,89,'push'],[.09,23,9,125,'push'],[.52,24,-103,10,'push'],
  [.52,90,24,-117,'push'],[.96,90,102,-18,'push'],[.09,-90,-7,96,'push'],
  [.09,90,4,-118,'push','desk'],[.89,0,96,-8,'pivot'],[.88,-31,-118,15,'pivot'],
  [.11,26,98,6,'foot'],[.12,-38,-92,-12,'foot'],
  [.06,90,10,-132,'raise'],[.92,-90,-15,-128,'raise']
];
const seed=421,repeat=60;
let state=seed;
const rand=()=>((state=state*16807%2147483647)/2147483647);
const methods=['按抓点','首个有效采样判向','累计位移锁定'];
const stats=methods.map(method=>({method,count:0,correct:0,pushes:0,falseRotations:0,byKind:{}}));
const examples=[];
for(const [v,angle,dx,dy,expected,zone='shelf'] of scenarios){
  for(let i=0;i<repeat;i++){
    const book={zone,angle},hit={u:rand()*2-1,v:v+(rand()-.5)*.08};
    const grip=createGrip(book,hit);
    const n=[5,16,32][i%3],dt=320/n;
    const first=grip.move(0,0,0).candidate;
    let start,observed;
    const path=[];
    for(let j=1;j<=n;j++){
      const x=j/n*dx+(rand()-.5)*5,y=j/n*dy+(rand()-.5)*5;
      if(!start&&Math.hypot(x,y)>=settings.slop){
        const aligned=first==='raise'?-y>=Math.abs(x)*settings.ratio:Math.abs(x)>=Math.abs(y)*settings.ratio;
        start=aligned?first:'push';
      }
      const reading=grip.move(x,y,dt);
      if(!observed&&reading.kind)observed=reading.kind;
      path.push([+x.toFixed(2),+y.toFixed(2),reading.kind]);
    }
    for(const [k,chosen] of [first,start,observed].entries()){
      const s=stats[k];
      const group=s.byKind[expected]??={count:0,correct:0};
      s.count++;group.count++;
      if(chosen===expected){s.correct++;group.correct++}
      if(expected==='push'){s.pushes++;if(chosen&&chosen!=='push')s.falseRotations++}
    }
    if(examples.length<8&&start!==observed)examples.push({book,hit,path,expected,start,observed});
  }
}
const lines=stats.map(s=>s.method+'　'+s.correct+'/'+s.count+'　常规推书误转 '+s.falseRotations+'/'+s.pushes);
await writeFile(new URL('comparison.json',dir),JSON.stringify({seed,repeat,settings,scenarios,stats,examples},null,2));
await writeFile(new URL('抓点对照.md',dir),[
  '# S1.4　抓点与起手方向对照','',
  '对照使用同一套人造轨迹。16 种动作，每种 60 条，分别用 5、16 和 32 个位置采样。接触高度加减 0.04 个书高，两个方向的位置各加减 2.5 格。记录与预设动作一致的条数，并单独统计普通推书误触发旋转。','',
  ...lines.flatMap(s=>[s,'']),
  '普通推书包含中部横拖、底部横拖、顶部前后或斜向拖、横放书的平推和桌上书的拖动。旋转包括顶部横拨、斜书脚横拖和横放书端部上提。',
  '用 node tests/grip-compare.mjs 可按同一随机种子重跑。结果只说明判定算法在这些轨迹上的表现，尚需实际设备与真人验证。',''
].join('\n'));
console.log(lines);
console.log(stats[2].byKind);
