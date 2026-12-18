const fs=require('node:fs'),path=require('node:path');
process.chdir(__dirname);
const read=f=>fs.readFileSync(f,'utf8');
const {publish}=require('./src/snow/publication.js');
const targets={
 snow:{dir:'src/snow',css:['snow.css'],out:'snow.html'},
 studio:{dir:'src/studio',css:['studio.css'],out:'studio.html'},
 drawing:{dir:'src/drawing',css:['drawing.css'],out:'drawing.html'},
 lab:{dir:'src',css:['style.css','lab.css'],out:'index.html'},
 shelf:{dir:'src/shelf',css:['style.css','tuning.css'],out:'shelf.html'},
 reading:{dir:'src/reading',css:['../shelf/style.css','../shelf/tuning.css','reading.css'],out:'reading.html'},
 arrange:{dir:'src/arrange',css:['../shelf/style.css','../shelf/tuning.css','../reading/reading.css','arrange.css'],out:'arrange.html'}
};
function build({dir,css,out},player){
 const source=require('esbuild').buildSync({entryPoints:[dir+'/app.js'],platform:'browser',format:'iife',bundle:true,write:false,target:'es2022',minify:true,legalComments:'inline',loader:{'.glb':'binary','.png':'dataurl'}}).outputFiles[0].text;
 const html=read(dir+'/index.html').replace('/*CSS*/',()=>css.map(f=>read(dir+'/'+f)).join('\n')).replace('/*JS*/',()=> '/* Three.js\n'+read(path.resolve(require.resolve('three'),'../../LICENSE'))+'*/\n'+source.replace(/<\/script/gi,'<\\/script'));
 const page=['reading.html','arrange.html'].includes(out)?html.replace('</head>',()=>'<script type="text/plain" id="rapier-license">Rapier 2D · @dimforge/rapier2d-compat\n'+read('licenses/rapier.txt')+'</script></head>'):html;
 let offline=page;
 if(out==='snow.html'||out==='snow-editor.html'){
   const editor=out==='snow-editor.html'?'\n'+read('licenses/three-editor.txt'):'';
   const credits='Rapier 3D · @dimforge/rapier3d-compat\n'+read('licenses/rapier.txt')+'\n'+read('licenses/kenney-snow.txt')+editor;
   offline=page.replace('</head>',()=>'<script type="text/plain" id="credits">'+credits.replace(/<\/script/gi,'<\\/script')+'</script></head>');
 }
 if(player)offline=offline.replace('/*PLAYER*/',()=>JSON.stringify(player).replace(/</g,'\\u003c'));
 fs.writeFileSync(out,offline);console.log(out,Buffer.byteLength(offline));
 return offline;
}
function workshop(){
 const player=build(targets.snow);
 const aurora=publish(player,JSON.parse(read('src/snow/levels/aurora.json')));
 fs.writeFileSync('aurora.html',aurora);console.log('aurora.html',Buffer.byteLength(aurora));
 build({dir:'src/snow-editor',css:['editor.css'],out:'snow-editor.html'},player);
}
const target=process.argv[2];
if(!target||target==='editor'){
 workshop();
 if(!target)Object.entries(targets).forEach(([key,t])=>{if(key!=='snow')build(t)});
}
else if(Object.hasOwn(targets,target))build(targets[target]);
else throw new Error('Unknown build target '+target);
