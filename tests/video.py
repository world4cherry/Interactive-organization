"""Record the original app at a controlled 30 fps. Only annotations and pointer tracking are added."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import math,base64,subprocess,json
root=Path(__file__).resolve().parents[1]
dest=root/'evidence'/'clips'
dest.mkdir(exist_ok=True,parents=True)
init="""(()=>{
 let counter=0,next=1;const queue=new Map;
 window.samples=[];window.rate=48000;
 window.requestAnimationFrame=f=>{queue.set(next,f);return next++};
 window.cancelAnimationFrame=id=>queue.delete(id);
 performance.now=()=>counter*1000/30;
 window.advance=()=>{counter++;let q=[...queue.values()];queue.clear();for(const f of q)f(performance.now())};
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  const buf=this.buffer;
  if(buf&&buf.length>2){
   const v=buf.getChannelData(0),offset=Math.floor(buf.sampleRate*counter/30);
   window.rate=buf.sampleRate;
   for(let k=0;k<v.length;k++)samples[offset+k]=(samples[offset+k]||0)+v[k];
  }
  return start.apply(this,args)
 }
})();"""
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 p=b.new_page(viewport={'width':1280,'height':800})
 p.add_init_script(script=init)
 errors=[]
 p.on('pageerror',lambda e:errors.append(e.stack))
 p.goto((root/'index.html').as_uri())
 p.evaluate("""()=>{
 const style=document.createElement('style');
 style.textContent='#mark{position:fixed;z-index:5;pointer-events:none;width:24px;height:24px;background:#fff9;border:2px solid #fff;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 6px #874a2155} #flag{position:fixed;top:143px;left:20px;border-radius:18px;font-size:15px;font-weight:700;padding:8px 16px;z-index:4;pointer-events:none;background:#274540ee;color:white}';
 document.head.append(style);
 const dot=document.createElement('div');dot.id='mark';document.body.append(dot);dot.hidden=true;
 const flag=document.createElement('div');flag.id='flag';flag.hidden=true;document.body.append(flag);
 document.addEventListener('pointerdown',e=>{dot.hidden=false;dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px'},true);
 document.addEventListener('pointermove',e=>{dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px'},true);
 document.addEventListener('pointerup',()=>dot.hidden=true,true);
 }""")
 cdp=p.context.new_cdp_session(p);frame=0;cue=[]
 def wait(n):
  global frame
  for _ in range(n):
   p.evaluate('advance()')
   data=cdp.send('Page.captureScreenshot',{'format':'jpeg','quality':94,'optimizeForSpeed':True,'fromSurface':True})
   (dest/('%04d.jpg'%frame)).write_bytes(base64.b64decode(data['data']));frame+=1
 def label(text):
  cue.append((frame,text))
  p.evaluate('txt=>{flag.textContent=txt;flag.hidden=!txt}',text)
 def click(sel):
  box=p.locator(sel).bounding_box()
  p.mouse.click(box['x']+box['width']*.5,box['y']+box['height']*.5)
 def xy(x,y,z=32):return p.evaluate('v=>lab.xy(...v)',[x,y,z])
 def drag(x,y,tx,ty,z=32,n=31,pause=10):
  a,c=xy(x,y,z);u,v=xy(tx,ty,z)
  p.mouse.move(a,c);p.mouse.down();wait(7)
  for f in range(n):
   t=(1-math.cos((f+1)*math.pi/n))*.5;p.mouse.move(a+(u-a)*t,c+(v-c)*t);wait(1)
  wait(pause);p.mouse.up();wait(12)
 def state():return p.evaluate('lab.read()')
 def step(s,t):
  print(frame,s,flush=True);click('[data-scene='+s+']');label(t);wait(13)
 wait(26);click('[data-mode=lift]');click('#angle')
 click('[data-tab=viewTab]')
 step('stack','01　拿起越过物件，叠好三本书')
 drag(426,187,193,237);drag(627,187,193,237)
 drag(676,398,193,237,20,39)
 assert state()['items'][3]['z']==150,state()['items']
 wait(15);label('02　推底层一起走，撤销一次还原整摞');click('[data-mode=push]')
 drag(104,310,420,309);wait(11)
 assert state()['items'][0]['x']>400
 click('#undo');wait(13)
 click('[data-mode=lift]');step('tray','03　杯子放入托盘，再把整盘端走')
 drag(749,124,326,222,47)
 assert state()['items'][2]['support']=='tray0'
 drag(216,347,288,307,11)
 assert state()['steps']==2
 click('[data-camera="69"]');click('[data-mode=push]');wait(9)
 step('books','04　取第二本书的底边，逐本下对齐')
 click('[data-tab=lineTab]');wait(8);click('#sample');wait(10)
 p.mouse.click(*xy(280,270,33));wait(12)
 for x,y in [(130,281),(500,288),(650,276.5)]:drag(x,270,x,y,33,16,4)
 assert all(abs(a['y']+a['h']/2-400)<.01 for a in state()['items'])
 wait(20);click('#ruler');click('[data-tab=soundTab]')
 step('mix','05　软垫推书，后面的碰声逐次减弱')
 drag(729,148,514,148,46,38);click('#undo');wait(10)
 label('06　换成软垫推杯，听到真实接触才发声')
 drag(729,148,729,300,45,38)
 wait(10);click('#undo');wait(12)
 label('07　同样的力度，对照软垫碰杯与玻璃互碰')
 p.select_option('#soundA','cloth');p.select_option('#soundB','cup');wait(10)
 click('[data-audition=hard]');wait(28)
 p.select_option('#soundA','cup');wait(9);click('[data-audition=hard]');wait(30)
 click('[data-tab=viewTab]');label('08　切换机位，保留自己的摆法')
 for d in [90,45,30,69]:
  click('[data-camera="'+str(d)+'"]');wait(24)
 label('');wait(13)
 raw=p.evaluate("""()=>{let arr=new Int16Array(samples.length);samples.forEach((v,i)=>arr[i]=Math.round(Math.min(.98,Math.max(-.98,v*2.4))*32767));let s='';new Uint8Array(arr.buffer).forEach(n=>s+=String.fromCharCode(n));return btoa(s)}""")
 (dest/'audio.pcm').write_bytes(base64.b64decode(raw))
 rate=p.evaluate('rate')
 (dest/'meta.json').write_text(json.dumps(dict(frames=frame,rate=rate,chapters=cue),ensure_ascii=False),'utf8')
 print(frame,rate,errors,flush=True);assert not errors
 b.close()
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','30','-i',str(dest/'%04d.jpg'),'-f','s16le','-ar',str(rate),'-ac','1','-i',str(dest/'audio.pcm'),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-threads','6','-vf','scale=out_range=tv,format=yuv420p','-color_range','tv','-crf','17','-preset','fast','-c:a','aac','-b:a','144k','-af','apad','-t',str(frame/30),'-movflags','+faststart',str(root/'evidence'/'M11.mp4')],check=True)

