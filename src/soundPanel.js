import {materials, pairKey, pairDefaults, defaults, ranges} from './foley.js';

const css=`
.sound-mix{display:grid;gap:6px;min-width:0;font-size:12px;line-height:1.45}
.sound-mix .snd-choose,.sound-mix .snd-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
.sound-mix .snd-head{font-size:13px}
.sound-mix .snd-head button{font-size:12px;padding:5px;color:var(--teal)}
.sound-mix .snd-choose select{width:0;flex:1;min-width:0;padding:4px 6px;height:36px}
.sound-mix .snd-play{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.sound-mix .snd-play button{font-size:12px;min-height:35px;border-radius:11px;background:#dcefe5;color:#146858}
.sound-mix .snd-play button:active{background:#b0e8d8}
.sound-mix .snd-gain{font-size:11px;color:#79502d;font-variant-numeric:tabular-nums;min-height:1.5em}
.sound-mix label{display:grid;grid-template-columns:5.25em minmax(0,1fr) 3.8em;gap:6px;align-items:center;margin:2px 0}
.sound-mix output{text-align:right;font-variant-numeric:tabular-nums;color:var(--teal)}
.sound-mix .snd-all{border-top:1px dashed #d8c7b4;padding-top:6px}
`;
const examples={
  soft:['轻碰','hit',.14,.2],hard:['重碰','hit',.91,.78],drop:['放下','drop',.62,.6],
  slide:['轻滑','slide',.34,.4],squeeze:['挤压','squeeze',.81,.78],chain:['连锁第二响','hit',.91,.78,1]
};
export function mountSound(el,audio,onChange,onPreview){
  const options=Object.entries(materials).map(([k,m])=>'<option value="'+k+'">'+m.name+'</option>').join('');
  function controls(keys){
    return keys.map(k=>{
      const [label,min,max]=ranges[k];
      return '<label><span>'+label+'</span><input aria-label="'+label+'" data-sound="'+k+
        '" type="range" min="'+min+'" max="'+max+'"><output></output></label>';
    }).join('');
  }
  el.innerHTML=`<style>${css}</style>
    <div class="sound-mix">
      <div class="snd-head"><b>材质试听</b><button type="button" data-sound-reset="pair">还原这组</button></div>
      <div class="snd-choose"><select aria-label="材质一" id="soundA">${options}</select> × <select aria-label="材质二" id="soundB">${options}</select></div>
      <div class="snd-play">${Object.entries(examples).map(([k,[name]])=>'<button type="button" data-audition="'+k+'">'+name+'</button>').join('')}</div>
      <div role="status" class="snd-gain">两种材质互换后，共用同一组调节。</div>
      <div>${controls(['gain','bright'])}</div>
      <div class="snd-head snd-all"><b>全场音效</b><button type="button" data-sound-reset="global">还原全场参数</button></div>
      <div>${controls(['chain','absorb','rub','merge'])}</div>
    </div>`;
  const $=sel=>el.querySelector(sel);
  const a=$('#soundA'),b=$('#soundB'),status=$('.snd-gain');
  a.value='cloth';b.value='book';
  const key=()=>pairKey(a.value,b.value);
  const sliders=Array.from(el.querySelectorAll('[data-sound]'));
  function sync(){
    const all=audio.read(),values={...all,...(all.pairs[key()]||pairDefaults())};
    for(const slider of sliders){
      const k=slider.dataset.sound,v=values[k],[,min,max,unit]=ranges[k];
      slider.value=v;
      slider.style.setProperty('--at',(100*(v-min)/(max-min))+'%');
      slider.nextElementSibling.textContent=v+unit;
      slider.setAttribute('aria-valuetext',v+unit);
    }
    status.textContent='两种材质互换后，共用同一组调节。';
  }
  function save(config){
    const actual=audio.configure(config);
    sync();
    onChange?.(actual);
  }
  a.onchange=b.onchange=sync;
  for(const slider of sliders)slider.oninput=()=>{
    const config=audio.read(),k=slider.dataset.sound,v=Number(slider.value);
    if(k==='gain'||k==='bright'){
      const pair=config.pairs[key()]??=pairDefaults();
      pair[k]=v;
    }else config[k]=v;
    save(config);
  };
  $('[data-sound-reset="pair"]').onclick=()=>{
    const config=audio.read();
    delete config.pairs[key()];
    save(config);
  };
  $('[data-sound-reset="global"]').onclick=()=>save({...defaults(),pairs:audio.read().pairs});
  for(const button of el.querySelectorAll('[data-audition]'))button.onclick=()=>{
    const [label,event,force,pressure,depth=0]=examples[button.dataset.audition];
    audio.unlock();
    const record=audio.trigger({type:a.value,other:b.value,driver:'book',event,force,pressure,depth,
      preview:true,frame:(globalThis.lab?.read?.().frame??0)+1});
    status.textContent=(depth?'书册传力 · ':'')+label+' · '+(record.suppressed||('峰值 '+(record.gain*100).toFixed(2)+'%'));
    onPreview?.(record);
  };
  sync();
  return {sync};
}

