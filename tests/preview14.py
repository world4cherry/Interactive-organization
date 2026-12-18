"""Check silent feedback during one uninterrupted turn across multiple gaps."""
from playwright.sync_api import sync_playwright
import json
from arrange_browser import QA,ui
out=ui.ROOT/'evidence/s14/finish'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 data={'sha256':ui.digest(),'edge':b.version}
 q=QA(b,'touch-feedback',data);p=q.p
 def snap(label):
  p.wait_for_timeout(240)
  p.screenshot(path=out/(label+'.jpg'),quality=92,scale='css')
  return q.read()
 def move(x,y):
  q.touch_event('Move',q.xy(x,y,0))
 try:
  q.click('#mute')
  before=q.put_on_mat('book3',242,650)
  q.touch_event('Start',q.center('book3'));p.wait_for_timeout(275)
  for i,(x,y) in enumerate([(244,400),(244,265),(450,409),(450,257)]):
   move(x,y);s=snap('insertion'+str(i))
   sign=p.locator('#seamCue').get_attribute('data-state')
   q.verify('静音操作连续切换落点 '+str(i),s['muted'] and sign==['bad','bad','wait','ok'][i] and
     s['steps']==before['steps'] and p.is_visible('#seamCue'),status=sign,angle=s['items'][2]['angle'])
  q.touch_event('End');q.wait()
  q.undo(before['committed'])
  q.touch_event('Start',p.evaluate('s1.spot("book2",.91)'))
  p.wait_for_timeout(35)
  start=p.evaluate('s1.spot("book2",.91)')
  scale=q.read()['camera']['scale']
  q.touch_event('Move',[start[0]-62*scale,start[1]])
  pre=snap('pivot')
  q.verify('斜书转动中可见尚未扶正',0<pre['items'][2]['angle']<21,degrees=pre['items'][2]['angle'])
  q.touch_event('Cancel')
  q.verify('中途撤回保留所有姿态',q.wait()['items']==before['items'])
  q.verify('无错误或网络请求',not data['errors'] and not data['network'])
  data['passed']=len(data['checks'])
 finally:
  (out/'preview.json').write_text(json.dumps(data,ensure_ascii=False,indent=1),'utf8')
  q.ctx.close();b.close()
