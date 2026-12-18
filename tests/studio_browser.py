"""Offline S2.2.2 acceptance. Run with Python Playwright and installed Edge.

Usage: python tests/studio_browser.py [desktop|mobile]
Only pointer, keyboard and page navigation actions change the game state.
"""
import hashlib
import json
import math
import sys
import time
import csv
import io
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "studio.html"
OUT = ROOT / "evidence" / "s222" / "browser"


def poses(items):
    return [[q["id"], round(q["x"], 5), round(q["y"], 5), round(q["angle"], 5),
             bool(q.get("parked"))] for q in items] if items is not None else None


def verify(browser, mobile):
    name = "mobile" if mobile else "desktop"
    width, height = (390, 844) if mobile else (1360, 840)
    context = browser.new_context(
        viewport={"width": width, "height": height}, has_touch=mobile,
        is_mobile=mobile, device_scale_factor=2 if mobile else 1,
        reduced_motion="no-preference", offline=True, service_workers="block",
    )
    page = context.new_page()
    cdp = context.new_cdp_session(page)
    page.set_default_timeout(10000)
    begun = time.monotonic()
    errors, network, checks, photos, studies = [], [], [], [], []
    report = dict(sha256=hashlib.sha256(HTML.read_bytes()).hexdigest(), browser=browser.version,
                  input="CDP touch simulation" if mobile else "Playwright mouse",
                  viewport=[width, height], offline=True, checks=checks, screenshots=photos,
                  sessions=studies, errors=errors, network=network)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda r: network.append(r.url) if r.url.startswith(("http:", "https:")) else None)

    def elapsed():
        return round((time.monotonic() - begun) * 1000)

    def read():
        return page.evaluate("window.s2.read()")

    def wait(condition):
        page.wait_for_function("()=>{const s=window.s2?.read();return !!s&&(" + condition + ")}")

    def settle(phase="edit"):
        wait(f"s.phase==='{phase}' && !s.held && !s.paused && !s.busy")
        page.wait_for_timeout(140)
        wait(f"s.phase==='{phase}' && !s.held && !s.paused && !s.busy")
        return read()

    def visit(phase, *, reload=False, blind=False):
        if reload:
            page.reload()
        else:
            page.goto(HTML.as_uri() + ("?blind=1" if blind else ""))
        wait("s.frame>0 && s.scale>0")
        page.wait_for_timeout(620)
        return settle(phase)

    def click(selector):
        if mobile:
            page.tap(selector)
        else:
            page.click(selector)

    def visible(selector):
        return page.is_visible(selector)

    def snap(key):
        file = f"{name}-{key}.jpg"
        page.screenshot(path=OUT / file, quality=95, scale="css")
        photos.append(file)

    def check(case, ok, state=None, **fields):
        s = state or read()
        checks.append(dict(case=case, passed=bool(ok), ms=elapsed(), phase=s["phase"], steps=s["steps"],
                           items=poses(s["items"]), ready=s["ready"], parked=s["goal"]["parked"],
                           covered=s["goal"]["coveredIds"], gesture=s["gesture"],
                           progress=s["progress"], **fields))
        if not ok:
            raise AssertionError(f"{name} / {case}: {checks[-1]}")

    def checkpoint(key):
        s = read()
        studies.append(dict(action=key, ms=elapsed(), build=s["build"], study=s["study"],
                            saved=poses(s["saved"]), draft=poses(s["draft"])))

    def touch(event, point=None):
        points = [] if point is None else [dict(id=1, x=point[0], y=point[1], radiusX=4, radiusY=4, force=.6)]
        cdp.send("Input.dispatchTouchEvent", dict(type="touch" + event, touchPoints=points))

    def drag(index, dx, dy, *, u=.5, hold=False, cancel=False, preview=None):
        s = settle()
        sx, sy = s["scale"], s["scale"] * math.sin(math.radians(s["elevation"]))
        x, y = page.evaluate("([u,i])=>window.s2.spot(u,0,i)", [u, index])
        target = (x + dx * sx, y + dy * sy)
        # The first push sample must arrive before the long-press threshold.
        if mobile:
            touch("Start", (x, y))
        else:
            page.mouse.move(x, y)
            page.mouse.down()
        if hold:
            wait("s.gesture?.kind==='carry'")
        if mobile:
            touch("Move", target)
            page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
        else:
            page.mouse.move(*target)
        current = read()
        check("实操命中 " + str(index), current["held"] == s["items"][index]["id"]
              and poses(current["committed"]) == poses(s["committed"]), current,
              screenFrom=[x, y], screenTo=target, delta=[dx, dy], carry=hold, cancel=cancel)
        if preview:
            preview(current)
        if mobile:
            touch("Cancel" if cancel else "End")
        else:
            if cancel:
                page.keyboard.press("Escape")
            page.mouse.up()
        return settle()

    def arrange(offset=0.0):
        def place(i,x,y):
            p=read()['items'][i]
            return drag(i,x-p['x'],y-p['y'],hold=True)
        place(0,146,270+offset)
        green=place(3,134,224+offset)
        check("提起绿笔靠齐红笔",green['items'][0]['angle']==green['items'][3]['angle'],green)
        turn=drag(1,0,112,u=.08)
        check("拨黄笔朝向左组",abs(turn['items'][1]['angle']+15)<6,turn)
        left=place(1,158,316+offset)
        check("三笔成组还有两支落单", not left['ready'] and not left['goal']['covered'] and not visible('#save'),left)
        b=left['items'][2]
        group=place(4,b['x'],b['y']+50)
        check("同组同向，两组相反也能收好", group['ready'] and group['goal']['neat']
              and len(group['goal']['order']['groups'])==2 and visible('#save'),group)
        return group

    def watch(*, skip=False, replay=False, destination="review", capture=None):
        before = read()
        click("#replay" if replay else "#watch")
        wait("s.phase==='watch' && s.progress!==null")
        if not skip:
            wait("s.phase==='watch' && s.progress>=.29 && s.cinema")
        during = read()
        cinema = during.get("cinema")
        check("重播开始" if replay else "欣赏开始",
              during["phase"] == "watch" and visible("#skip") and not visible("#save")
              and not visible("#edits") and poses(during["committed"]) == poses(before["committed"]),
              during, cinema=cinema)
        if skip:
            click("#skip")
        else:
            check("演出读取当前摆法", cinema and cinema["ready"] == before["goal"]["ready"]
                  and set(cinema["coveredIds"]) == set(before["goal"]["coveredIds"])
                  and cinema["reduced"] == before["reduced"]
                  and all(math.isfinite(cinema["focus"][k]) for k in ("x", "y")), during,
                  cinema=cinema)
            if capture:
                snap(capture)
        after = settle(destination)
        check("跳过不改位置" if skip else "放映完成不改位置",
              poses(after["items"]) == poses(before["items"]) and after["steps"] == before["steps"]
              and visible("#again") and visible("#replay"), after)
        return after

    def preview_lock(s):
        check("推移时禁用编辑与确认", s["gesture"]["kind"] == "push"
              and page.is_disabled("#undo") and not visible("#watch") and not visible("#save"), s)
        check("偏心推动紫笔", s["items"][4]["y"] > 432 and s["items"][4]["angle"] < 168
              and s["goal"]["valid"], s)
        snap("push")

    def invalid_drop(s):
        check("抬起叠在黄笔上不可放下", s["gesture"]["kind"] == "carry"
              and not s["gesture"]["valid"] and s["gesture"]["dropBlocked"]
              and not s["gesture"]["blocked"] and s["goal"]["blocked"] == "pencil", s)

    try:
        s = visit("edit")
        report["build"] = s["build"]
        initial = poses(s["items"])
        check("开局五笔三支压纸", len(initial) == 5 and len(s["goal"]["coveredIds"]) == 3
              and not s["ready"] and s["elevation"] == 69 and not s["reduced"] and not s["steps"]
              and visible("#watch") and not visible("#save") and not visible("#error")
              and page.evaluate("document.documentElement.scrollWidth<=innerWidth"), s)
        snap("start")
        click("#mute")
        wait("s.muted")
        click("#hint")
        wait("s.hint")
        s = read()
        check("静音仍能手动提示压纸笔", s["hint"] in s["goal"]["coveredIds"] and s["muted"],
              s, hint=s["hint"])
        snap("hint")
        click("#settings")
        wait("s.paused")
        click('#options [data-angle="90"]')
        click("#close")
        s = settle()
        check("设置可切换到俯视", s["elevation"] == 90 and poses(s["items"]) == initial, s)
        s = drag(3, 0, 45, u=.93)
        check("从绿色笔端拨动", s["steps"] == 1 and s["items"][3]["angle"] > -17, s)
        click("#undo")
        s = settle()
        check("撤销旋转", poses(s["items"]) == initial and not s["steps"], s)
        click("#settings")
        click('#options [data-angle="69"]')
        click("#resume")
        s = settle()
        check("恢复斜视", s["elevation"] == 69, s)
        s = drag(0, 0, 135, cancel=True, preview=preview_lock)
        check("取消整次偏转与推挤", poses(s["items"]) == initial and not s["steps"], s)
        s = drag(0, 62, -91, hold=True, preview=invalid_drop)
        check("非法落点回退", poses(s["items"]) == initial and not s["steps"], s)
        s = drag(0, -405, 0, u=.68)
        check("红笔中心越界暂存", s["goal"]["parked"] == ["pencil0"] and s["steps"] == 1
              and visible('[data-retrieve="pencil0"]') and visible("#watch") and not visible("#save"), s)
        snap("tray")
        click("#bookmark")
        wait("s.draft && !s.dirty")
        s = settle()
        check("暂存状态可存草稿", poses(s["draft"]) == poses(s["items"]) and not s["saved"], s)
        watch(skip=True)
        click("#again")
        s = settle()
        check("欣赏后暂存笔仍可拾回", s["goal"]["parked"] == ["pencil0"]
              and visible('[data-retrieve="pencil0"]'), s)
        click('[data-retrieve="pencil0"]')
        s = settle()
        check("拾回可继续", not s["goal"]["parked"] and s["goal"]["valid"] and s["steps"] == 2, s)
        click("#undo")
        s = settle()
        check("撤销拾回", s["goal"]["parked"] == ["pencil0"], s)
        click("#reset")
        s = settle()
        check("重置五笔", poses(s["items"]) == initial and not s["steps"], s)

        s = drag(0, -218, 0)
        check("红笔移开", s["goal"]["coveredIds"] == ["pencil1", "pencil2"] and s["steps"] == 1, s)
        partial = poses(s["items"])
        s = watch(capture="unfinished")
        check("未完成也能欣赏，不能收好", not s["ready"] and not visible("#save"), s)
        click("#again")
        s = settle()
        check("再摆保留进度", poses(s["items"]) == partial and s["steps"] == 1, s)
        s = drag(1, 0, -114)
        check("黄笔移开，剩蓝笔尖", s["goal"]["coveredIds"] == ["pencil2"] and s["steps"] == 2, s)
        click("#bookmark")
        wait("s.draft && !s.dirty")
        s = settle()
        first_draft = poses(s["items"])
        check("草稿保留在编辑页", poses(s["draft"]) == first_draft and not s["saved"]
              and s["persistence"] == "session", s)
        checkpoint("首次草稿")
        s = visit("home", reload=True)
        check("刷新恢复草稿", poses(s["draft"]) == first_draft and not s["saved"]
              and visible("#open") and not visible("#finished"), s)
        click("#open")
        s = settle()
        check("继续草稿无虚构撤销历史", poses(s["items"]) == first_draft and not s["steps"], s)
        s = drag(2, 25, 0)
        check("旧版误判场景：纸面腾空但彩铅散放", not s["ready"] and not s["goal"]["parked"]
              and not s["goal"]["covered"] and not visible("#save") and visible("#watch") and visible("#hint")
              and s["goal"]["order"]["issue"]=="alone" and s["study"]["current"]["goalCount"]==0,s)
        snap("scattered")
        click("#hint")
        wait("s.hint")
        check("提示指向落单彩铅","落单" in page.locator('#toast').inner_text())
        watch(skip=True)
        check("散放欣赏后仍不能收好",not visible("#save") and visible('#pending'))
        click('#again')
        settle()
        s=arrange()
        moved=drag(3,-17,4.5)
        check("只错开组内端头就撤回达标",not moved["ready"] and not moved["goal"]["covered"]
              and not visible("#save") and moved["goal"]["order"]["issue"]=="edge",moved)
        click('#undo')
        s=settle()
        check("撤销端头偏移能恢复达标",s["ready"] and visible("#save"),s)
        complete = poses(s["items"])
        idle = time.monotonic()
        page.wait_for_timeout(10100)
        s = read()
        check("达标后静置十秒不自动结束", s["phase"] == "edit" and s["ready"] and not s["saved"]
              and poses(s["items"]) == complete and not s["hint"] and visible("#save"), s,
              waitedMs=round((time.monotonic()-idle)*1000), observedIdleMs=s["study"]["current"]["longestIdleMs"])
        snap("ready")
        s = drag(2, -42, 0)
        check("达标后仍可摆回纸上", not s["ready"] and not visible("#save"), s)
        click("#undo")
        s = settle()
        check("撤销恢复达标", s["ready"] and poses(s["items"]) == complete, s)
        watch(skip=True)
        watch(replay=True, capture="cinema")
        click("#save")
        s = settle("saved")
        check("明确收好才记完成", poses(s["saved"]) == complete and not s["draft"]
              and not s["steps"] and not s["dirty"] and not visible("#save")
              and s["study"]["rounds"][-1]["confirmCount"] == 1, s)
        snap("saved")
        checkpoint("第一次收好")
        s = visit("home", reload=True)
        check("刷新恢复成品", poses(s["saved"]) == complete and not s["draft"] and visible("#finished"), s)
        click("#finished")
        s = settle("saved")
        check("查看已收好", poses(s["items"]) == complete, s)
        click("#settings")
        click("#reduce")
        click("#resume")
        s = settle("saved")
        check("减少动效开关生效", s["reduced"], s)
        watch(replay=True, destination="saved", capture="calm")
        click("#again")
        settle()
        s = drag(2, -48, 0)
        changed = poses(s["items"])
        check("改摆不改旧作", not s["ready"] and changed != complete and poses(s["saved"]) == complete, s)
        click("#bookmark")
        wait("s.draft && !s.dirty")
        checkpoint("成品与草稿并存")
        s = visit("home", reload=True)
        check("刷新后两份快照独立", poses(s["draft"]) == changed and poses(s["saved"]) == complete
              and visible("#open") and visible("#finished"), s)
        snap("library")
        click("#finished")
        s = settle("saved")
        check("旧作仍可独立查看", poses(s["items"]) == complete, s)
        click("#home")
        settle("home")
        click("#open")
        s = settle()
        check("继续上次草稿", poses(s["items"]) == changed and not s["ready"], s)
        drag(2, 45, 0)
        click("#home")
        page.wait_for_selector("#exit[open]")
        click("#stay")
        s = settle()
        check("取消退出保留未存摆法", s["dirty"] and poses(s["items"]) != changed, s)
        click("#home")
        click("#discard")
        s = settle("home")
        check("放弃改动保留成品和草稿", poses(s["draft"]) == changed and poses(s["saved"]) == complete, s)

        if mobile:
            page.set_viewport_size(dict(width=844, height=390))
            page.wait_for_timeout(400)
            click("#open")
            s = drag(2, 45, 0)
            check("横屏触控继续摆放", s["ready"] and page.evaluate("document.documentElement.scrollWidth<=innerWidth"), s)
            snap("landscape")
            page.set_viewport_size(dict(width=width, height=height))
        checkpoint("盲测之前")
        s = visit("edit", blind=True)
        check("盲测不读正常存档", s["persistence"] == "blind" and s["muted"] and not s["draft"]
              and not s["saved"] and not s["delay"] and poses(s["items"]) == initial, s)
        s = drag(0, -218, 0, hold=True)
        check("盲测可长按放置", s["steps"] == 1 and len(s["goal"]["coveredIds"]) == 2, s)
        if visible("#bookmark") and page.is_enabled("#bookmark"):
            click("#bookmark")
        checkpoint("盲测")
        s = visit("edit", reload=True)
        check("盲测刷新不恢复记录", poses(s["items"]) == initial and not s["draft"] and not s["saved"], s)
        s = visit("home")
        check("盲测不覆盖正常存档", poses(s["draft"]) == changed and poses(s["saved"]) == complete, s)
        click("#open")
        settle()
        click("#reset")
        settle()
        click("#settings")
        click('#options [data-angle="45"]')
        page.select_option("#delay","5")
        click("#feel summary")
        click('[data-tab="impact"]')
        page.locator("#yawLimit").press("Home")
        with page.expect_download() as dl:
            click("#download")
        profile=json.loads(dl.value.path().read_bytes())
        click("#defaults")
        check("手感可恢复", read()["params"]["yawLimit"]==12)
        profile["params"]["tolerance"]=8
        profile["params"]["paperW"]=226
        page.set_input_files("#import",dict(name="profile.json",mimeType="application/json",
                                            buffer=json.dumps(profile).encode()))
        wait("s.params.yawLimit===1")
        check("导入保留画纸和容差", read()["params"]["paperW"]==300 and read()["params"]["tolerance"]==0)
        click("#resume")
        s=settle()
        check("45度实景和五秒提示", s["elevation"]==45 and not s["hint"] and s["delay"]==5,s)
        snap("angle45")
        wait("s.hint")
        s=read()
        check("自动提示只选一支压纸笔",s["hint"] in s["goal"]["coveredIds"],s,hint=s["hint"])
        def held(s):
            check("拿起中断提示",not s["hint"] and s["gesture"]["kind"]=="carry",s)
            snap("carry")
        drag(0,-218,0,hold=True,preview=held)
        drag(1,0,-114,hold=True)
        s=drag(2,0,59,hold=True)
        check("另一组清纸散放也不能确认",not s["ready"] and not s["goal"]["covered"] and not visible("#save"),s)
        s=arrange(-60)
        check("提起另摆一桌",s["ready"] and s["steps"]==8 and poses(s["items"])!=complete,s)
        alternate=poses(s["items"])
        click("#save")
        s=settle("saved")
        check("不经欣赏直接收好",poses(s["saved"])==alternate and not s["draft"] and s["cinema"]["sealed"],s)
        click("#settings")
        click("#info summary")
        with page.expect_download() as dl:
            click("#csv")
        export=dl.value.path().read_bytes()
        data=list(csv.DictReader(io.StringIO(export.decode("utf-8-sig"))))
        check("导出匿名记录",len(data)>0 and data[-1]["任务"]=="S2" and data[-1]["确认次数"]=="1"
              and data[-1]["有效操作"]=="8" and data[-1]["最长连续停顿毫秒"] and data[-1]["首个有效改变毫秒"])
        (OUT / f"{name}-study.csv").write_bytes(export)
        click("#resume")
        s=visit("home",reload=True)
        check("新作品恢复且没有旧草稿",poses(s["saved"])==alternate and not s["draft"] and s["elevation"]==45
              and s["params"]["yawLimit"]==1,s)
        check("离线无外部请求与错误", not network and not errors, s)
    except Exception as exc:
        report["failure"] = str(exc)
        try:
            snap("failure")
            report["state"] = read()
        except Exception as diagnostic:
            report["diagnostic"] = str(diagnostic)
        raise
    finally:
        report["elapsedMs"] = elapsed()
        report["passed"] = sum(row["passed"] for row in checks)
        report["complete"] = "failure" not in report
        (OUT / f"{name}.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        context.close()
    print(name, len(checks), "passed", flush=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    targets = [s for s in sys.argv[1:] if s in ("desktop", "mobile")] or ["desktop", "mobile"]
    with sync_playwright() as pw:
        edge = pw.chromium.launch(channel="msedge", headless=True)
        try:
            for target in targets:
                verify(edge, target == "mobile")
        finally:
            edge.close()
