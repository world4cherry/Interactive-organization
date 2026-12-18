"""Record the original app at a controlled 30 fps. Only annotations and pointer tracking are added."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import math,base64,subprocess,json,hashlib,tempfile
root=Path(__file__).resolve().parents[1]
out=root/'evidence'/'s12'
out.mkdir(exist_ok=True,parents=True)
scratch=tempfile.TemporaryDirectory()
dest=Path(scratch.name)
digest=lambda:hashlib.sha256((root/'shelf.html').read_bytes()).hexdigest()
build=digest()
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
 p=b.new_page(offline=True,viewport={'width':1280,'height':800})
 p.add_init_script(script=init)
 errors=[]
 p.on('pageerror',lambda e:errors.append(e.stack))
 p.goto((root/'shelf.html').as_uri())
 p.evaluate("""()=>{
 const style=document.createElement('style');
 style.textContent='#mark{position:fixed;z-index:5;pointer-events:none;width:34px;height:34px;background:#fff6;border:2px solid #fff;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 6px #874a2155} #flag{position:fixed;bottom:26px;left:22px;border-radius:18px;font-size:15px;font-weight:700;padding:8px 16px;z-index:4;pointer-events:none;background:#274540ee;color:white}';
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
  assert box,sel
  p.mouse.move(box['x']+box['width']*.5,box['y']+box['height']*.5)
  p.mouse.down();wait(5);p.mouse.up();wait(9)
 def state():return p.evaluate('s1.read()')
 def xy(x,y,z):return p.evaluate('q=>s1.xy(...q)',[x,y,z])
 def drag(i,dx,dy,n=30):
  obj=state()['items'][i]
  x,y,z=obj['x'],obj['y']+88,obj['depth']*.52
  a,c=xy(x,y,z);u,v=xy(x+dx,y+dy,z)
  p.mouse.move(a,c);p.mouse.down()
  p.mouse.move(a+(u-a)*.25,c+(v-c)*.25);wait(3)
  assert state()['held']==obj['id'] and (state()['gesture'] or {}).get('kind')!='carry'
  for f in range(n):
   t=.25+(1-math.cos((f+1)*math.pi/n))*.375
   p.mouse.move(a+(u-a)*t,c+(v-c)*t);wait(1)
  wait(4);p.mouse.up();wait(13)
 def layout():
  s=state()
  assert s['ready']
  return dict(frame=frame,steps=s['steps'],left=s['goal']['left'],right=s['goal']['right'],xy=[[i['x'],i['y']] for i in s['items']])
 def glide(a,b,n):
  for k in range(n):
   t=(1-math.cos((k+1)*math.pi/n))*.5
   p.mouse.move(*[u+(v-u)*t for u,v in zip(a,b)]);wait(1)
 def marker(name):p.screenshot(path=out/(name+'.png'))
 def open_range(id,fraction):
  r=p.locator('#'+id).bounding_box()
  x=r['x']+8+(r['width']-16)*fraction
  p.mouse.move(x,r['y']+r['height']/2);p.mouse.down();wait(4);p.mouse.up();wait(17)
 def order():return [i['index'] for i in sorted(state()['items'],key=lambda a:a['x'])]
 wait(25)
 label('横推一本，邻书跟着走');drag(3,118,0,22)
 assert order()==list(range(7)) and state()['items'][4]['x']>552
 click('#undo');label('把帆船书推齐');drag(3,0,-144,23)
 a=layout();print(a,flush=True)
 label('');click('#watch');wait(106)
 assert state()['phase']=='review' and layout()['xy']==a['xy']
 click('#again');label('往外抽，在架前放一下');drag(3,0,238,26);wait(19)
 assert state()['committed'][3]['parked'] and state()['angles']['book2']>6
 label('');marker('parked')
 click('#settings');wait(7);click('#leanOpen');wait(13)
 assert not state()['paused']
 marker('tuning')
 label('调小角度');open_range('leanAngle',.22)
 label('调宽触发间隙，书本扶正');open_range('leanGap',.97)
 assert abs(state()['angles']['book2'])<.1
 label('恢复默认，看书慢慢斜靠');click('#leanReset');wait(24)
 label('');click('#leanClose');wait(8)
 label('从桌前拿起，对准花朵和橘子之间')
 start=p.evaluate('s1.parkedXY()')
 def placement(x,y):return [a+u-v for a,u,v in zip(start,xy(x,y,0),xy(450,600,0))]
 p.mouse.move(*start);p.mouse.down();wait(6)
 glide(start,placement(190,424),31)
 wait(9);assert state()['gesture']['kind']=='carry'
 label('向里挤，书缝逐渐变宽')
 glide(placement(190,424),placement(190,367),17);wait(5)
 assert 0<state()['gesture']['progress']<1 and state()['gesture']['contact']
 marker('wedge')
 glide(placement(190,367),placement(190,321),16);wait(10)
 p.mouse.up();wait(16)
 assert order()==[0,3,1,2,4,5,6] and not state()['ready']
 label('留给手指的最后一推');drag(3,0,-54,15)
 assert state()['ready']
 label('再摆摆');wait(10)
 # Lift the moon over the row without pressing on its neighbours.
 obj=state()['items'][4]
 x,y,z=obj['x'],obj['y']+86,158
 source=xy(x,y,z);aim=xy(600,y,z);end=xy(600,y-101,z)
 label('也可以直接长按拿起');p.mouse.move(*source);p.mouse.down();wait(8);p.wait_for_timeout(210)
 assert state()['gesture']['kind']=='carry'
 # Put it on the far right and then square its front.
 aim=xy(825,y,z);end=xy(825,y-101,z)
 glide(source,aim,32);wait(8)
 label('挪到最右边，再向里推');glide(aim,end,22);wait(9)
 p.mouse.up();wait(12)
 assert order()==[0,3,1,2,5,6,4] and not state()['ready'],state()['items']
 drag(4,0,-60,15)
 label('');b_layout=layout();print(b_layout,flush=True)
 click('#watch');wait(107)
 assert state()['phase']=='review' and layout()['xy']==b_layout['xy']
 click('#save');wait(30);marker('saved')
 assert state()['phase']=='saved' and layout()['xy']==b_layout['xy']
 assert digest()==build
 raw=p.evaluate("""()=>{let arr=new Int16Array(samples.length);samples.forEach((v,i)=>arr[i]=Math.round(Math.min(.98,Math.max(-.98,v*2.4))*32767));let s='';new Uint8Array(arr.buffer).forEach(n=>s+=String.fromCharCode(n));return btoa(s)}""")
 (dest/'audio.pcm').write_bytes(base64.b64decode(raw))
 rate=p.evaluate('rate')
 (out/'recording.json').write_text(json.dumps(dict(sha256=build,A=a,B=b_layout,frames=frame,rate=rate,chapters=cue),ensure_ascii=False),'utf8')
 print(frame,rate,errors,flush=True);assert not errors
 b.close()
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','30','-i',str(dest/'%04d.jpg'),'-f','s16le','-ar',str(rate),'-ac','1','-i',str(dest/'audio.pcm'),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-threads','6','-vf','scale=out_range=tv,format=yuv420p','-color_range','tv','-crf','17','-preset','fast','-c:a','aac','-b:a','144k','-af','apad','-t',str(frame/30),'-movflags','+faststart',str(out/'demo.mp4')],check=True)



scratch.cleanup()

