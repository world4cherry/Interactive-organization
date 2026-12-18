import {carryBook} from './insertion.js';
const edge=(p,side)=>p.x+side*p.w/2;

export function bookendAt(outer,side){
  const rim=edge(outer,side);
  const x=side<0?Math.min(rim-6,46):Math.max(rim+6,854);
  return {x,space:Math.abs(x-rim)};
}

export function pushEnd(book,side,solver){
  const {space,x:home}=bookendAt(book,side);
  return {move(x){
    // Cross empty shelf first. Only the distance beyond first contact
    // pushes the books. A bookend can push but cannot pull a book.
    const travel=Math.max(0,(book.x-x)*side);
    const view=solver.move(book.x-side*Math.max(0,travel-space),book.y);
    const outer=view.items.find(a=>a.id===book.id);
    const at=travel<space?home-side*travel:edge(outer,side);
    return {...view,effect:{kind:'press',side,x:at,id:book.id,y:book.y,contact:travel>=space}};
  }};
}

export function arrangeRow(items,book,solver,config){
  const occupied=items.some(p=>p.parked&&p.id!==book.id);
  let x=book.x,y=book.y,current=items,carrying=null;
  function lift(){
    if(occupied)return null;
    carrying??=carryBook(current,book,config,y);
    return carrying.move(x,y);
  }
  return {lift,move(nextX,nextY){
    x=nextX;y=nextY;
    // Plain lateral travel is always a push. A long press or a deliberate
    // pull past the front lip starts an independent, reversible gesture.
    if(carrying||book.parked||(!occupied&&y>=400&&y-book.y>=60))return lift();
    const view=solver.move(x,y);
    current=view.items;
    return view;
  }};
}
