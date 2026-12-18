"""Offline end-to-end authoring checks. Only read projections and snapshots."""
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'snow-editor.html'
OUT = ROOT / 'evidence' / 'workshop' / 'editing'


def verify(browser):
    ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, offline=True,
                              has_touch=True, accept_downloads=True, service_workers='block')
    page = ctx.new_page()
    page.set_default_timeout(24000)
    errors, requests, checks, shots = [], [], [], []
    report = dict(browser=browser.version, offline=True, checks=checks, errors=errors,
                  external=requests, screenshots=shots, sha256=hashlib.sha256(HTML.read_bytes()).hexdigest())
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda e: errors.append(e.text) if e.type == 'error' else None)
    page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)

    def check(case, ok):
        checks.append(dict(case=case, passed=bool(ok)))
        if not ok:
            raise AssertionError(case)

    def snap(name):
        page.wait_for_timeout(260)
        page.screenshot(path=OUT / (name + '.jpg'), quality=94)
        shots.append(name + '.jpg')

    def ready():
        page.locator('#loading').wait_for(state='hidden')
        page.wait_for_timeout(350)

    def read():
        return page.evaluate('workshop.read()')

    def level():
        return read()['level']

    def gesture(a, b):
        page.mouse.move(*a)
        page.mouse.down()
        page.mouse.move(*b, steps=6)
        page.mouse.up()
        page.wait_for_timeout(160)

    def point(x, y, z=0):
        return page.evaluate('p=>workshop.xy(...p)', [x, y, z])

    def upload(data):
        page.set_input_files('#file', dict(name='draft.json', mimeType='application/json',
                                            buffer=json.dumps(data, ensure_ascii=False).encode()))
        page.wait_for_timeout(400)

    def fill(selector, text):
        page.locator(selector).fill(str(text))
        page.locator(selector).blur()

    try:
        page.goto(HTML.as_uri())
        ready()
        start = level()
        check('原关数据与占轨正确', len(start['items']) == 6 and len(read()['inspection']['blocked']) == 3)
        snap('station')
        gesture(point(-4.22, -.1, 1.2), point(-2.6, .5, 1.2))
        moved = level()
        check('拖动只改选中物件，其他物件不受物理推挤', len(read()['inspection']['blocked']) == 2 and
              [p['id'] for p, q in zip(start['items'], moved['items']) if p != q] == ['pine'])
        page.click('#undoBtn')
        check('一次拖动只需一次撤销', level() == start)
        page.click('#redoBtn')
        check('重做恢复落点', level() == moved)
        page.click('#undoBtn')
        page.click('[data-object="gift"]')
        page.click('#right')
        check('选中后转向', level()['items'][4]['angle'] == 39)
        page.click('#clone')
        check('复制为独立实例', level()['items'][-1]['id'] == 'gift2' and len(level()['items']) == 7)
        page.click('#remove')
        check('删除不影响同类实例', len(level()['items']) == 6 and level()['items'][4]['angle'] == 39)
        page.click('#undoBtn')
        page.click('#undoBtn')
        page.click('#undoBtn')
        check('撤销恢复顺序和角度', level() == start)

        page.click('[data-object="gift"]')
        box = page.locator('#scrub').bounding_box()
        gesture([box['x']+20, box['y']+9], [box['x']+box['width']*.8, box['y']+9])
        check('拖动滑杆预览朝向', level() != start)
        page.click('#undoBtn')
        check('滑杆拖动只产生一次撤销', level() == start)
        box = page.locator('button[data-kind="gift"]').bounding_box()
        gesture([box['x']+20, box['y']+20], point(-1.12, -1.38))
        check('从素材栏拖入重叠摆件', len(level()['items']) == 7 and
              set(read()['inspection']['invalid']) == {'gift2', 'station'})
        page.click('#preview')
        check('重叠禁止试玩并定位', not page.is_visible('#playtest') and page.is_visible('#toast'))
        snap('collision')
        page.click('#undoBtn')
        check('移除冲突后可恢复原始开局', level() == start and not read()['inspection']['errors'])
        page.click('#preview')
        page.locator('iframe').wait_for()
        frame = page.frames[-1]
        frame.wait_for_function("()=>window.snow?.read?.()?.phase==='edit'")
        page.wait_for_timeout(600)
        snap('preview')
        offset = page.locator('iframe').bounding_box()

        def game_point(x, y, z):
            u, v = frame.evaluate('p=>snow.xy(...p)', [x, y, z])
            return [u + offset['x'], v + offset['y']]

        for key, x, y in [('pine', -2.6, .5), ('cottage', 1.7, -1.65), ('gift', 2.58, .55)]:
            piece = next(p for p in frame.evaluate('snow.read().items') if p['id'] == key)
            h = piece['depth']*.48
            gesture(game_point(piece['x'], piece['y'], h), game_point(x, y, h))
        check('在隔离试玩中真实整理至发车', frame.evaluate('snow.read().ready'))
        frame.click('#depart')
        frame.wait_for_function("()=>snow.read().phase==='review'")
        frame.click('#save')
        check('试玩到站与收好', frame.evaluate("snow.read().phase==='saved'") and
              page.inner_text('#playStatus') == '已通关')
        page.click('#return')
        page.wait_for_function("()=>!document.querySelector('iframe')")
        check('返回不改动草稿，标记仅属于已验证的开局', level() == start and page.inner_text('#verified') == '已试玩通关')
        page.click('[data-theme="aurora"]')
        check('更改后验证标记失效', page.inner_text('#verified') != '已试玩通关')
        fill('#title', '北风来信')
        design = level()
        with page.expect_download() as download:
            page.click('#saveBtn')
        path = OUT / 'draft.json'
        download.value.save_as(path)
        check('JSON 保存', design == json.loads(path.read_text(encoding='utf8')))
        page.reload()
        ready()
        check('本机草稿刷新保留', level() == design)
        page.click('#projects')
        page.locator('#drafts div').first.get_by_text('复制', exact=True).click()
        check('复制草稿保留摆放，副本可独立编辑', level()['items'] == design['items'] and
              level()['title'] == design['title'] + ' 副本')
        page.click('#projects')
        page.click('#blank')
        page.click('#publishBtn')
        check('空白关卡禁止直接发布', not level()['items'] and page.is_visible('#toast'))
        page.set_input_files('#file', path)
        page.wait_for_function("()=>workshop.read().level.title==='北风来信'")
        check('导入恢复作品', level() == design)
        upload({**design, 'items': design['items']*2})
        check('重复编号拒绝且草稿未改', level() == design and '重复' in page.inner_text('#toast'))
        page.click('#projects')
        page.click('#aurora')
        check('切换新关包含九件占轨', len(read()['inspection']['blocked']) == 9)
        page.wait_for_timeout(3000)
        snap('polar')
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(500)
        snap('mobile')
        check('窄屏素材全部可见', page.locator('#palette button').evaluate_all('''buttons =>
            buttons.length === 6 && buttons.every(b=>{
              const r=b.getBoundingClientRect();
              return r.bottom<=innerHeight && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            })'''))
        page.tap('[data-show="inspector"]')
        before = level()['items'][0]['angle']
        page.tap('#left')
        check('窄屏触控属性面板可用', level()['items'][0]['angle'] == before-15)
        page.tap('#undoBtn')
        page.tap('[data-show="library"]')
        page.tap('button[data-kind="gift"]')
        check('窄屏点击素材只添加一件', len(level()['items']) == 13)
        check('离线无网络请求、无页面错误', not requests and not errors)
        report['complete'] = True
    except Exception as exc:
        report['failure'] = str(exc)
        try:
            snap('failure')
            report['state'] = read()
        except Exception:
            pass
        raise
    finally:
        report['passed'] = sum(c['passed'] for c in checks)
        (OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
        ctx.close()
    print(len(checks), 'workshop checks passed')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        edge = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-unsafe-swiftshader'])
        try:
            verify(edge)
        finally:
            edge.close()
