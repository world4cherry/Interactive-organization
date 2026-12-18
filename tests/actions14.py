"""Gesture verification with real hit testing, both a pointer and a touch screen simulation."""
import json,math,sys
from playwright.sync_api import sync_playwright
import reading_browser as qa
qa.HTML=qa.ROOT/'arrange.html'
out=qa.ROOT/'evidence/s14/gestures'
out.mkdir(parents=True,exist_ok=True)
def run(q):
 p=q.p
 def snap(k):
  p.screenshot(path=out/(q.name+'-'+k+'.jpg'),scale='css',quality=90)
 def btn(k):q.click('#'+k)
 def dr(n,v,x,y,name,hold=False,arc=None):
  key='book'+str(n)
  s=q.read()
  start=p.evaluate('args=>s1.spot(...args)',[key,v])
  def target(dx,dy):
   c=s['camera']
   return [start[0]+dx*c['scale'],start[1]+dy*c['scale']*math.sin(math.radians(c['elevation']))]
  if q.touch:q.touch_event('Start',start)
  else:p.mouse.move(*start);p.mouse.down()
  if hold:p.wait_for_timeout(285)
  origin=start
  for dest in ([target(*arc)] if arc else [])+[target(x,y)]:
   if q.touch:
    for i in range(1,9):q.touch_event('Move',[a+(b-a)*i/8 for a,b in zip(origin,dest)])
   else:p.mouse.move(*dest,steps=8)
   origin=dest
  p.wait_for_timeout(190)
  pre=q.read()
  snap(name+'-held')
  if q.touch:q.touch_event('End')
  else:p.mouse.up()
  end=q.wait()
  startBook=qa.locate(s,key)
  during=qa.locate(pre,key)
  final=qa.locate(end,key)
  result=dict(held=pre['held'],grip=pre['grip'],effect=pre.get('gesture'),start=startBook,preview=during,final=final,steps=end['steps'],ready=end['ready'])
  q.record.setdefault('actions',{})[name]=result
  print(name,pre['held'],pre['grip'],round(during['angle'],1),round(final['angle'],1),final['zone'],flush=True)
  assert pre['held']==key
  return pre,end
 def yank(n):
  stack=qa.desk(q.read())
  z=-72+sum(b['w'] for b in stack) if stack else -23
  v,r=q.drag('book'+str(n),q.xy(240,655,z),hold=True)
  assert qa.locate(r,'book'+str(n))['zone']=='desk'
 def reset():
  if q.read()['steps']:btn('reset');q.wait()
 def noWind():
  btn('settings');btn('leanOpen');btn('tabPhysics')
  if p.is_checked('#leanEnabled'):btn('leanEnabled')
  btn('leanDone');q.wait()
 a=q.read()
 assert p.evaluate("() => {const ids=Array.from(document.querySelectorAll('[id]'),e=>e.id);return ids.length===new Set(ids).size}")
 snap('entry')
 q.verify('开局无完成，辅助菜单默认关闭',not a['ready'] and not a['settings']['assist'] and not p.is_visible('#save'))
 q.tap('book3')
 assert not q.read()['selected']
 btn('hint');p.wait_for_timeout(220);snap('hint')
 pre,s=dr(3,.5,128,0,'push')
 q.verify('中段横拖保留连推',pre['grip']['kind']=='push' and s['items'][4]['x']>552 and not any(b['angle'] for b in s['items']))
 reset()
 pre,s=dr(3,.90,0,-143,'pushBack')
 q.verify('顶部向里仍可推齐',pre['grip']['kind']=='push' and s['ready'] and s['items'][3]['y']==218)
 reset()
 yank(3)
 prior=q.read()['committed']
 assert not q.read()['ready'] and q.read()['items'][2]['angle']>20
 pre,s=dr(2,.88,-137,0,'stand')
 q.verify('抓斜书顶端回拉扶正',pre['grip']['kind']=='pivot' and not s['items'][2]['angle'] and s['ready'])
 q.undo(prior)
 pre,s=dr(2,.1,121,0,'foot')
 q.verify('抓斜书底部横移扶正',pre['grip']['kind']=='foot' and not s['items'][2]['angle'] and s['ready'])
 reset();noWind()
 for i in [3,4,5,6]:yank(i)
 prior=q.read()['committed']
 pre,s=dr(2,.9,110,0,'tip')
 q.verify('侧拨越过重心，松手后依重力倒平',pre['grip']['kind']=='pivot' and 15<pre['items'][2]['angle']<80 and s['items'][2]['angle']==90)
 snap('flat')
 pre,s=dr(2,.91,0,-245,'raise')
 q.verify('抓端头上提回到直立',pre['grip']['kind']=='raise' and s['items'][2]['angle']==0)
 prior=s['committed']
 pre,s=dr(2,.89,300,0,'lay')
 q.verify('顶部拖到底，松手前已放平',pre['grip']['kind']=='pivot' and abs(pre['items'][2]['angle'])==90 and abs(s['items'][2]['angle'])==90)
 q.undo(prior)
 pre,s=dr(2,.9,175,-102,'air',True,(175,60))
 q.verify('长按拿住顶端，侧下再上划弧横放',pre['gesture']['kind']=='carry' and pre['gesture'].get('flat') and s['items'][2]['angle']==90)
 reset()
 for i in [3,4,5,6]:yank(i)
 pre,s=q.drag('book6',q.xy(625,256,0),hold=True)
 q.verify('桌面平书送入宽空位保留横放',s['items'][6]['zone']=='shelf' and abs(s['items'][6]['angle'])==90)
 snap('mixed')
 btn('settings');btn('leanOpen')
 btn('leanReset')
 initial=q.read()
 for panel in ['Grip','Turn','Physics','Order']:
  btn('tab'+panel);p.wait_for_timeout(230);snap('tab'+panel)
  ids=p.locator('#rows'+panel+' input').evaluate_all('es=>es.map(e=>e.id)')
  for key in ids:
   el=p.locator('#'+key);el.scroll_into_view_if_needed()
   el.fill(el.get_attribute('max'))
   assert abs(q.read()['settings'][key]-float(el.get_attribute('max')))<.0001,key
   el.fill(el.get_attribute('min'))
   assert abs(q.read()['settings'][key]-float(el.get_attribute('min')))<.0001,key
 btn('leanReset')
 q.verify('四页参数逐个调到上下限并还原，未改动作品',q.read()['items']==initial['items'] and q.read()['steps']==initial['steps'] and q.read()['settings']==a['settings'])
 btn('leanDone');reset()
 pre,s=dr(3,.5,0,-109,'almost')
 q.verify('保留明显前后差时没有收好',not s['ready'] and not p.is_visible('#save'))
 btn('settings');btn('leanOpen');btn('tabOrder')
 p.locator('#front').fill('20')
 q.verify('改变前沿容差实时复判，未重排',q.read()['ready'] and q.read()['items']==s['items'])
 btn('leanReset');btn('leanDone');q.wait()
 q.verify('复原默认后再次隐藏收好',not q.read()['ready'])
 btn('watch');btn('skip')
 q.verify('未整齐也可欣赏，不能从欣赏绕过完成',q.read()['phase']=='review' and not p.is_visible('#save') and not q.read()['saved'])
 btn('again')
 btn('settings');btn('assist');btn('resume');q.wait()
 q.tap('book3')
 q.verify('辅助开关打开后可用菜单',q.read()['selected']=='book3' and p.is_visible('#toDesk'))
 btn('cancelPick')
 btn('settings');btn('assist');btn('resume')
 q.verify('无脚本异常或联网请求',not q.record['network'] and not q.record['errors'])
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 for device in (sys.argv[1:] or ['mouse','touch']):
  record=dict(sha256=qa.digest(),edge=b.version)
  q=qa.QA(b,device,record)
  try:
   run(q)
   record['passed']=len(record['checks'])
  finally:
   (out/(device+'.json')).write_text(json.dumps(record,indent=1,ensure_ascii=False),'utf8')
   q.ctx.close()
 b.close()
