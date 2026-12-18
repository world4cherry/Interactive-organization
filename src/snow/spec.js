import original from './levels/original.json' with {type:'json'};

// Lengths in miniature-world units. Layout x/y map to Three x/z.
export const TRACK=4.55, HALF=.5, PARK=1.75, RADIUS=6.55, PARK_MIN=1.56, PARK_MAX=2.58;
export const BOARD=Object.freeze({track:TRACK,half:HALF,from:PARK_MIN,to:PARK_MAX,radius:RADIUS});
function prefab(kind,w,h,depth,shape='box'){
  return Object.freeze({kind,z:0,w,h,depth,shape,type:'wood'});
}
export const PREFABS=Object.freeze({
  station:prefab('station',2.35,1.62,2.3),
  cottage:prefab('cottage',1.78,1.65,2.5),
  pine:prefab('pine',1.64,1.64,2.9,'ball'),
  snowman:prefab('snowman',1.32,1.32,1.85,'ball'),
  gift:prefab('gift',1.25,1.19,1.45),
  deer:prefab('deer',1.42,.84,1.50)
});
export const NAMES=Object.freeze({station:'钟楼车站',cottage:'小木屋',pine:'星星树',snowman:'围巾雪人',gift:'礼物盒',deer:'小驯鹿'});
export const instance=({id,kind,x,y,angle})=>({...PREFABS[kind],id,x,y,angle});
export const TOYS=Object.freeze(original.items.map(item=>Object.freeze(instance(item))));
