// Build and the browser publish exactly the same player, including in offline mode.
// Insert data only into the non-executable JSON node; neither the DOM of the
// editor nor the playtest's state are ever serialized.
const slot='<script id="snow-level" type="application/json">null</script>';
export function publish(player,level,preview=false){
 if(!player.includes(slot))throw Error('缺少播放器模板，请重新打开工坊');
 const data=JSON.stringify({level,preview}).replace(/</g,'\\u003c');
 return player.replace(slot,()=>slot.replace('>null<',()=> '>'+data+'<'));
}
