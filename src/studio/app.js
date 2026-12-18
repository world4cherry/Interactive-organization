import {mountPlay} from '../play.js';
import {buttons} from '../playButtons.js';
import {bindButtonTap} from '../buttonTap.js';
import {studioScene,storageKey,previousKey} from './scene.js';
import {studioStage} from './stage.js';
import {studioControls} from './controls.js';
import {preferences} from './tuning.js';
import {contactSound} from './sound.js';

const blind=new URLSearchParams(location.search).get('blind')==='1';
const prefs=preferences(storageKey,blind,previousKey);
const scene=studioScene(prefs.p);
bindButtonTap();
window.s2=mountPlay({
 scene,storageKey,buttons,build:'M2-S2.2.2',
 createStage:canvas=>studioStage(canvas,prefs,scene),
 bindControls:ctx=>studioControls(ctx,prefs),
 feedback:contactSound,holdMs:()=>prefs.p.hold,material:'pencil',surface:'wood',
 watchMs:3600,reducedMs:1100,
 labels:{title:'午后画桌',section:'画室 · 02',done:'画桌已收好',room:'我的画室',
  home:s=>s.draft?'画室 · 已留书签':s.saved?'画室 · 已收好':'画室 · 02',
  continue:'继续整理',open:'整理画桌',discard:'离开后会放弃这次调整，画桌将恢复到最初的摆法。'}
});
