export const radians=Math.PI/180;
export const walls=Object.freeze({left:28,right:872});

// The rendering origin is the lowest point of the rotated box. Rapier
// rotates about its centre, and positive rotation there is counterclockwise.
export function bookBox(item){
  const a=(item.angle??0)*radians,c=Math.cos(a),s=Math.sin(a);
  const u=item.w/2,v=item.depth/2;
  const halfX=u*Math.abs(c)+v*Math.abs(s);
  const halfZ=u*Math.abs(s)+v*Math.abs(c);
  return {x:item.x,z:(item.z??0)+halfZ,c,s,u,v,halfX,halfZ,
    left:item.x-halfX,right:item.x+halfX,top:(item.z??0)+halfZ*2};
}

function radius(b,x,z){
  return b.u*Math.abs(b.c*x-b.s*z)+b.v*Math.abs(b.s*x+b.c*z);
}

// Signed SAT overlap, positive for penetration. Axis points from A to B.
export function separation(a,b){
  let depth=Infinity,nx=0,nz=0;
  for(const [x,z] of [[a.c,-a.s],[a.s,a.c],[b.c,-b.s],[b.s,b.c]]){
    const dot=(b.x-a.x)*x+(b.z-a.z)*z;
    const overlap=radius(a,x,z)+radius(b,x,z)-Math.abs(dot);
    if(overlap<depth){
      depth=overlap;
      nx=dot<0?-x:x;
      nz=dot<0?-z:z;
    }
  }
  return {depth,nx,nz};
}

export function penetration(a,b){return separation(bookBox(a),bookBox(b)).depth}

// Rapier tolerates tiny contact errors. Remove those in the output poses
// before a new gesture uses them as exact geometry. Keep the measured
// orientations and use only the minimum separation along each normal.
export function projectContacts(items){
  const boxes=items.map(bookBox);
  function horizontal(i,d){
    const b=boxes[i];
    const v=Math.max(walls.left-b.left,Math.min(walls.right-b.right,d));
    if(v){b.x+=v;b.left+=v;b.right+=v;items[i].x+=v}
    return v;
  }
  for(let i=0;i<items.length;i++)horizontal(i,0);
  for(let pass=0;pass<32;pass++){
    let worst=0;
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j];
      if(b.left>=a.right||a.left>=b.right)continue;
      const {depth,nx,nz}=separation(a,b);
      if(depth<=.00001)continue;
      worst=Math.max(worst,depth);
      if(Math.abs(nz)>Math.abs(nx)){
        const k=nz>0?j:i,add=depth/Math.abs(nz);
        items[k].z+=add;boxes[k].z+=add;
      }else{
        const amount=depth/nx;
        const first=horizontal(i,-amount/2);
        const second=horizontal(j,amount+first);
        horizontal(i,second-first-amount);
      }
    }
    if(worst<.0001)break;
  }
  return items;
}
