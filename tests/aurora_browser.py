"""After npm run build:editor, run python -B tests/aurora_browser.py [desktop|mobile].

All gameplay uses mouse or CDP touch events. Game state and projection are read-only.
"""
import hashlib
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
from snow_browser import poses

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'aurora.html'
OUT = ROOT / 'evidence' / 'workshop' / 'aurora'


def verify(browser, mobile):
    name = 'mobile' if mobile else 'desktop'
    width, height = (390, 844) if mobile else (1360, 840)
    ctx = browser.new_context(viewport=dict(width=width, height=height), offline=True,
                              device_scale_factor=2 if mobile else 1, is_mobile=mobile,
                              has_touch=mobile, service_workers='block')
    page = ctx.new_page()
    page.set_default_timeout(35000)
    cdp = ctx.new_cdp_session(page)
    checks, images, errors, external = [], [], [], []
    report = dict(sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(), browser=browser.version,
                  input='CDP touch emulation' if mobile else 'mouse', viewport=[width, height],
                  offline=True, checks=checks, screenshots=images, errors=errors, external=external)
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda e: errors.append(e.text) if e.type == 'error' else None)
    page.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    click = page.tap if mobile else page.click

    def read():
        return page.evaluate('window.snow.read()')

    def phase(name):
        page.wait_for_function('name => window.snow?.read?.()?.phase === name', arg=name)
        return read()

    def check(case, success):
        state = read()
        checks.append(dict(case=case, passed=bool(success), steps=state['steps'], phase=state['phase'],
                           ready=state['ready'], blocked=state['blocked'], items=poses(state)))
        if not success:
            raise AssertionError(checks[-1])

    def snap(key):
        filename = f'{name}-{key}.jpg'
        page.screenshot(path=OUT / filename, quality=93, scale='css')
        images.append(filename)

    def touch(kind, point=None):
        points = [] if point is None else [dict(id=1, x=point[0], y=point[1], radiusX=4, radiusY=4)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=points))

    def drag(key, x, y):
        piece = next(p for p in read()['items'] if p['id'] == key)
        z = piece['depth'] * .48
        start, end = page.evaluate('ps=>ps.map(p=>window.snow.xy(...p))', [
            [piece['x'], piece['y'], z], [x, y, z]])
        if mobile:
            touch('Start', start)
        else:
            page.mouse.move(*start)
            page.mouse.down()
        for step in range(1, 7):
            point = [a+(b-a)*step/6 for a, b in zip(start, end)]
            if mobile:
                touch('Move', point)
            else:
                page.mouse.move(*point)
        if mobile:
            touch('End')
        else:
            page.mouse.up()
        page.wait_for_timeout(150)

    try:
        page.goto(HTML.as_uri())
        s = phase('edit')
        check('极光快递开局十二件，九件压轨', page.locator('h1').inner_text() == '极光快递'
              and len(s['items']) == 12 and len(s['blocked']) == 9 and not s['ready'])
        page.wait_for_timeout(600)
        snap('start')
        click('#depart')
        check('起始布局不能发车', read()['phase'] == 'edit')
        click('#view')
        page.wait_for_timeout(1200)
        moves = [('cottage', -1.6, -2.3), ('pine', -2.54, .78), ('snowman', 2.98, -.63),
                 ('cottage2', 1.74, -1.88), ('pine2', .18, -2.77), ('snowman2', 1.44, 5.62),
                 ('gift2', -2.88, -.63), ('gift3', 2.18, 2.36), ('deer2', 2.85, 1.0)]
        for step, (key, x, y) in enumerate(moves, 1):
            drag(key, x, y)
            s = read()
            check('移开 '+key, s['selected'] == key and s['steps'] == step and key not in s['blocked']
                  and len(s['blocked']) == 9-step and s['ready'] == (step == 9))
            if step == 8:
                click('#depart')
                check('剩一件仍不能发车', read()['phase'] == 'edit')
        click('#undo')
        check('撤销最后一次拖动后重新占轨', read()['blocked'] == ['deer2'] and not read()['ready'])
        drag(*moves[-1])
        check('重摆末件，九步开通', read()['ready'] and read()['steps'] == 9)
        layout = poses(read())
        snap('clear')
        click('#view')
        page.wait_for_timeout(1200)
        click('#depart')
        phase('watch')
        page.wait_for_timeout(1200)
        snap('ride')
        check('完整一圈，保留玩家布局', poses(phase('review')) == layout)
        click('#save')
        check('主动收好', poses(phase('saved')) == layout)
        page.reload()
        check('刷新后恢复作品', poses(phase('saved')) == layout)
        click('#again')
        check('再摆时布局不丢失', poses(phase('edit')) == layout)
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
    with sync_playwright() as pw:
        edge = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-unsafe-swiftshader'])
        try:
            for target in sys.argv[1:] or ['desktop', 'mobile']:
                if target not in ('desktop', 'mobile'):
                    raise ValueError('Use desktop or mobile')
                verify(edge, target == 'mobile')
        finally:
            edge.close()
