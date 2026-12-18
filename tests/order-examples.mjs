// Run with node tests/order-examples.mjs from the project root.
// Generate a self-contained review sheet using the live scene geometry and evaluator.
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {judgeOrder,orderDefaults} from '../src/arrange/order.js';
import {shelf} from '../src/shelf/definition.js';
import {bookBox} from '../src/reading/physicsShape.js';
import {initPhysics} from '../src/reading/physics.js';
import {createReading} from '../src/reading/rules.js';

await initPhysics();
const scene=createReading();
const editions=shelf.make();
const book=(i,pose={})=>({...editions[i],zone:'shelf',y:218,...pose});
const row=()=>editions.map((_,i)=>book(i));
const palette=['#189884','#e06953','#eca72b','#4385c6','#8664bc','#bc463c','#ef9633'];
function pile(ids,x,y,zone='desk'){
  let z=zone==='desk'?-72:0;
  return ids.map((i,j)=>{
    const b=book(i,{zone,x,y,z,angle:j%2?-90:90});
    z+=b.w;
    return b;
  });
}
const mistake=row();
let left=30;
for(const b of mistake.slice(0,6)){b.x=left+b.w/2;left+=b.w+6}
mistake[1].y+=65;
mistake[6].angle=29;
mistake[6].x=872-bookBox(mistake[6]).halfX;
const separate=[80,178,276,517,619,721,821].map((x,i)=>book(i,{x}));
const lean=book(5,{angle:15,x:460});
const leaning=[book(0,{x:90}),book(2,{x:190}),book(3,{x:290}),lean,
  book(1,{x:bookBox(lean).right+46}),book(4,{x:700}),book(6,{x:800})];
const mixed=[book(0),book(1),book(2),...pile([3,4,5],572,218,'shelf'),book(6,{x:810})];
const desk=[...row().slice(0,4),...pile([4],242,650),...pile([5],658,650)];
const scenarios=[
  ['初见书架','蓝书比其他书凸出 124 格。推回这一本即可。',scene.make(),['front']],
  ['两处都要整理','左二凸出 65 格，右侧单册斜了 29°。只改一处仍需继续。',mistake,['front','lean']],
  ['分成两组','中间的空位可以保留。两组的前沿共用同一条线。',separate,[]],
  ['轻靠邻书','深红色书向右倾斜 15°，侧边接触邻书，恰好在容许范围内。',leaning,[]],
  ['立放与平放混排','中间三本横放成摞，和两侧立书的书脊齐平。',mixed,[]],
  ['书架留空','七册在桌面叠成一摞。横放方向、顺序和位置都不限定。',pile([6,2,0,4,1,5,3],450,730),[]],
  ['桌上成行或成列','桌上三册沿横、纵两条线摆成直角，空位不必补齐。',[...desk,...pile([6],242,865)],[]],
  ['桌上有一册散放','下方一册既不同行也不同列，挪到上方任一册正下方即可。',[...desk,...pile([6],450,865)],['row']]
];
function draw(items,bad){
  const onDesk=items.some(b=>b.zone==='desk'),shelf=items.some(b=>b.zone!=='desk');
  const border=b=>bad.has(b.id)?'stroke="#8a2b1c" stroke-width="7" stroke-dasharray="10 7"':'stroke="white" stroke-width="2"';
  const books=items.filter(b=>b.zone!=='desk').map(b=>{
    const y=360-bookBox(b).z+(b.y-218)*.65;
    return '<g transform="translate('+b.x+' '+y+') rotate('+b.angle+')">'+
      '<rect x="'+(-b.w/2)+'" y="'+(-b.depth/2)+'" width="'+b.w+'" height="'+b.depth+'" rx="9" fill="'+palette[b.index]+'" '+border(b)+'/>'+
      '<path d="M -31 -104 H 31 M -31 101 H 31 M -25 110 H 25" stroke="#ffebbc" stroke-width="5"/>'+
      '<circle r="14" fill="#ffebbc"/></g>';
  }).join('');
  const row=shelf?'<rect x="25" y="347" width="850" height="19" rx="8" fill="#b78d62"/>'+books:'';
  const bases=items.filter(b=>b.zone==='desk').sort((a,b)=>a.z-b.z);
  const covers=bases.map(b=>'<rect x="'+(b.x-b.depth/2)+'" y="'+(b.y-b.h/2-535)+'" width="'+b.depth+'" height="'+b.h+'" rx="9" fill="'+palette[b.index]+'" '+border(b)+'/>').join('');
  const layers=bases.map(b=>'<rect x="'+(b.x-b.depth/2)+'" y="'+(551-b.z-b.w)+'" width="'+b.depth+'" height="'+b.w+'" rx="9" fill="'+palette[b.index]+'" '+border(b)+'/>').join('');
  const table=shelf?'<g transform="translate(500 116) scale(.51)"><rect width="900" height="450" rx="16" fill="#efdfc6"/>'+covers+'</g>':
     '<g transform="translate(135 10) scale(.68)"><rect x="160" y="622" width="580" height="15" rx="8" fill="#b78d62"/>'+layers+'</g>';
  return '<svg viewBox="0 0 900 460" aria-hidden="true">'+
    (onDesk&&shelf?'<g transform="translate(8 126) scale(.5)">'+row+'</g>':row)+(onDesk?table:'')+'</svg>';
}
const cards=scenarios.map(([name,text,items,expected])=>{
  assert.equal(items.length,7);
  assert.doesNotThrow(()=>scene.validate(items),name);
  const {tidy,issues}=judgeOrder(items);
  assert.deepEqual(issues.map(q=>q.kind),expected,name);
  return '<article><h2><span class="'+(tidy?'ok':'fix')+'">'+(tidy?'整齐':'再摆一下')+'</span>'+name+'</h2>'+
    draw(items,new Set(issues.map(q=>q.id)))+'<p>'+text+'</p></article>';
}).join('');
const d=orderDefaults;
const page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>午后书架 · 整齐验收示例</title>'+
 '<style>body{background:#f8f3e8;color:#493628;font:16px/1.6 "Microsoft YaHei",sans-serif;margin:0 auto;max-width:1040px;padding:28px}h1{font-size:27px;margin:0}h2{font-size:19px;margin:0}p{margin:10px 0}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,385px),1fr));gap:18px;margin:22px 0}article{background:#fffdf7;border:1px solid #e9dcc2;border-radius:20px;padding:21px}span{float:right;border-radius:12px;padding:3px 12px;font-size:14px}.ok{background:#e5f3ee;color:#145848}.fix{background:#ffe6d7;color:#983b20}svg{display:block;width:100%;max-height:205px}small{color:#785a3a}@media print{article{break-inside:avoid}body{padding:0}main{grid-template-columns:1fr 1fr}}</style>'+
 '<h1>午后书架 · 整齐验收示例</h1><small>S1.4　/　八组七册布局　/　默认判定</small>'+
 '<p>书架画正面，桌上多册分开放时画俯视。棕色虚线框出需要调整的书。图示依据实际书本尺寸和摆法绘制，用于说明规则。</p><main>'+cards+'</main>'+
 '<p>架上全部书脊的前后差不超过 '+d.front+' 格。倾角不超过 '+d.upright+'° 视为直立，超过后需有侧向邻书支撑，同组同向且不超过 '+d.lean+'°。间距超过 '+d.gap+' 格分组。横放的书可以朝任一方向。</p>'+
 '<p>同摞各层中心的横向、纵向偏差各不超过 '+d.stack+' 格。桌上单册或单摞可以放在任意合法位置。多摞时，各摞至少有另一摞与其同行或同列，偏差不超过 '+d.row+' 格。</p>'+
 '<small>每个例子均通过场景存档的边界、碰撞与稳定性检查，再调用 judgeOrder 验证预期结果。示意图展示静态判定。</small></html>';
const dir=new URL('../evidence/s14/order/',import.meta.url);
mkdirSync(dir,{recursive:true});
writeFileSync(new URL('index.html',dir),page);
console.log('Verified',scenarios.length,'layouts.');
