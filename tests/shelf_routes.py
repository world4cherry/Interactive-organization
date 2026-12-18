"""Complement shelf_qa with a neighbour-first route and same-tab restoration."""
import hashlib, json
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
html=root/'shelf.html'
out=root/'evidence'/'s12'
out.mkdir(exist_ok=True,parents=True)
digest=lambda:hashlib.sha256(html.read_bytes()).hexdigest()
report={'sha256':digest(),'checks':[], 'method':'Offline Edge, mouse. Invalid snapshot seeded only in isolated session storage.'}
def check(label,ok,**values):
    if not ok: raise AssertionError((label,values))
    report['checks'].append({'name':label,**values})
    print(label,flush=True)

with sync_playwright() as pw:
    b=pw.chromium.launch(channel='msedge',headless=True)
    p=b.new_page(offline=True,viewport={'width':1152,'height':768},reduced_motion="no-preference")
    report['edge']=b.version
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(html.as_uri())
    def state():return p.evaluate('s1.read()')
    def xy(x,y,z):return p.evaluate('v=>s1.xy(...v)',[x,y,z])
    def button(name):p.locator('#'+name).click()
    def drag(i,dx,dy):
        a=state()['items'][i]
        x,y,z=a['x'],a['y']+85,a['depth']*.53
        p.mouse.move(*xy(x,y,z));p.mouse.down()
        assert state()['held']==a['id'],(a['id'],state()['held'])
        p.mouse.move(*xy(x+dx,y+dy,z),steps=8);p.mouse.up()
    def hit_all():
        for a in state()['items']:
            for y,z in [(a['y'],a['depth']),(a['y']+85,a['depth']*.5)]:
                p.mouse.move(*xy(a['x'],y,z));p.mouse.down()
                assert state()['held']==a['id'],a['id']
                p.mouse.up()
    p.wait_for_function('!!window.s1')
    report['build']=state()['build']
    hit_all()
    check('七册页顶和书脊的拾取对象逐个对应，轻点不计步',state()['steps']==0,hits=14)
    drag(0,-43,0)
    check('先挪左邻，仍需整理凸出的书',not state()['ready'] and state()['steps']==1)
    drag(3,0,-196)
    s=state()
    check('第二步推齐，中间书停在后挡板',s['ready'] and s['steps']==2 and s['goal']['left']<70,goal=s['goal'])
    a=s['committed']
    button('watch')
    p.wait_for_function('s1.read().progress>.08')
    button('settings')
    t=state()['progress']
    p.wait_for_timeout(560)
    check('打开设置冻结演出时钟',state()['progress']==t,progress=t)
    p.locator('#reduce').check()
    button('resume')
    button('skip')
    button('again')
    check('跳过和再摆原样返回，减少动效已开启',state()['reduced'] and state()['committed']==a and state()['steps']==2)
    button('undo')
    check('撤销第二步只退回凸出的书',not state()['ready'] and state()['committed'][0]==a[0])
    drag(3,0,-143)
    button('watch')
    p.wait_for_function("s1.read().phase==='review'")
    check('减少动效欣赏后仍需本人确认',state()['saved'] is None and state()['committed']==a)
    button('save')
    p.reload()
    check('本标签页刷新后在书房中恢复已收好的摆法',state()['phase']=='home' and state()['saved']==a)
    button('open');drag(2,0,88)
    check('新改动未确认',not state()['ready'] and state()['saved']==a)
    p.reload()
    check('刷新丢弃未确认试摆，保留作品',state()['saved']==a and state()['items']==a)
    p.goto(html.as_uri()+'?blind=1')
    check('盲测从初始布局开始，忽略已有快照',state()['muted'] and not state()['ready'] and state()['saved'] is None)
    p.goto(html.as_uri())
    p.evaluate("sessionStorage.setItem('tidy.shelf.session.1','[{}]')")
    p.reload()
    check('无效快照安全回到可操作开局',state()['phase']=='edit' and not state()['ready'] and not state()['saved'])
    check('无脚本错误且测试期间构建不变',not errors and digest()==report['sha256'],errors=errors)
    b.close()
(out/'routes.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')

