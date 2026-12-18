"""Offline capture of the S1.4 shelf. Use --probe to rehearse without writing media."""
from pathlib import Path
import base64
import hashlib
import json
import math
import subprocess
import re
import sys
import tempfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
html = root / 'arrange.html'
out = root / 'evidence' / 's14' / 'film'
probe = '--probe' in sys.argv
fps = 30
digest = lambda: hashlib.sha256(html.read_bytes()).hexdigest()
source = digest()
chapters, errors, shots = [], [], []
frame = 0

# Keep the real UI, input handlers, physics solver, rendering and voices.
# Sample requestAnimationFrame on a 30 Hz timeline, mixing only the buffers
# actually played by the game. Slow screenshot readback cannot desync audio.
hooks = r"""(()=>{
 let frame=0,serial=1;const queue=new Map(),sounds=[],voices=new WeakMap();
 performance.now=()=>frame*1000/30;
 window.requestAnimationFrame=fn=>{queue.set(serial,fn);return serial++};
 window.cancelAnimationFrame=id=>queue.delete(id);
 window.advanceFilm=(steps=1)=>{
   frame+=steps;const next=[...queue.values()];queue.clear();
   for(const f of next)f(performance.now());
   window.paintOverlay?.(frame);
 };
 const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop;
 proto.start=function(...args){
   const result=start.apply(this,args),buf=this.buffer;
   if(buf?.length>2){
     const clip={frame,hz:buf.sampleRate,pcm:buf.getChannelData(0).slice(),end:Infinity};
     sounds.push(clip);voices.set(this,clip);
   }
   return result;
 };
 proto.stop=function(...args){
   const clip=voices.get(this);
   if(clip)clip.end=frame;
   return stop.apply(this,args);
 };
 window.gamePCM=()=>{
   const hz=sounds[0]?.hz||48000,d=new Float32Array(Math.ceil(hz*frame/30));
   for(const s of sounds){
    const a=Math.floor(s.frame*hz/30);
    const count=Math.min(d.length-a,s.pcm.length,Math.round((s.end-s.frame)*hz/30));
    for(let i=0;i<count;i++)d[a+i]+=s.pcm[i];
   }
   let peak=0;
   for(const v of d)peak=Math.max(peak,Math.abs(v));
   const gain=Math.min(8,.8/Math.max(.001,peak)),pcm=new Int16Array(d.length);
   for(let i=0;i<d.length;i++)pcm[i]=Math.round(d[i]*gain*32767);
   const bytes=new Uint8Array(pcm.buffer);
   let s='';
   for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
   return {hz,count:sounds.length,gain,peak,data:btoa(s)};
 };
})();"""
overlay = r"""()=>{
 const css=document.createElement('style');
 css.textContent='#filmTouch,#filmCue{pointer-events:none;position:fixed;z-index:2147483646}'+
 '#filmTouch{width:32px;height:32px;background:#ffffff70;box-shadow:0 1px 9px #6a3d2566;border:2.4px solid #fff;border-radius:50%;transform:translate(-50%,-50%)}'+
 '#filmCue{display:flex;align-items:center;gap:10px;left:32px;bottom:32px;padding:12px 20px;border-radius:26px;background:#174a42ec;color:#fffbe9;font:700 17px/1.3 "Microsoft YaHei",sans-serif;letter-spacing:1px;box-shadow:0 4px 12px #69281227}'+
 '#filmCue::before{content:"";display:block;width:8px;height:8px;border-radius:50%;background:#ffcf78}';
 document.head.append(css);
 const dot=document.createElement('i'),label=document.createElement('div');
 dot.id='filmTouch';label.id='filmCue';
 document.body.append(dot,label);
 let f=0,pressed=false,up=-100,change=-100;
 const locate=e=>{dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px'};
 document.addEventListener('pointerdown',e=>{locate(e);pressed=true},true);
 document.addEventListener('pointermove',e=>{if(pressed)locate(e)},true);
 for(const evt of ['pointerup','pointercancel'])
   document.addEventListener(evt,()=>{pressed=false;up=f},true);
 window.filmCue=text=>{change=f;label.textContent=text};
 window.paintOverlay=frame=>{
  f=frame;
  const t=pressed?0:Math.min(1,(f-up)/8);
  dot.style.opacity=1-t;
  dot.style.transform='translate(-50%,-50%) scale('+(1+.5*t)+')';
  const a=Math.min(1,(f-change)/5);
  label.style.opacity=label.textContent?a:0;
  label.style.transform='translateY('+(1-a)*6+'px)';
 };
 paintOverlay(0);
}"""


def tick(n):
    global frame
    while n>0:
        count = min(n,3) if probe else 1
        page.evaluate('advanceFilm('+str(count)+')')
        if not probe:
            raw = cdp.send('Page.captureScreenshot',dict(format='jpeg',quality=95,fromSurface=True,optimizeForSpeed=True))
            (tmp/f'{frame:04d}.jpg').write_bytes(base64.b64decode(raw['data']))
        frame += count
        n -= count


def read():
    return page.evaluate('s1.read()')


def book(i):
    return next(b for b in read()['items'] if b['id']=='book'+str(i))


def xy(x,y,z):
    return page.evaluate('a=>s1.xy(...a)',[x,y,z])


def center(i):
    pt=page.evaluate('id=>s1.center(id)','book'+str(i))
    assert pt,('book is hidden',i)
    return pt


def cue(text):
    if text:
        chapters.append(dict(frame=frame,time=round(frame/fps,2),label=text))
        print(frame,text,flush=True)
    page.evaluate('s=>filmCue(s)',text)


def wait_idle(linger=12):
    tick(3)
    deadline=frame+fps*9
    while True:
        s=read()
        if not s['busy'] and not s['camera']['moving'] and not s.get('held'):
            break
        if frame>deadline:
            raise AssertionError(('did not settle',s))
        tick(3)
    tick(linger)


def status(name):
    s=read()
    layout=[dict(id=b['id'],zone=b['zone'],x=round(b['x'],2),y=round(b['y'],2),
                 z=round(b['z'],2),angle=round(b.get('angle',0),2)) for b in s['items']]
    shots.append(dict(shot=name,frame=frame,phase=s['phase'],ready=s['ready'],items=layout))
    print(name,frame,s['phase'],s['ready'],[(b['id'],b['zone'],b['angle']) for b in layout],flush=True)


def tap(pt):
    page.mouse.click(*pt)
    tick(6)


def click(selector):
    control=page.locator(selector)
    assert control.is_visible() and control.is_enabled(),selector
    box=control.bounding_box()
    tap([box['x']+box['width']/2,box['y']+box['height']/2])


def glide(a,b,n):
    for i in range(n):
        k=.5-.5*math.cos(math.pi*(i+1)/n)
        page.mouse.move(*[x+(y-x)*k for x,y in zip(a,b)])
        tick(1)


def carry(i,end,n=31):
    start=center(i)
    page.mouse.move(*start)
    page.mouse.down()
    tick(9)
    if (read().get('gesture') or {}).get('kind')!='carry':
        page.wait_for_timeout(230)
        tick(2)
    assert read()['gesture']['kind']=='carry',('pickup',i,read())
    glide(start,end,n)
    tick(5)
    gesture=read()['gesture']
    assert gesture['valid'],('landing',i,gesture)
    page.mouse.up()
    wait_idle()


def stroke(i,v,dx,dy,kind,n=20):
    start=page.evaluate('a=>s1.spot(...a)',['book'+str(i),v])
    end=[start[0]+dx,start[1]+dy]
    offset=5/max(1,math.hypot(dx,dy))
    first=[start[0]+offset*dx,start[1]+offset*dy]
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(*first)
    tick(1)
    glide(first,end,n)
    tick(3)
    s=read()
    pose=book(i)
    gesture=s.get('gesture') or {}
    print('gesture',i,start,end,gesture,pose['angle'],flush=True)
    assert s['held']==pose['id'] and (not kind or gesture.get('kind')==kind),s['held']
    page.mouse.up()
    wait_idle()


def disturbance_zero():
    cue('')
    click('#settings')
    tick(6)
    click('#leanOpen')
    tick(19)
    click('#tabTurn')
    tick(25)
    cue('把抽书扰动调到零')
    click('#tabPhysics')
    tick(14)
    slider=page.locator('#disturbance')
    box=slider.bounding_box()
    a=[box['x']+.57*box['width'],box['y']+.5*box['height']]
    page.mouse.move(*a)
    page.mouse.down()
    glide(a,[box['x'],a[1]],16)
    page.mouse.up()
    assert float(slider.input_value())==0
    tick(13)
    click('#tabOrder')
    cue('前沿、斜度和书摞偏差都能调')
    tick(35)
    cue('')
    click('#leanDone')
    wait_idle(7)


def render():
    tick(25)
    status('start')
    cue('长按蓝书，抽出来放到桌上')
    tick(8)
    carry(3,xy(242,650,-25))
    assert book(3)['zone']=='desk'
    cue('')
    tick(5)
    status('lean')
    if not probe:
        raw=cdp.send('Page.captureScreenshot',dict(format='png',fromSurface=True))
        (tmp/'preview.png').write_bytes(base64.b64decode(raw['data']))
    assert 2<abs(book(2)['angle'])<89
    cue('对准书缝插回去，邻书跟着立起')
    tick(10)
    carry(3,xy(450,250,0),35)
    status('insert')
    assert book(3)['zone']=='shelf' and abs(book(2)['angle'])<1
    cue('撤销插入，试试手动扶正')
    click('#undo')
    wait_idle(17)
    assert abs(book(2)['angle'])>2
    cue('抓住上端，往回拨')
    stroke(2,.9,-105,0,'pivot')
    assert abs(book(2)['angle'])<1
    status('upright')
    disturbance_zero()
    cue('移走两册，腾出横放的空间')
    tick(5)
    carry(4,xy(658,650,-25),23)
    assert book(4)['zone']=='desk'
    base=book(4)
    carry(5,xy(base['x'],base['y'],base['z']+base['w']),25)
    assert book(5)['z']>book(4)['z']+65
    status('stack')
    cue('拨动书顶，让它顺势躺下')
    tick(9)
    stroke(2,.9,137,0,'pivot',22)
    status('fall')
    assert abs(book(2)['angle'])>89
    tick(8)
    cue('抓住端头，向上提')
    tick(8)
    stroke(2,.94,0,-174,'raise',24)
    status('raise')
    assert abs(book(2)['angle'])<1
    cue('把蓝书送回架上')
    tick(8)
    carry(3,xy(450,331,0),27)
    status('proud')
    assert book(3)['zone']=='shelf' and not read()['ready']
    cue('推书脊中部，把前沿排齐')
    tick(8)
    stroke(3,.5,0,xy(450,218,0)[1]-xy(450,book(3)['y'],0)[1],None,13)
    cue('')
    tick(8)
    status('finish')
    assert read()['ready']
    click('#watch')
    tick(109)
    status('review')
    assert read()['phase']=='review'
    click('#save')
    tick(29)
    status('saved')
    assert read()['phase']=='saved'


def encode(audio):
    out.mkdir(exist_ok=True,parents=True)
    (tmp/'game.pcm').write_bytes(base64.b64decode(audio.pop('data')))
    assert audio['count']>0 and audio['peak']>.002, audio
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate',str(fps),
        '-i',str(tmp/'%04d.jpg'),'-f','s16le','-ar',str(audio['hz']),'-ac','1','-i',str(tmp/'game.pcm'),
        '-map','0:v:0','-map','1:a:0','-c:v','libx264','-threads','6','-vf','scale=out_range=tv,format=yuv420p',
        '-color_range','tv','-crf','17','-preset','fast','-c:a','aac','-b:a','144k',
        '-af','apad','-t',str(frame/fps),'-movflags','+faststart',str(tmp/'demo.mp4')],check=True)
    result=subprocess.run(['ffmpeg','-hide_banner','-i',str(tmp/'demo.mp4'),
        '-map','0:v:0','-map','0:a:0','-af','volumedetect','-f','null','-'],
        stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    diagnostic=result.stderr.decode('utf-8',errors='ignore')
    streams=[line.strip() for line in diagnostic.splitlines() if 'Stream #' in line and
             ('Video: h264' in line or 'Audio: aac' in line)]
    decoded=re.findall(r'frame=\s*(\d+)',diagnostic)
    assert len(streams)==2 and decoded and int(decoded[-1])==frame,diagnostic
    assert re.search(r'max_volume: -[0-9.]+ dB',diagnostic),diagnostic
    print('FFmpeg',streams,'WebAudio',audio,flush=True)
    for name in ['demo.mp4','preview.png']:
        (out/name).write_bytes((tmp/name).read_bytes())
    report=dict(source='arrange.html',sha256=source,frames=frame,fps=fps,audio=audio,chapters=chapters,
                shots=shots,streams=streams,errors=errors)
    (out/'recording.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')


with tempfile.TemporaryDirectory() as scratch, sync_playwright() as pw:
    tmp=Path(scratch)
    browser=pw.chromium.launch(channel='msedge',headless=True)
    page=browser.new_page(offline=True,viewport={'width':1280,'height':800},device_scale_factor=1)
    page.add_init_script(script=hooks)
    page.on('pageerror',lambda e:errors.append(e.stack))
    try:
        page.goto(html.as_uri())
        page.wait_for_function('window.s1 && typeof s1.center==="function"',polling=75,timeout=18000)
        page.evaluate(overlay)
        cdp=page.context.new_cdp_session(page)
        print('Ready',source[:12],flush=True)
        render()
        assert not errors,errors
        audio=page.evaluate('gamePCM()')
        print('Game sounds',audio['count'],'peak',audio['peak'],flush=True)
        if not probe:
            encode(audio)
            if digest()!=source:print('Build changed while recording',digest()[:12],flush=True)
    except Exception:
        print('Errors',errors,flush=True)
        state=page.evaluate('window.s1?.read()')
        print({k:v for k,v in (state or {}).items() if k in ('phase','ready','goal','gesture','selected','camera','busy')},flush=True)
        raise
    finally:
        browser.close()
