import {mountPlay} from '../play.js';
import {buttons} from '../shelf/buttons.js';
import {contactFeedback} from '../shelf/contact.js';
import {readingStage} from '../reading/stage.js';
import {initPhysics} from '../reading/physics.js';
import {arrangement} from './scene.js';
import {controls} from './interaction.js';
import {readParams} from './tuning.js';

initPhysics().then(()=>{
 const settings=readParams();
 window.s1=mountPlay({
  scene:arrangement(settings),createStage:c=>readingStage(c,{localGrip:true}),buttons,
  storageKey:'tidy.arrange.session.14',build:'M2-S1.4.1',
  holdMs:()=>settings.hold,feedback:contactFeedback,bindControls:ctx=>controls(ctx,settings),
  material:'book',surface:'wood',
  labels:{title:'午后书架',section:'书房 · 01',room:'我的书房',done:'书房已收好',open:'整理书架',continue:'继续整理'}
 });
}).catch(error=>{
 const alert=document.getElementById('error');
 alert.textContent='暂时无法打开书房，请使用支持 WebGL 2 和 WebAssembly 的浏览器。';
 alert.hidden=false;
 console.error(error);
});
