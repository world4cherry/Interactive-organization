import {icon} from './icons.js';
const paths={
 home:'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
 back:'M9 5 3 11l6 6M4 11h10q7 0 7 8',
 bulb:'M9 17c0-3-4-4-4-8a7 7 0 0 1 14 0c0 4-4 5-4 8zM10 20h4m-3 2h2',
 glint:'M9 5c0 4-3 8-7 8 4 0 7 4 7 8 0-4 3-8 7-8-4 0-7-4-7-8zM18 2v7m-3.5-3.5h7M19 16v5m-2.5-2.5h5',
 book:'M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14',
 skip:'M4 5v14l12-7zM20 5v14',
 replay:'M6 6a8.5 8.5 0 1 1-2 9M5 2v6h6M11 9l4 3-4 3z',
 check:'m4 12 5 5 11-11'
};
export function buttons(){
 for(const el of document.querySelectorAll('[data-icon]')){
  const id=el.dataset.icon;
  el.innerHTML=paths[id]?'<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none" d="'+paths[id]+'"/></svg>':icon(id)
 }
}
