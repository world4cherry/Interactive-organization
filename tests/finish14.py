"""Acceptance of free viewing, unaligned drafts, manual finish and silent guidance."""
import time,json
from playwright.sync_api import sync_playwright
from arrange_browser import QA,ui
out=ui.ROOT/'evidence/s14/finish'
out.mkdir(parents=True,exist_ok=True)
def run(q):
 btn=lambda k:q.click('#'+k)
 p=q.p
 def snap(k):p.screenshot(path=out/(k+'.jpg'),scale='css',quality=90)
 btn('mute')
 a=q.read()
 assert a['muted']
 for action in ['watch','replay']:
  btn(action);btn('skip');s=q.wait()
  q.verify('开局欣赏及重播不会完成 '+action,s['phase']=='review' and not s['ready'] and not s['steps']
   and s['items']==a['items'] and s['draft']==s['saved']==None and not p.is_visible('#save'))
 btn('again')
 q.put_on_mat('book3',242,650)
 _,s=q.move_by('book0',0,62)
 q.verify('存在倾角与前后不齐两处问题',len(s['goal']['issues'])>=2 and not s['ready'],issues=s['goal']['issues'])
 btn('hint');p.wait_for_timeout(300);snap('hint')
 hint=q.read()['hint']
 q.verify('提示聚焦其中一本',hint in ['book0','book2'],id=hint)
 _,s=q.move_by('book0',0,-65)
 q.verify('只修正前沿仍不能收好',not s['ready'] and s['goal']['focus']=='book2' and not p.is_visible('#save'))
 btn('hint');p.wait_for_timeout(180);snap('next')
 stable=q.tap('book2')
 q.verify('轻点扶正最后一处，出现收好',stable['ready'] and stable['items'][2]['angle']==0 and p.is_visible('#save'))
 snap('eligible')
 t=time.monotonic()
 for _ in range(10):
  p.wait_for_timeout(1000)
  state=q.read()
  assert state['phase']=='edit' and state['ready'] and state['saved']==None and state['items']==stable['items']
 q.verify('十秒后仍停在编辑',state['phase']=='edit',duration=time.monotonic()-t)
 _,s=q.move_by('book0',0,52)
 q.verify('拖出单本即撤回完成入口',not s['ready'] and not p.is_visible('#save'))
 btn('bookmark');q.wait()
 q.undo(stable['items'])
 btn('save')
 saved=q.wait()
 q.verify('手动收好完成作品，旧草稿已清除',not saved['draft'] and saved['phase']=='saved' and saved['saved']==stable['items'])
 btn('again');q.move_by('book0',0,42)
 btn('home');btn('discard');btn('open')
 q.verify('放弃改摆恢复作品',q.wait()['items']==stable['items'])
 btn('settings');btn('assist');btn('resume');q.wait()
 q.tap('book3')
 q.verify('辅助模式中有立回架上按钮',p.is_visible('#standUp'))
 btn('standUp');s=q.wait()
 q.verify('辅助立回架上不受同名滑杆影响',not ui.desk(s) and s['items'][3]['angle']==0)
 q.verify('无联网或脚本错误',not q.record['network'] and not q.record['errors'])
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 r=dict(sha256=ui.digest(),edge=b.version)
 q=QA(b,'touch-finish',r)
 try:
  run(q)
  r['passed']=len(r['checks'])
 finally:
  (out/'finish.json').write_text(json.dumps(r,ensure_ascii=False,indent=1),'utf8')
  q.ctx.close()
 b.close()
