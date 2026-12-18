"""Exercise the standalone UI. Check audio against the browser's own source start, independently of event labels."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, hashlib
root=Path(__file__).resolve().parents[1];dest=root/'evidence';(dest/'settings').mkdir(exist_ok=True)
def run(p,b):
 p.add_init_script("""(()=>{
 const start=AudioBufferSourceNode.prototype.start;window.sources=[];
 AudioBufferSourceNode.prototype.start=function(...args){
  let peak=0;for(const s of this.buffer.getChannelData(0))peak=Math.max(Math.abs(s),peak);
  sources.push({submittedAfterFrame:window.lab?.read().frame,stamp:performance.now(),peak});
  return start.apply(this,args)
 };
 })()""")
 errors=[];p.on('pageerror',lambda e:errors.append(e.stack));p.set_default_timeout(9500)
 p.goto((root/'index.html').as_uri())
 p.wait_for_function('!!window.lab')
 def read():return p.evaluate('lab.read()')
 def click(s):p.locator(s).first.click()
 def preset(s):click('#settings [data-preset='+s+']')
 def load(name):p.set_input_files('#file',dest/'settings'/name);p.wait_for_timeout(190)
 def dl(sel,name):
  with p.expect_download() as doc:click(sel)
  doc.value.save_as(dest/'settings'/name)
  return json.loads((dest/'settings'/name).read_text('utf8'))
 def replay():
  click('#play');p.wait_for_function('lab.read().playing');p.wait_for_function('!lab.read().playing')
 def xy(x,y):return p.evaluate('q=>lab.xy(...q)',[x,y])
 evidence={'sha256':hashlib.sha256((root/'index.html').read_bytes()).hexdigest(),'edge':b.version}
 A=dl('#export','A.json')['settings'];preset('B');B=dl('#export','B.json')['settings'];assert A!=B
 for k,n in dict(snap=11,release=30,pad=21,lift=53,settle=460,soft=88,volume=68).items():
  p.locator('#'+k).evaluate('(el,v)=>{el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}))}',n)
  assert read()['settings'][k]==n
 click('#align');click('#even')
 custom=read()['settings']
 assert dl('#export','custom.json')['settings']==custom
 click('#defaults');assert read()['settings']==B
 preset('A');assert read()['settings']==A
 load('custom.json');assert read()['settings']==custom
 p.set_input_files('#file',dict(name='invalid.json',mimeType='application/json',buffer=b'{"version":"wrong"}'))
 p.wait_for_timeout(125);assert read()['settings']==custom
 load('A.json');assert read()['settings']==A
 click('#close');assert not p.is_visible('#settings')
 click('#tune');assert p.is_visible('#settings')
 click('[data-scene=cases]')
 click('[data-mode=push]')
 p.mouse.move(*xy(500,270));p.mouse.down();p.mouse.move(*xy(469,270),steps=7);p.mouse.up()
 assert read()['items'][2]['x']==465
 click('#log');rec=dl('#saveLog','gesture.json');click('#dismiss')
 assert len(rec['recent']['points'])>=3
 click('#undo');before=read()['committed']
 preset('B');click('#slow');replay();after=read()
 assert after['steps']==0 and after['committed']==before
 click('#slow');click('[data-scene=glass]');load('gesture.json')
 assert read()['scene']=='cases' and p.input_value('#which')=='recent'
 replay();assert read()['committed']==before
 evidence['TEC-04']={'A':A,'B':B,'customReload':custom,'stepsAfterReplay':read()['steps'],'gesturePoints':len(rec['recent']['points']),'invalidImportRejected':True}
 print('settings, presets, hand replay, history, backup PASS',flush=True)
 p.reload();p.wait_for_function('!!window.lab')
 # The first selected tab is an actual activation, so it starts WebAudio.
 click('[data-scene=books]');p.wait_for_timeout(280)
 observations=[]
 for scene in ['books','glass','cloth']:
  click('[data-scene='+scene+']')
  for kind,mute in [('slow',False),('fast',False),('slow',True)]:
   if mute!=read()['muted']:click('#mute')
   p.select_option('#which',kind)
   start=len(read()['log']);p.evaluate('window.sources=[]')
   before=read()['committed']
   replay()
   logs=read()['log'][start:];sources=p.evaluate('window.sources')
   assert read()['committed']==before
   hits=[s for s in logs if s['event']=='hit']
   assert hits and len(hits)==len(set((s['a'],s['b']) for s in hits)),logs
   assert logs[0]['event']=='pick' and logs[-1]['event']=='rest'
   if mute:assert not sources and not any(l['gain'] for l in logs)
   else:
    sounded=[entry for entry in logs if entry['gain']>0]
    assert len(sources)==len(sounded),(len(sources),logs)
    for ev,s in zip(sounded,sources):
     assert abs(ev['gain']-s['peak'])<.0001
     assert 0<=ev['frame']-s['submittedAfterFrame']<=1
   obs=dict(scene=scene,kind=kind,muted=mute,events=logs,sourceCalls=sources,firstContactGain=hits[0]['gain'])
   observations.append(obs);print(scene,kind,mute,'contacts',len(hits),'gain',round(hits[0]['gain'],4),flush=True)
  assert observations[-2]['firstContactGain']>observations[-3]['firstContactGain'],observations[-3:]
 evidence['ART-02']=observations
 assert not errors,errors
 (dest/'settings'/'browser.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2),'utf8')
 print('ART-02 PASS')
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 try:run(b.new_page(viewport={'width':1350,'height':832}),b)
 finally:b.close()
