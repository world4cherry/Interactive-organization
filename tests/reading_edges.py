"""Additional per-stroke checks. Uses the browser QA fixture and only the game's own controls."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from reading_browser import QA, ROOT, HTML, digest, desk
out=ROOT/'evidence/s13/flow'
out.mkdir(parents=True,exist_ok=True)
record=dict(sha256=digest(),runs={})
def snapshot(q,name):
 q.p.screenshot(path=out/(name+'.jpg'),quality=90,scale='css')
def save():
 (out/'edges.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf8')
def mouse(q):
 p=q.p
 initial=q.read()['items']
 for side in [-1,1]:
  x=450+414*side
  p.mouse.move(*q.xy(x,218,123));p.mouse.down()
  p.mouse.move(*q.xy(x-side*16,218,123))
  s=q.read()
  q.verify('书挡空行程 '+str(side),s['gesture']['kind']=='press' and s['items']==initial)
  p.mouse.move(*q.xy(x-side*405,218,123),steps=6)
  p.mouse.up()
  s=q.wait()
  edge=s['items'][6 if side<0 else 0]
  q.verify('推至对侧边界 '+str(side),abs(edge['x']-side*edge['w']/2-(872 if side<0 else 28))<.1,
           x=[a['x'] for a in s['items']])
  q.undo(initial)
 p.mouse.move(*q.center('book3'));p.mouse.down();p.wait_for_timeout(260)
 p.mouse.move(540,890,steps=5);p.mouse.up()
 s=q.wait()
 q.verify('越界松手恢复全组',not s['steps'] and not s['held'] and s['items']==initial)
 s=q.action('book3','toDesk')
 p.locator('#save').click()
 saved=q.wait()['saved']
 p.locator('#again').click()
 q.tap('book2')
 assert q.read()['items']!=saved
 p.locator('#watch').click();p.locator('#skip').click()
 p.locator('#home').click();p.locator('#discard').click();p.locator('#open').click()
 q.verify('修改、欣赏、跳过、放弃后回到已收好的摆法',q.wait()['items']==saved)
 p.goto((ROOT/'shelf.html').as_uri())
 p.wait_for_function('!!window.s1')
 old=q.read()
 q.verify('旧版没有读到新版作品',old['build']=='M2-S1.2' and not old['saved'])
 start=q.xy(450,342,135)
 p.mouse.move(*start);p.mouse.down()
 p.mouse.move(*q.xy(450,210,135),steps=5);p.mouse.up()
 assert q.read()['ready']
 p.locator('#save').click()
 prev=q.read()['saved']
 p.goto(HTML.as_uri());p.wait_for_function('!!window.s1')
 s=q.wait()
 q.verify('旧版另存后仍能读回新版作品',s['saved']==saved and prev!=saved and len(desk(s))==1)
 p.goto((ROOT/'shelf.html').as_uri());p.wait_for_function('!!window.s1')
 q.verify('回到旧版仍为原摆法',q.read()['saved']==prev)

def touch(q):
 p=q.p
 q.click('#mute')
 assert q.read()['muted']
 before=q.read()['items']
 q.touch_event('Start',q.center('book3'));p.wait_for_timeout(300)
 assert q.read()['gesture']['kind']=='carry'
 q.touch_event('End')
 s=q.wait()
 q.verify('长按后原地松手不记步或误选',not s['steps'] and not s['selected'] and s['items']==before)
 q.touch_event('Start',q.center('book3'));p.wait_for_timeout(285)
 q.touch_event('Move',q.xy(234,652,-25))
 assert q.read()['gesture']['valid']
 q.touch_event('Cancel')
 s=q.wait()
 q.verify('触控在跨区时中断后恢复',not s['held'] and not s['steps'] and s['items']==before)
 a=q.action('book3','toDesk')
 q.click('#watch');p.wait_for_timeout(1120);snapshot(q,'silent-look-a');q.click('#skip')
 q.click('#again')
 pre,b=q.drag('book0',q.xy(242,650,24),hold=True)
 assert len(desk(b))==2 and pre['gesture']['valid']
 q.verify('静音时仍可在斜书前叠放两册',b['muted'] and b['items'][0]['z']==24)
 q.touch_event('Start',q.center('book0'));p.wait_for_timeout(285)
 q.touch_event('Move',q.xy(443,655,-30));p.wait_for_timeout(300)
 blocked=q.read()
 snapshot(q,'silent-blocked')
 q.touch_event('End')
 s=q.wait()
 q.verify('仅部分覆盖时拒绝并恢复',not blocked['gesture']['valid'] and s['items']==b['items'] and s['steps']==b['steps'])
 q.click('#watch');p.wait_for_timeout(1120);snapshot(q,'silent-look-b')
 q.click('#skip')
 s=q.wait()
 q.verify('静音下欣赏两种摆法，不改作品',s['muted'] and s['items']==b['items'] and a['items']!=b['items'] and not s['saved'])
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 record['edge']=b.version
 for label,run in [('mouse',mouse),('touch',touch)]:
  data=record['runs'][label]={}
  q=QA(b,label+'-edges',data)
  try:
   run(q)
   q.verify('无网络或脚本异常',not data['network'] and not data['errors'])
  finally:
   save()
   q.ctx.close()
 record['passed']=sum(len(v['checks']) for v in record['runs'].values())
 save()
 b.close()
