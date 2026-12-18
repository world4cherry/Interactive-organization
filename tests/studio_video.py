"""Offline capture of the S2.2.2 drawing desk. Use --probe to rehearse without writing media."""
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
html = root / 'studio.html'
out = root / 'evidence' / 's222' / 'film'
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
 '#filmCue{display:flex;align-items:center;gap:10px;left:50%;bottom:24px;transform:translateX(-50%);padding:12px 20px;border-radius:26px;background:#174a42ec;color:#fffbe9;font:700 17px/1.3 "Microsoft YaHei",sans-serif;letter-spacing:1px;box-shadow:0 4px 12px #69281227}'+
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
  label.style.transform='translateX(-50%) translateY('+(1-a)*6+'px)';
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
    return page.evaluate('s2.read()')


def cue(text):
    if text:
        chapters.append(dict(frame=frame,time=round(frame/fps,2),label=text))
        print(frame,text,flush=True)
    page.evaluate('s=>filmCue(s)',text)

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


def move(index,x,y,hold=False):
    src=page.evaluate('i=>s2.spot(.5,0,i)',index)
    pen=read()['items'][index]
    dst=page.evaluate('a=>s2.xy(...a)',[x,y,pen["h"]/2+1.25])
    page.mouse.move(*src)
    page.mouse.down()
    if hold:
        page.wait_for_function('s2.read().gesture?.kind==="carry"',polling=30)
        tick(9)
    # Get past the slop on the first movement even on a slow renderer.
    vector=[v-u for u,v in zip(src,dst)]
    length=math.hypot(*vector)
    start=[x+d*min(.34,8/length) for x,d in zip(src,vector)]
    page.mouse.move(*start)
    assert read()['gesture']['kind']==('carry' if hold else 'push')
    glide(start,dst,21 if hold else (15 if length>70 else 9))
    page.mouse.up()
    tick(12)
    assert not read()['busy'] and not read()['held']

def turn():
    a=page.evaluate("s2.spot(.08,0,1)")
    length=112*read()['scale']*math.sin(math.radians(read()['elevation']))
    page.mouse.move(*a)
    page.mouse.down()
    start=(a[0],a[1]+16)
    page.mouse.move(*start)
    assert read()['gesture']['kind']=='turn'
    glide(start,(a[0],a[1]+length),17)
    page.mouse.up()
    tick(9)
    assert abs(read()['items'][1]['angle']+15)<5

def photo(label):
    s=read()
    print(label,frame,s['phase'],s['ready'],s['cinema']['focus'],flush=True)
    shots.append(dict(label=label,frame=frame,phase=s['phase'],items=s['items'],shot=s['cinema']))

def admire(label):
    s=read()
    assert s['ready']
    click('#watch')
    tick(49)
    photo(label)
    assert read()['phase']=='watch'
    tick(61)
    assert read()['phase']=='review' and read()['items']==s['items'] and read()['steps']==s['steps']

def render():
    tick(24)
    photo('begin')
    cue('把画纸腾出来')
    move(0,168,292)
    move(1,448,87)
    move(2,750,334)
    cue('纸面已空，彩铅还没有摆齐')
    tick(30)
    photo('scattered')
    assert not read()['ready'] and not read()['goal']['covered']
    cue('同一组，笔尖朝同一边')
    move(0,146,270,True)
    move(3,134,224,True)
    turn()
    move(1,158,316,True)
    move(4,750,384,True)
    cue('')
    admire('opposite')
    click('#again')
    cue('换个地方，保持组内整齐')
    move(2,406,400,True)
    move(4,406,446,True)
    cue('')
    admire('group')
    assert abs(shots[-1]['shot']['focus']['x']-shots[-2]['shot']['focus']['x'])>25
    click('#save')
    tick(42)
    photo('saved')
    assert read()['phase']=='saved' and read()['saved']==shots[-2]['items']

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
    for name in ['demo.mp4']:
        (out/name).write_bytes((tmp/name).read_bytes())
    report=dict(source='studio.html',sha256=source,frames=frame,fps=fps,audio=audio,chapters=chapters,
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
        page.wait_for_function('window.s2 && typeof s2.spot==="function"',polling=75,timeout=18000)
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
        state=page.evaluate('window.s2?.read()')
        print({k:v for k,v in (state or {}).items() if k in ('phase','ready','goal','gesture','selected','camera','busy')},flush=True)
        raise
    finally:
        browser.close()
