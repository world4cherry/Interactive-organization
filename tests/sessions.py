"""Offline black-box browser checks of the production HTML. No direct calls into the solver."""
from playwright.sync_api import sync_playwright
import hashlib, json, sys, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
file=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'index.html'
dest=root/'evidence'/'sessions';dest.mkdir(exist_ok=True,parents=True)
events=[];errors=[]
def check(tag,detail=None):
 print(tag,detail,flush=True)
 events.append({'case':tag,'observation':detail})
def trial(b):
 p=b.new_page(viewport={'width':1350,'height':832},offline=True)
 p.on('pageerror',lambda e:errors.append(e.stack))
 p.set_default_timeout(7000)
 p.goto(file.as_uri());p.wait_for_function('!!window.lab')
 def read():return p.evaluate('lab.read()')
 def click(key):p.locator(key).first.click()
 def wait(n=220):p.wait_for_timeout(n)
 def xy(*v):return p.evaluate('v=>lab.xy(...v)',v)
 def pic(name):wait(235);p.screenshot(path=dest/(name+'.png'))
 def down(x,y,z=30):p.mouse.move(*xy(x,y,z));p.mouse.down()
 def to(x,y,z=30,n=5):p.mouse.move(*xy(x,y,z),steps=n)
 def up():p.mouse.up()
 def scene(s):click('[data-scene='+s+']');wait()
 def tab(t):click('[data-tab='+t+'Tab]')
 def item(k):return next(o for o in read()['items'] if o['id']==k)
 def setval(key,v):
  p.locator(key).evaluate('(el,v)=>{el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}))}',v)
 def dl(btn,f):
  with p.expect_download() as d:click(btn)
  d.value.save_as(dest/f)
  return json.loads((dest/f).read_text('utf8'))
 def put(f):p.set_input_files('#file',dest/f);wait(310)
 def replay():
  click('#play');p.wait_for_function('lab.read().playing');p.wait_for_function('!lab.read().playing')
 assert read()['version']=='M1.1.0'
 pic('start')
 initial=read()['items']
 down(97,146);wait(350);assert read()['mode']=='lift'
 to(310,146);assert read()['contacts']==[] and read()['items'][1:]==initial[1:]
 to(425,146);assert read()['valid'];pic('above');up()
 assert item('book0')['support']=='book3' and read()['steps']==1
 assert not [e for e in read()['log'] if e['event']=='hit']
 check('H01-longpress + overflight',item('book0')['z'])
 click('#undo');assert read()['items']==initial
 down(97,146);to(208,146,n=1);wait(330)
 assert read()['mode']=='push' and item('book1')['x']>217
 up();click('#undo')
 check('H01-immediate push holds intent')
 scene('glass');p.select_option('#scheme','assist')
 down(165,272);to(428,272);assert read()['mode']=='lift' and not read()['valid']
 wait(660);assert read()['mode']=='push'
 up();check('H01-assisted transition',read()['steps']);click('#reset')
 click('[data-mode=lift]');before=read()['items']
 down(165,272);to(430,272);assert not read()['valid'];pic('unstable');up()
 assert read()['items']==before and read()['steps']==0
 check('H03-bad support rolls back')
 scene('stack');click('#angle');assert read()['view']['elevation']==45
 tab('view');pic('camera45')
 def place(key,x,y,ex,ey,z,parent):
  down(x,y,z);assert read()['mode']=='lift';to(ex,ey,z,8)
  snap=read();assert snap['valid'],(key,snap['carried'],p.inner_text('#feedback'))
  assert snap['contacts']==[];up();wait()
  v=item(key);assert v['support']==parent,(v,parent)
  assert snap['items']==read()['committed']
 place('book1',426,187,193,237,32,'book0')
 place('book2',627,187,193,237,32,'book1')
 place('pencil0',676,398,193,237,20,'book2')
 assert item('pencil0')['z']==150
 check('H02-4 levels',[(a['id'],a['support'],a['z']) for a in read()['items']]);pic('stack45')
 stack=read()['items']
 place('pencil0',193,237,624,380,170,None)
 assert read()['items'][:-1]==stack[:-1];click('#undo');assert read()['items']==stack
 check('H02-remove top')
 click('[data-mode=push]');down(94,310,34);to(220,310,34);up()
 assert abs(item('book0')['x']-319)<3 and all(abs(v['x']-item('book0')['x'])<.1 for v in read()['items']),read()['items']
 click('#undo');assert read()['items']==stack
 check('H02-push bottom/undo')
 scene('tray');click('[data-mode=lift]')
 place('cup1',749,124,326,222,48,'tray0');before=read()['items'];pic('tray45')
 down(216,347,10);to(239,464,10);snap=read()
 assert sorted(snap['carried'])==['cup0','cup1','tray0'] and not snap['valid'],(snap['carried'],snap['items']);up()
 assert read()['items']==before
 down(216,347,10);to(271,308,10);assert read()['valid'];up()
 assert abs(item('tray0')['x']-296)<3
 assert abs((item('cup1')['x']-item('cup0')['x'])-176)<2
 click('#undo');assert read()['items']==before
 check('H02-tray and 2 cups, cancel+commit+undo')
 scene('cloth');place('cloth0',206,266,607,266,40,'cloth1');pic('pillows')
 check('H02-cloth on cloth',item('cloth0')['z'])
 scene('books');base=read()['items'];click('[data-mode=push]')
 for d in [90,69,45,30]:
  click('[data-camera="'+str(d)+'"]');wait()
  assert read()['view']=={'elevation':d,'zoom':100,'yaw':0} and read()['items']==base
  down(130,270,30);to(160,306,30);up()
  v=item('book0')
  assert abs(v['x']-160)<3 and abs(v['y']-306)<4,(v,d)
  click('#undo')
  check('V01-grip '+str(d),[v['x'],v['y']])
 setval('#yaw',27);setval('#zoom',105);setval('#elevation',52)
 wait();down(130,270,30);to(160,306,30);up()
 v=item('book0');assert abs(v['x']-160)<3 and abs(v['y']-306)<4,v
 pic('rotated');click('#undo');check('V01-yaw+zoom',read()['view'])
 click('#homeView')
 tab('line');click('#sample');wait()
 p.mouse.click(*xy(280,270,30))
 assert read()['lines'][0]['value']==400,read()['lines']
 for i in [0,2,3]:
  k='book'+str(i);v=item(k)
  down(v['x'],v['y'],33);to(v['x'],400-v['h']/2-1,33,4);up()
  assert abs(item(k)['y']+v['h']/2-400)<.01,(k,item(k),read()['lines'])
 check('G01-sampled bottom row',[v['y']+v['h']/2 for v in read()['items']])
 click('[data-act=locked]');assert read()['lines'][0]['locked']
 click('[data-act=hidden]');assert read()['lines'][0]['hidden']
 click('[data-act=hidden]');click('[data-act=locked]')
 def handle(key,x,y):
  box=p.locator('[data-handle="'+key+'"]').bounding_box()
  p.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);p.mouse.down();to(x,y,0);up()
 handle('x',350,255);assert len(read()['lines'])==2 and abs(read()['lines'][1]['value']-350)<3,read()['lines']
 key=read()['lines'][1]['id'];handle(key,384,484);assert abs(read()['lines'][1]['value']-384)<4,read()['lines']
 pic('guides');p.locator('.entry select').last.select_option('1');assert read()['lines'][1]['anchor']==1
 p.locator('[data-act=delete]').last.click();assert len(read()['lines'])==1
 handle('y',450,79);assert len(read()['lines'])==2,read()['lines']
 check('G02-create/edit/lock/hide/delete',read()['lines'])
 tab('feel');click('#settings [data-preset=B]');tab('sound');pic('sound')
 setval('[data-sound=absorb]',73);setval('#volume',43)
 tab('view');setval('#yaw',22);setval('#elevation',47);setval('#zoom',94)
 click('#slow');click('#log');record=dl('#saveLog','gesture.json');click('#dismiss')
 assert record['recent']['mode']=='push'
 click('#defaults');tab('line');click('#clearLines')
 assert not read()['lines'];put('gesture.json')
 for k in ['settings','sound','view','options']:assert read()[k]==record[k],k
 assert read()['lines']==record['guides']['books']
 original=read();replay();assert read()['steps']==original['steps'] and read()['items']==original['items']
 check('R01-record + reimport + half replay',record['view'])
 scene('stack');click('[data-mode=lift]');tab('view');click('#homeView')
 down(193,237,170);to(579,398,170);up()
 click('#log');record=dl('#saveLog','stack.json');click('#dismiss')
 assert record['recent']['mode']=='lift' and record['recent']['start'][-1]['z']==150,record['recent']
 click('#reset');put('stack.json');orig=read()['items']
 replay();assert read()['items']==orig and read()['steps']==0
 check('R01-replay stacked gesture')
 check('V02-screenshots',len(list(dest.glob('*.png'))))
 assert not errors,errors
 p.close()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True);trial(b)
 (dest/'results.json').write_text(json.dumps({'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),'edge':b.version,'events':events,'errors':errors},ensure_ascii=False,indent=2),'utf8');b.close()

