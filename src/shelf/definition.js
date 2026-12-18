import {createDrag} from '../motion.js';
import {weightedPush} from './resistance.js';
import {validateLayout} from '../support.js';
import {arrangeRow,pushEnd} from './arrange.js';
import {parking} from './insertion.js';

// Scene units. y increases towards the reader. h is the footprint along
// the shelf. depth is the standing height of a book, measured from z=0.
const bounds=Object.freeze({left:28,right:872,top:118,bottom:460});
const front=308;
const editions=[
  // model      x    w   depth   y
  ['daisy',   141,  84,  302,  218],
  ['fruit',   244,  92,  338,  218],
  ['planet',  346,  88,  322,  218],
  ['boat',    450,  96,  332,  342],
  ['moon',    552,  82,  295,  218],
  ['cat',     660,  90,  343,  218],
  ['rainbow', 759,  84,  314,  218]
];
const template=editions.map(([model,x,w,depth,y],index)=>({
  id:'book'+index,type:'book',index,model,w,h:180,depth,x,y,z:0,support:null,angle:0
}));
const make=()=>template.map(a=>({...a}));

// Only poses may come from a saved work. Keep ID order stable even if a
// file was serialised in a different order, and ignore extra user data.
function validate(items){
  validateLayout(items,{...bounds,bottom:parking.y+90},template);
  let occupied=false;
  return template.map(book=>{
    const {x,y,z,support,parked}=items.find(a=>a.id===book.id);
    if(z!==0||support!==null)throw Error('每本书都要立在架面上');
    if(parked===true){
      if(occupied||x!==parking.x||y!==parking.y)throw Error('架前只可暂放一本书');
      occupied=true;
      return {...book,...parking};
    }
    if(parked!==undefined||y+book.h/2>bounds.bottom+1e-7)throw Error('书超出架面');
    return {...book,x,y};
  });
}

// The front edge is the sole goal. Neither colour order nor horizontal
// spacing is scored. The widest deviation selects just one hint target.
function evaluate(items,tolerance){
  let books;
  try{books=validate(items)}
  catch(error){return {valid:false,ready:false,focus:null,reason:error.message}}
  let left=Infinity,right=-Infinity,focus=null,worst=tolerance+1e-7;
  for(const a of books){
    if(a.parked){focus=a.id;worst=Infinity;continue}
    left=Math.min(left,a.x-a.w/2);
    right=Math.max(right,a.x+a.w/2);
    const distance=Math.abs(a.y+a.h/2-front);
    if(distance>worst){worst=distance;focus=a.id}
  }
  return {valid:true,ready:focus===null,focus,left,right};
}

export function createShelf({tolerance=10,snap=8,release=16}={}){
  if(![tolerance,snap,release].every(Number.isFinite)||tolerance<0||snap<0||release<=snap)
    throw Error('参考带和吸附距离应非负，脱离距离应大于吸附距离');
  const settings={snap,release,align:true,even:false,
    lines:[{id:'front',axis:'y',anchor:1,value:front}]};
  function drag(items,id,point,gesture={}){
    const book=items.find(a=>a.id===id);
    if(!book)return null;
    if(book.parked)return gesture.kind==='press'?null:arrangeRow(items,book,null,{bounds,front});
    // Reserve 10 units at the backboard so a single fast push stops flush.
    // An already deeper imported book can still be pulled forward.
    const top=Math.min(front-book.h,book.y-book.h/2);
    const standing=items.filter(a=>!a.parked);
    const push=createDrag(standing,id,{...bounds,top},settings,'push');
    // A parked book is outside the physical shelf. Keep its record in the
    // preview and history, but never let a push or a bookend contact it.
    const solver=standing.length===items.length?push:{move(x,y){
      const view=push.move(x,y);
      let i=0;
      return {...view,items:items.map(a=>a.parked?{...a}:view.items[i++])};
    }};
    if(gesture.kind==='press')return pushEnd(book,gesture.side,solver);
    if(gesture.kind==='push')return solver;
    return arrangeRow(items,book,weightedPush(items,book,solver),{bounds,front});
  }
  return Object.freeze({
    id:'S1',bounds,front,tolerance,parking,make,validate,drag,
    evaluate:items=>evaluate(items,tolerance)
  });
}

export const shelf=createShelf();
