"""Offline end-to-end coverage via Edge. No game state mutation."""
import json,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright

repo=Path(__file__).resolve().parents[1]
out=repo/'evidence/s13/flow'
out.mkdir(parents=True,exist_ok=True)
game=repo/'reading.html'
record=dict(sha256=hashlib.sha256(game.read_bytes()).hexdigest(),errors=[],network=[],tests={})
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 record['browser']=b.version
 p=b.new_page(offline=True,viewport={'width':1280,'height':800})
 p.on('pageerror',lambda e:record['errors'].append(str(e)))
 p.on('request',lambda r:record['network'].append(r.url) if r.url.startswith('http') else None)
 p.set_default_timeout(13000)
 def go():
  p.goto(game.as_uri()+'?blind=1')
  p.wait_for_function('!!window.s1')
  p.wait_for_timeout(660)
 def read():
  return p.evaluate('s1.read()')
 def check(name,data):
  print(name,str(data)[:400],flush=True)
  record['tests'][name]=data
  (out/'flow.json').write_text(json.dumps(record,indent=2,ensure_ascii=False),'utf8')
 def snap(name):
  p.screenshot(path=str(out/(name+'.jpg')),quality=90)
 def wait():
  p.wait_for_function('!s1.read().busy && !s1.read().camera.moving')
  p.wait_for_timeout(360)
 def click(k):
  p.locator('#'+k).click()
 def select(i):
  xy=p.evaluate('s1.center("book'+str(i)+'")')
  assert xy, i
  p.mouse.click(*xy)
 def move(i,dx,dy,hold=False):
  start=p.evaluate('s1.center("book'+str(i)+'")')
  scale=read()['camera']['scale']
  import math
  p.mouse.move(*start)
  p.mouse.down()
  if hold:p.wait_for_timeout(275)
  p.mouse.move(start[0]+dx*scale,start[1]+dy*scale*math.sin(math.radians(read()['camera']['elevation'])),steps=6)
  p.mouse.up()
  wait()
 def setting(k,v):
  p.locator('#'+k).fill(str(v))
 def angles():return [round(a['angle'],3) for a in read()['items']]
 go()
 snap('entry')
 initial=read()['items']
 assert not read()['ready']
 move(3,0,-130)
 assert read()['ready'] and read()['items'][3]['y']==218,read()['items'][3]
 check('push',read()['items'][3])
 click('undo')
 assert read()['items']==initial
 move(2,156,0)
 assert read()['items'][3]['x']>450
 check('neighbour',[a['x'] for a in read()['items']])
 click('undo')
 click('settings');click('leanOpen')
 p.wait_for_timeout(400)
 snap('settings')
 setting('gravity',5.3);setting('friction',.35);setting('damping',2.7)
 setting('power',.94);setting('disturbance',.32)
 click('chain')
 check('adjustments',read()['settings'])
 assert abs(read()['settings']['gravity']-5.3)<.01 and not read()['settings']['chain']
 click('tryTip');wait()
 check('isolated',dict(angles=angles(),motion=read()['lastPhysics']))
 assert read()['lastPhysics']['drive']['power']==.94
 assert all(a==b for a,b in zip(read()['items'][1:],initial[1:]))
 if read()['steps']:click('undo')
 click('leanReset');click('leanDone')
 p.wait_for_timeout(310)
 select(0);snap('tools');click('tipR')
 assert read()['busy'] and not read()['ready']
 wait()
 check('chain',dict(angles=angles(),motion=read()['lastPhysics']))
 assert read()['steps']==1 and read()['ready']
 snap('chain')
 click('undo');wait()
 assert read()['items']==initial
 check('undoChain',True)
 for i in (3,4,5):
  select(i)
  if not read()['selected']:
   wait();select(i)
  click('toDesk');wait()
  check('remove'+str(i),dict(angles=angles(),motion=read()['lastPhysics']))
  snap('remove'+str(i))
 assert abs(angles()[2])==90
 select(3);click('lay');wait()
 check('shelfStack',[(v['id'],v['zone'],v['z'],v['angle']) for v in read()['items']])
 assert read()['items'][3]['zone']=='shelf' and read()['items'][3]['z']>85
 snap('shelfStack')
 saved=read()['items']
 click('watch');p.wait_for_timeout(1700);snap('watch')
 p.wait_for_function("s1.read().phase=='review'")
 assert read()['items']==saved
 click('replay');click('skip');click('save');wait()
 assert read()['saved']==saved
 click('again')
 click('reset');wait()
 assert read()['items']==initial
 click('home');click('discard');click('open')
 assert read()['items']==saved
 check('watchReplaySaveReenter',True)
 go()
 click('settings');click('reduce');click('leanOpen');click('allowFall');click('leanDone')
 select(3);click('toDesk');wait()
 assert not read()['busy'] and angles()[2]==0 and read()['ready']
 check('noImpulseReduced',dict(angles=angles(),camera=read()['camera']))
 go()
 move(3,198,-100,True)
 assert read()['items']==initial and read()['steps']==0
 check('blockedSpine',True)
 move(3,155,-110,True)
 check('reorder',[round(a['x'],2) for a in read()['items']])
 assert read()['items'][3]['x']>read()['items'][4]['x'] and read()['items'][3]['zone']=='shelf'
 for w,h in [(390,844),(320,568),(844,390),(700,640),(1536,864)]:
  p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(330)
  click('settings');click('leanOpen');p.wait_for_timeout(300)
  snap('panel'+str(w))
  click('leanDone');p.wait_for_timeout(240)
  select(1);snap('picked'+str(w))
  check('fit'+str(w),p.evaluate('''() => [...document.querySelectorAll('#picker button:not([hidden]), .head button:not([hidden])')].every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight})'''))
  click('cancelPick')
 check('pass',not record['network'] and not record['errors'] and all(record['tests'].values()))
 assert record['tests']['pass']
 b.close()
