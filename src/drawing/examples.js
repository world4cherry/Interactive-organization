import {pairGap} from './pairs.js';
// Pose data and controls share a single catalogue. Indices are stable IDs,
// never derived from screen position or pick order.
export const palette=['coral','gold','blue','sage','lilac'];
export const examples=Object.freeze({
 free:{x:415,y:305,angle:-14},
 pivot:{x:288,y:234,angle:0},
 brake:{x:511,y:222,angle:0},
 tip:{x:188,y:256,angle:0},
 corner:{x:224,y:391,angle:34}
});
const poses=(...poses)=>()=>poses.map(([x,y,angle=0])=>({x,y,angle}));
function example(label,tab,note,make){return {label,tab,note,make}}
function staggeredRow(_,p){
 const top={x:450,y:302,angle:0},other={x:320,y:302+p.h,angle:0};
 const gap=pairGap({...p,...top},{...p,...other}).gap;
 return [{x:510,y:153,angle:90},top,...[0,1,2].map(i=>({...other,y:other.y-gap+p.h*i}))];
}
export const sets={
 impact:Object.fromEntries([
  ['leftEnd','左端',-80],['leftMid','偏左',-40],['center','正中',0],
  ['rightMid','偏右',40],['rightEnd','右端',80]
 ].map(([id,label,offset])=>[id,example(label,'impact','向下推红笔，也可以点「等距试推」',
    poses([450+offset,163,90],[450,335]))])),
 single:{
  free:example('自由摆','grip','自由试摆',()=>[examples.free]),
  pivot:example('转笔端','turn','抓住笔尖或橡皮，向侧面划弧',()=>[examples.pivot]),
  brake:example('碰一碰','contact','往右推，感受卷笔刀的阻力',()=>[examples.brake]),
  tip:example('笔尖压纸','sheet','笔尖伸入 2 格，试试调节压纸容差',
   ({paper},p)=>[{...examples.tip,x:paper.x-paper.w/2-p.w/2+2}]),
  corner:example('斜擦纸角','sheet','外接矩形碰到纸角，实际笔身在纸外',
   ({paper})=>[{x:paper.x-paper.w/2-76,y:paper.y+paper.h/2+28,angle:34}])
 },
 pair:{
  parallel:example('并排推移','chain','向下推红笔，再往回拉',poses([396,186],[396,252])),
  arc:example('转笔相碰','turn','拨动红笔笔尖，试着带动黄笔',poses([338,191],[442,262])),
  glancing:example('斜向接触','chain','斜着推红笔，对比不同的法向传力',poses([390,173,-12],[426,304,21])),
  opposed:example('抵住刀座','contact','向右推红笔，直到黄笔抵住卷笔刀',poses([232,222],[500,222]))
 },
 five:{
  studio:example('自由摆','grip','让画纸空出来，怎么摆都可以',
   poses([386,292,-15],[448,201,16],[712,334,-180],[175,123,-22],[411,418,169])),
  chain:example('五笔连推','chain','从上往下推红笔，一支支把它们推拢',
   poses([416,114],[416,158],[416,202],[416,246],[416,290])),
  groups:example('两边推拢','chain','两组分别推，试着给纸留出空位',
   poses([252,142,-15],[238,209,-15],[272,272,-15],[596,341,16],[622,401,16])),
  tight:example('抽出中间','chain','沿笔身往左拖蓝笔，也可以长按提起',
   poses([453,340],[453,372],[453,404],[453,436],[453,468])),
  last:example('最后一支','sheet','找找哪支笔的笔尖还压在纸上',
   ({paper},p)=>[{x:paper.x-paper.w/2-p.w/2+2,y:256,angle:0},
    ...poses([411,72,177],[713,353,-17],[168,147,-7],[408,437,2])()]),
  relay:example('错位连推','impact','下推红笔，比较多笔传递为 0% 和 100% 的差异',staggeredRow)
 }
};
export function lookup(key){
 for(const [group,cases] of Object.entries(sets)){
  if(Object.hasOwn(cases,key))return {...cases[key],group};
 }
 throw Error('未知的试摆起点');
}
