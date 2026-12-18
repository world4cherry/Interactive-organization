import {bookBox,separation} from '../reading/physicsShape.js';
import {bounds,checkSurface} from '../reading/surfaces.js';

export const orderDefaults=Object.freeze({front:8,upright:3,lean:15,gap:40,stack:12,row:12});
const limits={front:[2,20],upright:[0,5],lean:[6,20],gap:[10,100],stack:[2,30],row:[2,30]};
export function orderSettings(input={}){
  const result={...orderDefaults};
  for(const [key,[min,max]] of Object.entries(limits)){
    const n=input?.[key];
    if(Number.isFinite(n))result[key]=Math.max(min,Math.min(max,n));
  }
  return result;
}

const front=b=>b.y+b.h/2;
const tilt=b=>Math.abs(b.angle??0);
const flat=b=>Math.abs(tilt(b)-90)<=.05;
const eps=1e-6;
const contact=.1; // Same contact tolerance as the shelf solver, in scene units.

// Find the largest set that already fits one band. The band is shared by
// *all* shelf groups. An empty space must never exempt a protruding spine.
// In a tie prefer the rear set, so the first suggestion is to push in.
function checkFront(row,p,flag){
  const byFront=[...row].sort((a,b)=>front(a)-front(b));
  let best=[];
  for(const a of byFront){
    const band=byFront.filter(b=>front(b)>=front(a)&&front(b)-front(a)<=p.front+eps);
    if(band.length>best.length)best=band;
  }
  if(best.length===row.length)return;
  const low=front(best[0]),high=front(best.at(-1));
  const distance=b=>Math.max(low-front(b),front(b)-high);
  const outside=byFront.filter(b=>!best.includes(b)).sort((a,b)=>distance(b)-distance(a));
  for(const b of outside)flag(b,'front',front(b)>high?'书脊凸出来了，往里推一点':'书脊缩进去了，往外拉一点');
}

function shelfGroups(row,p,flag){
  const groups=[];
  let end=-Infinity;
  for(const b of row){
    const {left,right}=bookBox(b);
    if(left-end>p.gap+eps)groups.push([]);
    groups.at(-1).push(b);
    end=Math.max(end,right);
  }
  for(const group of groups){
    const leaning=[];
    for(const b of group){
      if(flat(b)||tilt(b)<=p.upright+eps)continue;
      if(tilt(b)>p.lean+eps){
        flag(b,'lean','这本倾斜太多，扶正或平放');
        continue;
      }
      const supported=group.some(a=>{
        if(a===b||Math.abs(a.y-b.y)>=(a.h+b.h)/2)return false;
        const {depth,nx,nz}=separation(bookBox(b),bookBox(a));
        // Resting on a lower cover can't substitute for a side support.
        return Math.abs(depth)<=contact&&Math.abs(nx)>Math.abs(nz)&&nx*b.angle>0;
      });
      if(!supported)flag(b,'support','这本斜书没有靠住邻书，扶正一点');
      else leaning.push(b);
    }
    const sum=leaning.reduce((n,b)=>n+Math.sign(b.angle),0);
    const direction=Math.sign(sum||leaning[0]?.angle||0);
    for(const b of leaning)if(b.angle*direction<0)flag(b,'direction','让这组斜书朝同一侧靠，或把这本扶正');
  }
  return groups;
}

// Follow actual cover contacts from the bottom up. An imported pose and a
// physics frame need not carry a support id. Check the *whole* pile's span,
// not just adjacent offsets which could cumulatively form a staircase.
function piles(row,zone,p,flag){
  const stacks=[];
  for(const b of row.filter(flat).sort((a,b)=>a.z-b.z)){
    if(Math.abs(b.z-bounds[zone].floor)<=contact){stacks.push([b]);continue}
    const stack=stacks.find(s=>{
      const a=s.at(-1);
      return Math.abs(b.z-bookBox(a).top)<=contact&&
        Math.abs(a.x-b.x)<=a.depth/2&&Math.abs(a.y-b.y)<=a.h/2;
    });
    if(!stack){flag(b,'stack','让这本书平稳地落在书摞上');stacks.push([b]);continue}
    if(stack.some(a=>Math.abs(a.x-b.x)>p.stack+eps||Math.abs(a.y-b.y)>p.stack+eps))
      flag(b,'stack','把这本书与下面的书叠齐');
    stack.push(b);
  }
  return stacks;
}

function deskGroups(desk,p,flag){
  const stacks=piles(desk,'desk',p,flag);
  for(const b of desk)if(!flat(b)){
    flag(b,'flat','桌上的书请平放');
    stacks.push([b]);
  }
  // A single pile can sit anywhere. With several piles, each base needs
  // at least one aligned partner. Compare bases, never two layers in a pile.
  const aligned=(a,b)=>Math.min(Math.abs(a.x-b.x),Math.abs(a.y-b.y))<=p.row+eps;
  const groups=[],remaining=new Set(stacks);
  for(const root of stacks){
    if(!remaining.delete(root))continue;
    const group=[root];
    for(const [a] of group)for(const other of remaining)if(aligned(a,other[0])){
      remaining.delete(other);
      group.push(other);
    }
    if(group.length===1&&stacks.length>1)flag(root[0],'row','让这摞书与旁边的书排成一行或一列');
    groups.push(group.flat());
  }
  return groups;
}

// Pure visual judgement for a pose. The session owns the book manifest
// and validates equilibrium before committing a move.
export function judgeOrder(items,settings={}){
  const p=orderSettings(settings),issues=[],marked=new Set();
  if(!Array.isArray(items)||!items.length||items.some(b=>!b||
      ![b.x,b.y,b.z,b.w,b.h,b.depth,b.angle??0].every(Number.isFinite)))
    return {tidy:false,issues:[{id:null,kind:'invalid',reason:'缺少完整的书本位置'}],groups:[],focus:null};
  function flag(b,kind,reason){
    if(marked.has(b.id))return;
    marked.add(b.id);
    issues.push({id:b.id,kind,reason});
  }
  const shelf=items.filter(b=>b.zone!=='desk').sort((a,b)=>bookBox(a).left-bookBox(b).left||a.z-b.z);
  const desk=items.filter(b=>b.zone==='desk').sort((a,b)=>a.y-b.y||a.x-b.x);
  checkFront(shelf,p,flag);
  const rows=shelfGroups(shelf,p,flag);
  piles(shelf,'shelf',p,flag);
  rows.push(...deskGroups(desk,p,flag));
  if(!issues.length){
    const legal=checkSurface(items);
    if(!legal.valid)flag(items[0],'invalid',legal.reason);
  }
  const groups=rows.map(group=>({ids:group.map(b=>b.id),tidy:group.every(b=>!marked.has(b.id))}));
  return {tidy:!issues.length,issues,groups,focus:issues[0]?.id??null};
}
