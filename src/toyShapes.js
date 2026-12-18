import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// 仅合并同一刚体、同材质的不透明部件。可拖动车辆之间不合并，动画节点也独立保留。
export function batchSolid(T,root) {
  const batches=new Map();
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  root.traverse(o=>{
    if(!o.isMesh || o.material.transparent || o.material.map || o.material.vertexColors) return;
    const key=[o.material.uuid,o.castShadow,o.receiveShadow].join('/');
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(o);
  });
  for(const batch of batches.values()) {
    if(batch.length<2) continue;
    const parts=batch.map(o=>{
      const geo=o.geometry.clone();
      geo.deleteAttribute('uv');
      if(!geo.index) geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
      return geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    });
    const first=batch[0],joined=new T.Mesh(mergeGeometries(parts),first.material);
    joined.castShadow=first.castShadow;
    joined.receiveShadow=first.receiveShadow;
    for(const item of batch) item.removeFromParent();
    root.add(joined);
  }
}

// 书册、汽车和花圃共用的实体造型工具。只在当前关复用几何，避免跨关共享可变状态。
export function toyShapes(K, detail=1) {
  const {T, mesh, mat} = K;
  const PI = Math.PI, sides = [-1, 1];
  const ivory = '#fff4d9', gilt = mat('#ffd27a', .24, .49);
  const rubber = '#233146', sun = '#ffae27', rose = '#ff725c';
  const daisyWhite = '#fff9e7', milkGreen = '#99e574';

  // 徽章和花圃里有较多小零件，按投影尺寸复用三档球面细分。
  const spheres = new Map();
  function ball(parent,x,y,z,rx,ry,rz,color,rough=.4,metal=0) {
    const size = Math.max(rx,ry,rz);
    const n=Math.max(8,Math.round(detail*(size<8?12:size<23?18:24)));
    if(!spheres.has(n)) spheres.set(n,new T.SphereGeometry(1,n,n*2/3));
    const o=mesh(parent,spheres.get(n),color,x,y,z,rough,metal);
    o.scale.set(rx,ry,rz);
    return o;
  }

  // 沿 Z 方向放样。每个截面依次给出高度、中心 X、宽、高、平面圆角。
  // 用截面切线求法线，弧面高光在书脊、车身和风挡处连续。
  function loft(parent, sections, color, rough = .34, metal = 0) {
    const steps = 7, count = (steps + 1) * 4;
    const xyz = [], normals = [], indices = [];
    function at([z, x, w, h, r], quadrant, c, s) {
      const u = quadrant === 0 || quadrant === 3 ? 1 : -1;
      const v = quadrant < 2 ? 1 : -1;
      return [x + u * (w/2 - r) + r*c, v * (h/2 - r) + r*s, z];
    }
    sections.forEach((section, i) => {
      for (let j = 0; j < count; j++) {
        const q = Math.floor(j/(steps+1));
        const a = PI/2 * (q + (j % (steps+1))/steps);
        const c = Math.cos(a), s = Math.sin(a);
        xyz.push(...at(section, q, c, s));
        if (i === 0 || i === sections.length-1) normals.push(0, 0, i ? 1 : -1);
        else {
          const lo = at(sections[i-1], q, c, s), hi = at(sections[i+1], q, c, s);
          const slope = -((hi[0]-lo[0])*c + (hi[1]-lo[1])*s)/(hi[2]-lo[2]);
          const d = Math.hypot(1, slope);
          normals.push(c/d, s/d, slope/d);
        }
        if (i > 0) {
          const u = i*count+j, v = i*count+(j+1)%count;
          indices.push(u-count, v-count, v, u-count, v, u);
        }
      }
    });
    const last = count*(sections.length-1);
    for (let j = 1; j < count-1; j++) indices.push(0,j+1,j, last,last+j,last+j+1);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return mesh(parent, geo, color, 0, 0, 0, rough, metal);
  }

  // 小型珐琅饰件和黄铜镶边。
  function emboss(parent, shape, z, color, bevel = 1.4, depth = 1.5, rough = .31) {
    const g = new T.ExtrudeGeometry(shape, {depth, curveSegments: 7,
      bevelSegments: 3, bevelThickness: bevel, bevelSize: bevel, bevelEnabled: true});
    return mesh(parent, g, color, 0, 0, z, rough);
  }
  function polygon(parent, vertices, z, color, edge = 1.5, depth = 1.8) {
    const s = new T.Shape(vertices.map(([x,y]) => new T.Vector2(x,y)));
    s.closePath();
    return emboss(parent, s, z, color, edge, depth);
  }
  function petal(parent, x, y, z, rx, ry, rz, angle, color) {
    const p = ball(parent, x, y, z, rx, ry, rz, color, .34);
    p.rotation.z = angle;
    return p;
  }
  function daisy(parent, x, y, z, r, count = 6) {
    for (let j = 0; j < count; j++) {
      const a = j * 2*PI/count;
      petal(parent, x+r*.55*Math.cos(a), y+r*.55*Math.sin(a), z,
        r*.47, r*.286, r*.23, a, daisyWhite);
    }
    ball(parent, x, y, z+r*.16, r*.38, r*.38, r*.26, sun, .28);
  }
  function glint(parent, x, y, z, size, col = gilt) {
    const shape = new T.Shape();
    shape.moveTo(x, y+size);
    for (let i=0; i<4; i++) {
      const a = (i+1)*PI/2;
      shape.quadraticCurveTo(x+.12*size*(Math.sin(a)+Math.cos(a)),
        y+.12*size*(Math.sin(a)-Math.cos(a)), x+.84*size*Math.sin(a), y+size*Math.cos(a));
    }
    return emboss(parent, shape, z, col, .72, 1.1);
  }

  return { PI, sides, ivory, gilt, rubber, sun, rose, daisyWhite, milkGreen, ball, loft, emboss, polygon, petal, daisy, glint };
}
