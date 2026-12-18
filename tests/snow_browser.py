"""Offline snow.html acceptance on Edge. Run after npm run build:snow.

python -B tests/snow_browser.py [desktop|mobile]
Input consists of browser mouse events or emulated touch. The game API is read-only.
"""
import hashlib
import json
import math
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'snow.html'
OUT = ROOT / 'evidence' / 'snow' / 'browser'


def poses(state):
    return [[p['id'], p['x'], p['y'], p['angle']] for p in state['items']]


def verify(browser, mobile):
    name = 'mobile' if mobile else 'desktop'
    width, height = (390, 844) if mobile else (1360, 840)
    ctx = browser.new_context(viewport=dict(width=width, height=height), offline=True,
                              device_scale_factor=2 if mobile else 1, has_touch=mobile,
                              is_mobile=mobile, reduced_motion='no-preference', service_workers='block')
    page = ctx.new_page()
    page.set_default_timeout(15000)
    cdp = ctx.new_cdp_session(page)
    checks, images, errors, external = [], [], [], []
    report = dict(sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(), browser=browser.version,
                  input='CDP touch emulation' if mobile else 'mouse', viewport=[width, height],
                  offline=True, checks=checks, screenshots=images, errors=errors, external=external)
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda event: errors.append(event.text) if event.type == 'error' else None)
    page.on('request', lambda req: external.append(req.url) if req.url.startswith(('https:', 'http:')) else None)

    def read():
        return page.evaluate('window.snow.read()')

    def wait(predicate):
        page.wait_for_function('()=>{const s=window.snow?.read?.();return !!s&&(' + predicate + ')}')
        return read()

    def snap(key):
        f = f'{name}-{key}.jpg'
        page.screenshot(path=OUT / f, quality=94, scale='css')
        images.append(f)

    def check(case, ok):
        s = read()
        checks.append(dict(case=case, passed=bool(ok), phase=s['phase'], steps=s['steps'],
                           items=poses(s), blocked=s['blocked'], ready=s['ready']))
        if not ok:
            raise AssertionError(str(checks[-1]))

    def click(selector):
        if mobile:
            page.tap(selector)
        else:
            page.click(selector)

    def xy(x, y, z):
        return page.evaluate('p=>window.snow.xy(...p)', [x, y, z])

    def piece(key):
        return next(p for p in read()['items'] if p['id'] == key)

    def touch(kind, point=None):
        points = [] if point is None else [dict(id=1, x=point[0], y=point[1],
                                                 radiusX=4, radiusY=4, force=.55)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))

    def drag(key, x, y, hold=False):
        p = piece(key)
        z = p['depth'] * .48
        start, end = xy(p['x'], p['y'], z), xy(x, y, z)
        if mobile:
            touch('Start', start)
        else:
            page.mouse.move(*start)
            page.mouse.down()
        if hold:
            page.wait_for_timeout(480)
        steps = max(1, min(9, int(math.dist(start, end)/11)))
        for k in range(1, steps+1):
            q = [a+(b-a)*k/steps for a, b in zip(start, end)]
            if mobile:
                touch('Move', q)
            else:
                page.mouse.move(*q)
        page.wait_for_timeout(100)
        if hold:
            snap('carry')
        if mobile:
            touch('End')
        else:
            page.mouse.up()
        page.wait_for_timeout(200)

    try:
        page.goto(HTML.as_uri())
        wait("s.phase==='edit'")
        page.wait_for_timeout(850)
        initial = poses(read())
        check('开局六件，三处压轨，不可发车',
              len(initial) == 6 and set(read()['blocked']) == {'pine', 'gift', 'cottage'} and not read()['ready'])
        snap('start')
        click('#depart')
        check('轨道被占时不可发车', read()['phase']=='edit' and not read()['ready'])
        click('#sound')
        check('声音开关', page.locator('#sound').get_attribute('aria-pressed')=='false')
        click('#view')
        page.wait_for_timeout(780)
        click('#view')
        page.wait_for_timeout(800)
        check('切换视角保留场景', poses(read())==initial and read()['steps']==0)
        click('#sound')
        p = piece('station')
        anchor = xy(p['x'], p['y'], p['depth']*.48)
        (page.touchscreen.tap if mobile else page.mouse.click)(*anchor)
        wait("s.selected==='station'")
        click('#cw')
        wait('s.steps===1')
        check('点选车站顺时针旋转', abs(piece('station')['angle']-p['angle']) > .01)
        click('#undo')
        wait('s.steps===0')
        check('撤销还原角度和位置', poses(read()) == initial)

        p = piece('station')
        drag('gift', p['x'], p['y'], hold=True)
        check('长按提起后重叠拒放，保留原布局', poses(read()) == initial and not read()['steps'])
        drag('pine', -2.6, .5)
        check('平推松树，尚有两处压轨', read()['steps'] == 1 and len(read()['blocked']) == 2)
        click('#reset')
        wait('s.steps===0')
        check('重置还原全部', poses(read()) == initial)
        moves = [('pine', -2.6, .5), ('cottage', 1.70, -1.65), ('gift', 2.58, .55)]
        if mobile:
            moves = [('cottage', 1.5, -1.55), ('pine', -2.5, 1.2), ('gift', 5.35, 2.25)]
        for n, (key, x, y) in enumerate(moves, 1):
            drag(key, x, y)
            s = read()
            check('移开 '+key, s['steps'] == n and key not in s['blocked']
                  and len(s['blocked']) == 3-n and s['ready'] == (n == 3))
        result = poses(read())
        snap('clear')
        click('#depart')
        wait("s.phase==='watch'")
        page.wait_for_timeout(950)
        check('发车沿用当前布局', poses(read()) == result)
        snap('ride')
        click('#skip')
        wait("s.phase==='review'")
        check('跳过演出仍可再摆', poses(read()) == result)
        click('#again')
        wait("s.phase==='edit'")
        click('#undo')
        wait('s.steps===2')
        check('再摆撤销末步重新压轨', not read()['ready'] and read()['blocked'] == ['gift'])
        drag(*moves[-1])
        wait('s.ready')
        result = poses(read())
        click('#depart')
        wait("s.phase==='watch'")
        wait("s.phase==='review'")
        check('完整一圈没有偷换布局', poses(read()) == result)
        click('#save')
        wait("s.phase==='saved'")
        check('主动收好', poses(read()) == result)
        snap('saved')
        click('#replay')
        wait("s.phase==='watch'")
        click('#skip')
        wait("s.phase==='saved'")
        check('重播不要求再次收好', poses(read())==result and read()['steps']==0)
        page.reload()
        wait("s.phase==='saved'")
        check('刷新后恢复同一小镇', poses(read())==result)
        click('#again')
        wait("s.phase==='edit'")
        check('收好后再摆', poses(read()) == result)
        check('离线无请求、无页面错误', not errors and not external)
    except Exception as exc:
        report['failure'] = str(exc)
        try:
            snap('failure')
            report['state'] = read()
        except Exception as diagnostic:
            report['diagnostic'] = str(diagnostic)
        raise
    finally:
        report['passed'] = sum(c['passed'] for c in checks)
        report['complete'] = 'failure' not in report
        (OUT / f'{name}.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
        ctx.close()
    print(name, len(checks), 'passed', flush=True)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    targets = sys.argv[1:] or ['desktop', 'mobile']
    with sync_playwright() as pw:
        edge = pw.chromium.launch(channel='msedge', headless=True,args=['--enable-unsafe-swiftshader'])
        try:
            for target in targets:
                if target not in ('desktop', 'mobile'):
                    raise ValueError('Use desktop or mobile')
                verify(edge, target == 'mobile')
        finally:
            edge.close()
