"""实际 Edge 触控模拟。仅通过触摸改变试验台状态，lab 用于投影和断言。"""
from pathlib import Path
import hashlib
import json
import traceback
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'evidence' / 'mobile'
OUT.mkdir(exist_ok=True, parents=True)
HTML = ROOT / 'index.html'
report = dict(browser='Edge Chromium · Playwright CDP touch simulation',
              sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(),
              viewports=['390×844', '844×390'], deviceScaleFactor=2, checks=[], images=[], errors=[])


def snapshot(name):
    file = name+'.png'
    page.screenshot(path=OUT / file, scale='css')
    report['images'].append(file)


def check(label, passed, **evidence):
    report['checks'].append({'check': label, 'pass': bool(passed), **evidence})
    print(label, bool(passed), flush=True)
    if not passed:
        raise AssertionError(str(evidence))


def read():
    return page.evaluate('lab.read()')


def xy(x, y, z=0):
    return page.evaluate('a=>lab.xy(...a)', [x, y, z])


def item(state, key):
    return next(p for p in state['items'] if p['id'] == key)


def fire(kind, pt=None):
    points = [] if pt is None else [dict(x=pt[0], y=pt[1], id=1, radiusX=5, radiusY=5, force=.7)]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touch'+kind, 'touchPoints': points})


def slide(a, b, steps=6):
    for i in range(1, steps + 1):
        fire('Move', [x+(y-x)*i/steps for x, y in zip(a, b)])


def center(selector):
    return page.locator(selector).evaluate('(e)=>{const b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]}')


def tap(selector):
    page.touchscreen.tap(*center(selector))
    page.wait_for_timeout(155)


def pickup(key, dx=0, dy=0):
    state = read()
    p = item(state, key)
    pos = [p['x']+dx, p['y']+dy, p['z']+p['depth']*.8]
    fire('Start', xy(*pos))
    page.wait_for_timeout(state['options']['hold']+150)
    return pos


def finish(cancel=False):
    fire('Cancel' if cancel else 'End')
    page.wait_for_timeout(335)
    return read()


def visibility():
    return page.evaluate("""()=>[...document.querySelectorAll(
       '#undo,#reset,#mute,#tune,#angle,#ruler,[data-mode],[data-scene]')].map(el=>{
      const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
      return {id:el.id||el.dataset.scene||el.dataset.mode,
       width:Math.round(b.width),height:Math.round(b.height),visible:
       b.left>=-.5&&b.right<=innerWidth+.5&&b.top>=-.5&&b.bottom<=innerHeight+.5&&
       el.contains(document.elementFromPoint(x,y))};
    })""")


def run():
    page.goto(HTML.as_uri())
    page.wait_for_function('window.lab?.read().frame>3')
    page.evaluate("""()=>{window.touchEvidence={};for(const kind of ['pointerdown','pointercancel','pointerup'])
        document.addEventListener(kind,e=>{if(e.isTrusted&&e.pointerType==='touch')
        touchEvidence[kind]=(touchEvidence[kind]||0)+1},true)}""")
    visible = visibility()
    check('竖屏主控件完整且可触', all(b['visible'] for b in visible), controls=visible)
    snapshot('01-portrait')
    tap('[data-scene="stack"]')
    tap('#angle')
    base = read()
    check('触摸切换到叠书和 45° 机位', base['scene']=='stack' and base['view']['elevation']==45,
          camera=base['view'], scheme=base['options'])
    src = pickup('book2')
    h = read()
    check('自动模式长按拿起小书', h.get('mode')=='lift' and h.get('carried')==['book2'],
          mode=h.get('mode'), carried=h.get('carried'))
    medium = item(base,'book1')
    over = xy(medium['x'],medium['y'],src[2])
    slide(xy(*src),over)
    h = read()
    check('小书横越中书时底面高于中书', h['hover']>medium['z']+medium['depth'] and
          item(h,'book2')['support']=='book1' and h['committed']==base['committed'],
          hover=h['hover'], obstacle=medium['depth'], support=item(h,'book2')['support'])
    large = item(base,'book0')
    slide(over,xy(large['x'],large['y'],src[2]))
    page.wait_for_timeout(150)
    snapshot('02-lift')
    stacked = finish()
    top = item(stacked,'book2')
    check('跨越后松手叠在大书上，未移动中书', stacked['steps']==1 and top['support']=='book0'
          and top['z']==large['depth'] and item(stacked,'book1')==medium, top=top)
    snapshot('03-stack')
    for cancel in [True, False]:
        grip = pickup('book0',-95,88)
        slide(xy(*grip),xy(grip[0],grip[1]+64,grip[2]))
        state = read()
        check('触摸露出边缘拿起整组'+('并准备取消' if cancel else '并准备放下'),
              set(state.get('carried',[]))=={'book0','book2'} and state.get('valid')
              and item(state,'book0')['y']-large['y']>43,
              carried=state.get('carried'), valid=state.get('valid'), mode=state.get('mode'))
        if cancel:
            snapshot('04-group')
        end = finish(cancel)
        if cancel:
            check('系统 touchCancel 还原整组且不进历史',end['items']==stacked['items'] and
                  end['steps']==1 and not end['dragging'], steps=end['steps'])
        else:
            delta = [item(end,k)['y']-item(stacked,k)['y'] for k in ['book0','book2']]
            check('整组放下保持相对位置，历史只增加一步',abs(delta[0]-delta[1])<.01 and
                  delta[0]>43 and end['steps']==2, dy=delta, steps=end['steps'])
    tap('#undo')
    undone = read()
    check('一次触摸撤销整组',undone['steps']==1 and undone['items']==stacked['items'],
          steps=undone['steps'])
    tap('#ruler')
    for axis,target in [('y',367),('x',518)]:
        handle = '#lines [data-handle="'+axis+'"]'
        page.locator(handle).wait_for(state='visible',timeout=1800)
        a = center(handle)
        b = xy(450,target) if axis=='y' else xy(target,255)
        fire('Start',a)
        slide(a,b)
        after = finish()
        line = next((g for g in after['lines'] if g['axis']==axis),{})
        check('桌边加号触摸新建'+('水平' if axis=='y' else '垂直')+'参考线',
              abs(line.get('value',-1000)-target)<3, requested=target, line=line)
    snapshot('05-lines')
    tap('#ruler')
    tap('#tune')
    tap('[data-tab="viewTab"]')
    page.wait_for_timeout(200)
    b = page.locator('#yaw').bounding_box()
    a = center('#yaw')
    fire('Start',a)
    slide(a,[a[0]+b['width']*.25,a[1]])
    s = finish()
    check('抽屉内拖动水平角，参考线和叠放保留', 15<=s['view']['yaw']<=25 and
          s['items']==stacked['items'] and s['lines']==after['lines'], camera=s['view'])
    snapshot('06-camera')
    tap('[data-camera="45"]')
    page.wait_for_timeout(210)
    check('选择预设后自动收起参数抽屉',read()['view']['yaw']==0 and
          page.evaluate("!document.body.classList.contains('open')"))
    page.set_viewport_size({'width':844,'height':390})
    page.wait_for_timeout(450)
    visible = visibility()
    check('旋转横屏后主控件完整且可触', all(b['visible'] for b in visible), controls=visible)
    snapshot('07-landscape')
    tap('[data-scene="tray"]')
    tap('[data-mode="lift"]')
    s = read()
    p = item(s,'cup1')
    z = p['depth']*.72
    a = xy(p['x']-14,p['y'],z)
    fire('Start',a)
    slide(a,xy(320,290,z))
    page.wait_for_timeout(150)
    snapshot('08-tray')
    final = finish()
    placed = item(final,'cup1')
    check('横屏切场景并触摸拿取杯子放入托盘',final['scene']=='tray' and placed['support']=='tray0'
          and placed['z']==item(final,'tray0')['depth'], cup=placed)
    trusted = page.evaluate('window.touchEvidence')
    check('Edge 可信触摸事件及真实取消事件已送达', trusted.get('pointerdown',0)>=15 and
          trusted.get('pointercancel',0)>=1, events=trusted)
    check('浏览器无页面异常',not report['errors'])


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='msedge',headless=True)
    report['version'] = browser.version
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2)
    page.on('pageerror',lambda e:report['errors'].append(str(e)))
    cdp = page.context.new_cdp_session(page)
    try:
        run()
    except Exception:
        report['errors'].append(traceback.format_exc())
        snapshot('error')
        raise
    finally:
        report['ok'] = not report['errors'] and all(c['pass'] for c in report['checks'])
        (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        browser.close()
