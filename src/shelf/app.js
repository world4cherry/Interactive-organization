import {mountPlay} from '../play.js';
import {shelfStage} from './stage.js';
import {shelf} from './definition.js';
import {buttons} from './buttons.js';
import {bindLeanPanel} from './leanPanel.js';
import {contactFeedback} from './contact.js';

window.s1=mountPlay({
 scene:shelf,createStage:shelfStage,buttons,
 storageKey:'tidy.shelf.session.1',build:'M2-S1.2',
 holdMs:180,feedback:contactFeedback,bindControls:bindLeanPanel,
 material:'book',surface:'wood',
 labels:{title:'午后书架',section:'书房 · 01',room:'我的书房',done:'书架已收好',open:'整理书架',continue:'继续整理'}
});
