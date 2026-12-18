"""Re-create the aurora level in an empty workshop, using only visible controls.

Run npm run build:editor, then python -B tests/workshop_author.py.
The source JSON is the designer's reference sheet, never imported in the UI.
The exported game runs offline in a second, clean browser context.
"""
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / 'snow-editor.html'
SHEET = ROOT / 'src' / 'snow' / 'levels' / 'aurora.json'
OUT = ROOT / 'evidence' / 'workshop' / 'author'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(browser):
    level = json.loads(SHEET.read_text(encoding='utf8'))
    checks, errors, requests, shots, exports = [], [], [], [], {}
    report = dict(browser=browser.version, offline=True, editorSha256=sha(EDITOR),
                  referenceSha256=sha(SHEET), input='Blank project, palette clicks and field edits only',
                  checks=checks, errors=errors, external=requests, screenshots=shots, exports=exports)

    def open_offline(path):
        ctx = browser.new_context(viewport={'width': 1520, 'height': 980}, offline=True,
                                  service_workers='block', accept_downloads=True)
        page = ctx.new_page()
        page.set_default_timeout(20000)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        page.on('request', lambda req: requests.append(req.url) if req.url.startswith(('http:', 'https:'))
                or (req.url.startswith('file:') and req.url != path.as_uri()) else None)
        page.goto(path.as_uri())
        return page

    def check(case, ok, **details):
        checks.append(dict(case=case, passed=bool(ok), **details))
        if not ok:
            raise AssertionError(str(checks[-1]))

    def snap(name):
        file = name + '.jpg'
        # Let the shared WebGL stage draw the last confirmed input.
        page.wait_for_timeout(300)
        page.screenshot(path=OUT / file, quality=94)
        shots.append(file)

    def fill(field, value):
        control = page.locator('#' + field)
        control.fill(str(value))
        control.blur()

    def download(selector, filename):
        with page.expect_download() as pending:
            page.locator(selector).click()
        path = OUT / filename
        pending.value.save_as(path)
        exports[filename] = dict(name=pending.value.suggested_filename, sha256=sha(path))
        return path

    page = open_offline(EDITOR)
    try:
        page.locator('#loading').wait_for(state='hidden')
        page.locator('#projects').click()
        page.locator('#blank').click()
        entries = page.locator('#objects button')
        check('从空白关卡开始', entries.count() == 0)
        fill('title', level['title'])
        sky = page.locator(f'[data-theme="{level["theme"]}"]')
        sky.click()
        check('标题与天空已设置', page.locator('#name').inner_text() == level['title']
              and sky.get_attribute('aria-pressed') == 'true')
        snap('blank')

        for number, item in enumerate(level['items'], 1):
            page.locator(f'#palette button[data-kind="{item["kind"]}"]').click()
            for key in ('x', 'y', 'angle'):
                fill(key, item[key])
            pose = {key: float(page.locator('#' + key).input_value()) for key in ('x', 'y', 'angle')}
            check('摆入 ' + item['id'], entries.count() == number and
                  all(item[k] == v for k, v in pose.items()), pose=pose,
                  count=entries.count(), blocked=page.locator('#blocked').inner_text())
            if number == 6:
                snap('half')

        blocked = page.locator('#blocked').inner_text().strip()
        check('完成 12 件摆放，9 件占轨，允许导出',
              entries.count() == 12 and int(blocked) == 9 and page.locator('#publishBtn').is_enabled(),
              advice=page.locator('#advice').inner_text())
        snap('ready')
        design = download('#saveBtn', 'aurora.json')
        saved = json.loads(design.read_text(encoding='utf-8-sig'))
        check('保存的 JSON 与美术表逐字段一致', saved == level, saved=saved)
        game = download('#publishBtn', 'aurora.html')
        generated = ROOT / 'aurora.html'
        if generated.is_file():
            report['sameAsBuild'] = sha(generated) == sha(game)
            check('界面导出与命令行构建逐字节相同', report['sameAsBuild'])

        page.context.close()
        page = open_offline(game)
        page.locator('#load').wait_for(state='hidden')
        page.locator('#edit').wait_for(state='visible')
        package = json.loads(page.locator('#snow-level').text_content())
        check('独立 HTML 携带相同 12 件摆放，非试玩模式',
              package['level'] == level and len(package['level']['items']) == 12 and not package['preview'])
        message = page.locator('#message').inner_text()
        check('导出游戏在全新离线环境启动并提示 9 件占轨',
              page.locator('h1').inner_text() == level['title'] and
              int(page.locator('#message em').inner_text()) == 9, message=message)
        snap('game')
        check('编辑与游戏均无外部请求和页面错误', not requests and not errors)
    except Exception as exc:
        report['failure'] = str(exc)
        if not page.is_closed():
            snap('failure')
        raise
    finally:
        report['complete'] = 'failure' not in report
        report['passed'] = sum(c['passed'] for c in checks)
        (OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
        page.context.close()
    print('workshop_author', len(checks), 'passed', 'sameAsBuild', report.get('sameAsBuild'))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        edge = pw.chromium.launch(channel='msedge', headless=True, args=['--enable-unsafe-swiftshader'])
        try:
            verify(edge)
        finally:
            edge.close()
