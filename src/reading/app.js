import {mountPlay} from '../play.js';
import {buttons} from '../shelf/buttons.js';
import {contactFeedback} from '../shelf/contact.js';
import {readingStage} from './stage.js';
import {bindReading} from './controls.js';
import {readSettings} from './tuning.js';
import {createReading} from './rules.js';
import {initPhysics} from './physics.js';

initPhysics().then(()=>{
 const settings=readSettings();
 window.s1=mountPlay({
  scene:createReading(settings),createStage:readingStage,buttons,
  storageKey:'tidy.reading.session.13',build:'M2-S1.3',
  holdMs:180,feedback:contactFeedback,bindControls:ctx=>bindReading(ctx,settings),
  material:'book',surface:'wood',
  labels:{title:'午后书架',section:'书房 · 01',room:'我的书房',done:'书房已收好',open:'整理书架',continue:'继续整理'}
 });
}).catch(error=>{
 const alert=document.getElementById('error');
 alert.textContent='暂时无法打开书房，请使用支持 WebGL 2 和 WebAssembly 的浏览器。';
 alert.hidden=false;
 console.error(error);
});
