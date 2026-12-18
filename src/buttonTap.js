export function bindButtonTap(){
 // After a fast canvas stroke some touch stacks deliver pointerup but
 // suppress the next click. Dispatch one tap for a short, in-bounds touch
 // and consume only its compatibility click. Keep keyboard clicks native.
 let tap,handled;
 document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary)return;
  handled=tap=null;
  const button=e.target.closest('button:enabled');
  if(button&&e.pointerType==='touch')tap={button,id:e.pointerId,x:e.clientX,y:e.clientY};
 },true);
 document.addEventListener('pointercancel',e=>{if(tap?.id===e.pointerId)tap=null},true);
 document.addEventListener('pointerup',e=>{
  if(tap?.id!==e.pointerId)return;
  const {button,x,y}=tap;tap=null;
  if(Math.hypot(e.clientX-x,e.clientY-y)>12||
     !button.contains(document.elementFromPoint(e.clientX,e.clientY)))return;
  // A tap can replace its own button (watch -> skip, open -> edit).
  // The browser may retarget the compatibility click to its replacement.
  handled={x:e.clientX,y:e.clientY,time:e.timeStamp};
  button.click();
 },true);
 document.addEventListener('click',e=>{
  if(!handled||!e.isTrusted||!e.detail||e.timeStamp-handled.time>700||
    Math.hypot(e.clientX-handled.x,e.clientY-handled.y)>18)return;
  e.preventDefault();e.stopImmediatePropagation();handled=null;
 },true);
}
