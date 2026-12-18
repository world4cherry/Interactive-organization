const paths={
 camera:'M3 6h5l1-2h6l1 2h5v14H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 lines:'M6 3v18M3 17h18M10 5h9v8h-9z',
 sound:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
 hand:'M8 13V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-7 7h-1c-3 0-5-2-9-8-1-2 1-3 2-2l3 2',
 undo:'M9 4 3 10l6 6M4 10h10a6 6 0 0 1 0 12h-3',reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
 tune:'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 close:'M5 5l14 14M5 19 19 5',down:'M12 3v12m-6-6 6 6 6-6M4 16v4h16v-4',
 up:'M12 16V3M6 9l6-6 6 6M4 16v4h16v-4',pulse:'M2 12h5l3-8 4 16 3-8h5',
 volume:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6'
};
const art={
 tray:'<rect x="1" y="12" width="38" height="21" rx="6" fill="#ae5934"/><rect x="2" y="9" width="36" height="21" rx="6" fill="#e29a55"/><rect x="5" y="11" width="30" height="16" rx="4" fill="#ffd790"/><ellipse cx="17" cy="18" rx="9" ry="5" fill="#c67e47"/><rect x="10" y="9" width="14" height="10" rx="3" fill="#fffbdf"/><ellipse cx="17" cy="9" rx="7" ry="4" fill="#fef1cd"/><ellipse cx="17" cy="9" rx="5" ry="2.5" fill="#ae6335"/><circle cx="28" cy="20" r="4" fill="#69b394"/>',
 stack:['#e87d56','#f1b73e','#159680'].map((c,i)=>'<rect x="'+(3+i*3)+'" y="'+(25-i*10)+'" rx="3" width="'+(34-i*5)+'" height="10" fill="'+c+'"/><rect x="'+(7+i*3)+'" y="'+(28-i*10)+'" rx="1.5" width="'+(30-i*5)+'" height="5" fill="#fff3cb"/>').join(''),
 mix:'<path d="M5 17 20 4 35 17v17H5z" fill="#f7b657"/><path d="M2 17 20 3l18 14" stroke="#c6633d" stroke-width="5"/><rect x="14" y="19" width="12" height="16" rx="5" fill="#fef6d6"/><circle cx="22" cy="27" r="1.6" fill="#8b4c33"/>',
 books:['#159680','#f07855','#e6ab38'].map((c,i)=>'<rect x="'+(4+11*i)+'" y="'+(4+i*3)+'" width="10" height="'+(31-i*3)+'" rx="2.5" fill="'+c+'"/><rect x="'+(6+11*i)+'" y="23" width="6" height="3" fill="#fff2ba"/>').join(''),
 cases:'<g transform="rotate(-20 20 20)"><rect x="3" y="10" width="34" height="20" rx="6" fill="#da614e"/><rect x="3" y="8" width="34" height="17" rx="6" fill="#ff9870"/><path d="M6 14h28" stroke="#ffe195" stroke-width="2"/><circle cx="13" cy="16" r="3.5" fill="#fff4be"/></g>',
 pens:'<g transform="rotate(36 20 20)"><path d="M12 2h15v27l-7 10-8-10z" fill="#ffcf6a"/><rect x="12" y="2" width="15" height="6" rx="2" fill="#f68078"/><path d="M12 9h15" stroke="#419f96" stroke-width="4"/><path d="M12 28h15l-7 11z" fill="#e0a874"/><path d="m17 35 3 4 3-4" fill="#694028"/></g>',
 glass:'<path d="M29 13q16 5-1 14" fill="none" stroke="#61998e" stroke-width="4"/><rect x="6" y="7" width="24" height="27" rx="7" fill="#fff2c6" stroke="#77aaa3" stroke-width="2"/><rect x="9" y="13" width="18" height="18" rx="5" fill="#f4ae47"/><ellipse cx="18" cy="12" rx="10" ry="4" fill="#ffc24c"/><path d="M12 16v9" stroke="#fff7d3" stroke-width="3"/><circle cx="24" cy="9" r="5" fill="#dbe766"/>',
 cloth:'<g transform="rotate(12 20 20)"><rect x="3" y="5" width="34" height="30" rx="9" fill="#e48483"/><rect x="5" y="6" width="30" height="26" rx="8" fill="#ffa99d"/><path d="M20 26C3 15 18 9 20 16c5-8 16 0 0 10" fill="#fff2d4"/></g>'
};
export function icon(id){
 const svg=art[id]??(id==='paw'?'<g fill="currentColor"><ellipse cx="5" cy="11" rx="2.4" ry="3.5"/><ellipse cx="10" cy="6" rx="2.45" ry="3.6"/><ellipse cx="16" cy="6" rx="2.45" ry="3.4"/><ellipse cx="20.4" cy="11.8" rx="2.4" ry="3.3"/><path d="M6 16q6-11 13 0 4 7-5 5Q2 24 6 16"/></g>':id==='play'?'<path fill="currentColor" d="M4 2v20l18-10z"/>':'<path fill="none" stroke="currentColor" stroke-width="2.3" d="'+paths[id]+'"/>');
 return '<svg aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 '+(art[id]?'40 40':'24 24')+'">'+svg+'</svg>'
}
