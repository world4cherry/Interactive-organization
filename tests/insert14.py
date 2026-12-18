"""Replay the same hand path on the shipping S1.3 and S1.4 web pages."""
from pathlib import Path
import sys,json,hashlib
from playwright.sync_api import sync_playwright
import reading_browser as qa
root=Path(__file__).resolve().parents[1]
out=root/'evidence/s14/insert'
out.mkdir(parents=True,exist_ok=True)
def run(browser,name,device):
 old=name=='reading'
 qa.HTML=root/(name+'.html')
 release=root.parent/'outputs'/'整理小屋-M2-S1.3午后书架.html'
 if old and release.is_file():qa.HTML=release
 rec=dict(sha256=qa.digest())
 q=qa.QA(browser,device+'-'+name,rec)
 def snap(k):q.p.screenshot(path=out/(device+'-'+name+'-'+k+'.jpg'),quality=88,scale='css')
 try:
  _,s=q.drag('book3',q.xy(242,650,-24),hold=True)
  assert abs(qa.locate(s,'book2')['angle']-22.12)<1 and len(qa.desk(s))==1
  snap('lean')
  spots=[450,190,605] if device=='mouse' else [450,605]
  for x in spots:
   start=q.center('book3')
   dest=q.xy(x,280,0)
   if q.touch:q.touch_event('Start',start)
   else:q.p.mouse.move(*start);q.p.mouse.down()
   q.p.wait_for_timeout(300)
   for i in range(1,10):
    pt=[a+(b-a)*i/9 for a,b in zip(start,dest)]
    if q.touch:q.touch_event('Move',pt)
    else:q.p.mouse.move(*pt)
   q.p.wait_for_timeout(260)
   pre=q.read()['gesture']
   snap('x'+str(x))
   if q.touch:q.touch_event('End')
   else:q.p.mouse.up()
   end=q.wait()
   print(name,device,x,pre['valid'],len(qa.desk(end)),flush=True)
   q.verify('目标缝 '+str(x),pre['valid']==(not old) and len(qa.desk(end))==int(old),gesture=pre,after=qa.layout(end['items']))
   if old:assert end['committed']==s['committed']
   else:
    assert end['steps']==s['steps']+1
    snap('end'+str(x))
    q.undo(s['committed'])
  q.verify('无异常或外链',not rec['errors'] and not rec['network'])
 finally:
  (out/(name+'-'+device+'.json')).write_text(json.dumps(rec,ensure_ascii=False,indent=1),'utf8')
  q.ctx.close()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 for name in (sys.argv[1:] or ['reading','arrange']):
  for device in ['mouse','touch']:run(b,name,device)
 b.close()
