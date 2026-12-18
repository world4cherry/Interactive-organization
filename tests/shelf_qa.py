"""Offline S1 UI regression. Only read() and xy() observe the game.
Browser inputs drive every change. Simulated touch is not a physical phone.
Run from the repository root with python tests/shelf_qa.py.
"""
from pathlib import Path
import csv
import hashlib
import json
import time

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "shelf.html"
OUT = ROOT / "evidence" / "s12" / "qa"
OUT.mkdir(parents=True, exist_ok=True)


def digest():
    return hashlib.sha256(HTML.read_bytes()).hexdigest()


def pos(items):
    return [[i["id"], round(i["x"], 2), round(i["y"], 2)] for i in items]


class Shelf:
    def __init__(self, browser, name, width, height, touch, report):
        self.name = name
        self.touch = touch
        self.run = dict(viewport=[width, height], touchSimulation=touch,
                        checks=[], images=[], errors=[], networkAttempts=[])
        report["runs"][name] = self.run
        self.ctx = browser.new_context(
            viewport=dict(width=width, height=height), has_touch=touch,
            is_mobile=touch, device_scale_factor=2 if touch else 1,
            service_workers="block", offline=True, reduced_motion="no-preference")
        self.ctx.route("http://**/*", self._block)
        self.ctx.route("https://**/*", self._block)
        self.p = self.ctx.new_page()
        self.p.add_init_script("""window.pointerLog=[];
          for(const k of ['pointerdown','pointerup','pointercancel'])
            document.addEventListener(k,e=>pointerLog.push(
              [k,e.pointerType,e.pointerId,e.isPrimary,e.isTrusted]),true);
        """)
        self.p.on("pageerror", lambda e: self.run["errors"].append(e.stack))
        self.p.set_default_timeout(7800)
        self.cdp = self.ctx.new_cdp_session(self.p) if touch else None
        self.p.goto(HTML.as_uri()+("?blind=1" if touch else ""))
        self.p.wait_for_function("!!window.s1")
        self.p.wait_for_timeout(670)
        self.run["build"] = self.read()["build"]

    def _block(self, route):
        self.run["networkAttempts"].append(route.request.resource_type)
        route.abort()

    def read(self):
        return self.p.evaluate("s1.read()")

    def check(self, name, status, **evidence):
        print(self.name, name, bool(status), flush=True)
        self.run["checks"].append(dict(name=name, passed=bool(status), **evidence))
        if not status:
            self.snap("failure")
            raise AssertionError((name, evidence))

    def snap(self, label):
        if label=="saved":
            self.p.wait_for_timeout(320)
        name = f"{self.name}-{label}.png"
        self.p.screenshot(path=OUT / name, scale="css")
        self.run["images"].append(name)

    def xy(self, x, y, z=0):
        return self.p.evaluate("a=>s1.xy(...a)", [x, y, z])

    def control(self, sel):
        button = self.p.locator(sel)
        if self.touch:
            button.tap()
        else:
            button.click()

    def point(self, book, dx=0, dy=0):
        obj = next(a for a in self.read()["items"] if a["id"] == book)
        return self.xy(obj["x"]+dx, obj["y"]+87+dy, 160)

    def phase(self, phase):
        self.p.wait_for_function("p=>s1.read().phase===p", arg=phase)

    def clear_controls(self):
        self.p.wait_for_timeout(280)
        blocked = self.p.evaluate("""()=>{
          const buttons=[...document.querySelectorAll('#playfield button')];
          return buttons.filter(e=>{
            const r=e.getBoundingClientRect();
            if(!r.width||!r.height||e.disabled)return false;
            return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||
              !e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          }).map(e=>e.id);
        }""")
        area = self.p.viewport_size
        self.check(f"按钮可点击且位于视口中 · {area['width']}×{area['height']}", not blocked, blocked=blocked)

    def fire(self, kind, *points, first=1):
        finger = [dict(x=x, y=y, id=i+first, radiusX=4, radiusY=4, force=.7)
                  for i, (x, y) in enumerate(points)]
        self.cdp.send("Input.dispatchTouchEvent", dict(type="touch"+kind, touchPoints=finger))
        self.p.wait_for_timeout(25)

    def down(self, pt):
        if self.touch:
            self.fire("Start", pt)
        else:
            self.p.mouse.move(*pt)
            self.p.mouse.down()

    def slide(self, a, b, n=7):
        if self.touch:
            for i in range(1, n+1):
                self.fire("Move", [x+(y-x)*i/n for x, y in zip(a, b)])
        else:
            self.p.mouse.move(*b, steps=n)

    def up(self):
        if self.touch:
            self.fire("End")
        else:
            self.p.mouse.up()

    def move(self, ident, dx=0, dy=0):
        a, b = self.point(ident), self.point(ident, dx, dy)
        self.down(a)
        self.slide(a, b)
        self.up()

    def initial(self):
        s = self.read()
        if self.touch:
            self.check("盲测入口默认静音",s["muted"])
        self.check("初始画面无强制文字、自动提示关闭，未达标",
                   s["phase"]=="edit" and not s["ready"] and not s["steps"] and
                   not self.p.is_visible("#caption") and not self.p.is_visible("dialog[open]") and
                   not self.p.is_visible("#save") and self.p.input_value("#delay")=="0")
        if not s["muted"]:
            self.control("#mute")
        self.check("静音启用", self.read()["muted"])
        self.snap("initial")
        return pos(s["committed"])

    def place(self):
        a, b = self.point("book3", 16), self.point("book3", 16, -138)
        before = pos(self.read()["items"])
        self.down(a)
        h = self.read()
        self.check("偏心抓取不跳中心", h["held"] and pos(h["items"])==before, held=h["held"])
        # Commit to a push before collecting an image. A screenshot can
        # otherwise hold the pointer long enough to intentionally lift it.
        grip = [x+(y-x)*.23 for x,y in zip(a,b)]
        self.slide(a,grip,1)
        self.snap("grab")
        mid = [(x+y)*.5 for x,y in zip(a,b)]
        self.slide(grip, mid, 3)
        self.p.wait_for_timeout(120)
        self.snap("overlap")
        self.slide(mid, b, 5)
        preview = pos(self.read()["items"])
        self.up()
        self.p.wait_for_timeout(340)
        s = self.read()
        placed = pos(s["committed"])
        self.check("推回突出书册，预览等于松手结果", s["ready"] and s["steps"]==1 and
                   preview==placed and all(abs(p[2]-218)<=10.01 for p in placed) and
                   self.p.is_visible("#save") and self.p.is_visible("#watch"), layout=placed)
        self.snap("ready")
        return placed

    def export(self):
        self.control("#settings")
        self.p.wait_for_selector("#options[open]")
        if not self.p.is_visible("#csv"):
            self.control("#info summary")
        with self.p.expect_download() as dl:
            self.control("#csv")
        path = OUT / (self.name+"-anonymous.csv")
        dl.value.save_as(path)
        with path.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        study = self.read()["study"]
        self.run["study"] = study
        self.run["csv"] = path.name
        matches = len(rows)==len(study["rounds"])>0
        for row, round_ in zip(rows, study["rounds"]):
            events = [e for e in study["events"] if e["round"]==round_["round"]]
            matches &= json.loads(row["事件轨迹（总毫秒与活跃毫秒）"])==events
            matches &= int(row["确认次数"])==round_["confirmCount"]<=1
        self.check("下载的匿名 CSV 逐轮操作与回合记录一致",matches, rounds=len(rows))
        self.control("#close")
        return rows

    def finish(self):
        self.run["pointerLog"] = self.p.evaluate("window.pointerLog")
        self.check("无页面异常，未请求外网",not self.run["errors"] and not self.run["networkAttempts"])
        self.ctx.close()


def desktop(q):
    base = q.initial()
    q.p.mouse.click(*q.xy(36,425))
    error = q.read()["study"]["current"]["firstError"]
    q.check("空点记录逻辑坐标和原因",error and error["reason"]=="空点" and
            all(isinstance(error[k],(float,int)) for k in ("x","y")), firstError=error)
    q.move("book1",dy=-78)
    q.check("已齐书向后推至挡板，不记为有效调整", q.read()["steps"]==0 and
            q.read()["study"]["current"]["blocked"]>=1, current=q.read()["study"]["current"])
    p = q.point("book3")
    q.down(p)
    q.slide(p, [-15,p[1]], 6)
    q.up()
    s = q.read()
    q.check("越界恢复整排，不记首次有效动作",pos(s["committed"])==base and
            not s["held"] and s["steps"]==0 and s["study"]["current"]["outside"]>=1 and
            s["study"]["current"]["firstActionMs"] is None)
    q.control("#settings")
    q.p.wait_for_selector("#options[open]")
    t0 = q.read()["study"]["current"]["activeMs"]
    q.p.wait_for_timeout(620)
    t1 = q.read()["study"]["current"]["activeMs"]
    q.control("#close")
    q.check("打开设置时扣除暂停时间",t0==t1, activeBefore=t0, activeAfter=t1)
    a = q.place()
    start = time.perf_counter()
    q.p.wait_for_timeout(10130)
    s = q.read()
    q.check("达标等待十秒不自动提交，最长停顿归属正确", s["phase"]=="edit" and s["steps"]==1
            and s["saved"] is None and s["study"]["current"]["longestIdleMs"]>=10000,
            elapsedMs=round((time.perf_counter()-start)*1000), current=s["study"]["current"])
    q.move("book2",dy=64)
    s = q.read()
    q.check("达标后拉出另一本，收尾入口随即撤回",not s["ready"] and s["steps"]==2 and
            not q.p.is_visible("#save") and not q.p.is_visible("#watch"))
    q.control("#undo")
    q.move("book3",dx=104)
    s = q.read()
    changed = sum(x!=y for x,y in zip(a,pos(s["committed"])))
    q.check("直接横向连推多本，保持原顺序且只增加一步",s["steps"]==2 and changed>=2 and s["ready"] and
            [p[0] for p in sorted(pos(s["committed"]),key=lambda v:v[1])]==[p[0] for p in a],
            count=changed, pushed=pos(s["committed"]))
    q.control("#undo")
    q.check("撤销一次恢复同次连推中的所有物件",pos(q.read()["committed"])==a and q.read()["steps"]==1)
    q.control("#watch")
    q.phase("watch")
    q.p.wait_for_function("s1.read().progress>=.46")
    q.snap("watch-a")
    q.phase("review")
    s = q.read()
    frozen = s["study"]["current"]["activeMs"]
    q.check("欣赏结束保留摆法与步数，无自动确认",pos(s["committed"])==a and s["steps"]==1 and s["saved"] is None)
    q.control("#replay")
    q.phase("watch")
    q.control("#skip")
    q.phase("review")
    s = q.read()
    q.check("重播及跳过不改物件，扣除演出时间",pos(s["committed"])==a and s["steps"]==1
            and frozen==s["study"]["current"]["activeMs"],activeMs=frozen)
    q.control("#again")
    q.phase("edit")
    q.check("再摆保留历史",q.read()["steps"]==1 and pos(q.read()["committed"])==a)
    # Push the left bookend past the opening, then let the row compress.
    handle=q.xy(36,280,112)
    q.down(handle)
    q.slide(handle,q.xy(224,280,112),12)
    q.up()
    s = q.read()
    b = pos(s["committed"])
    q.check("第二种摆法改变最外侧书的接触位置，仍可收好",s["ready"] and b[-1]!=a[-1] and s["steps"]==2,
            before=a[-1],after=b[-1])
    q.control("#watch")
    q.phase("watch")
    q.p.wait_for_function("s1.read().progress>=.46")
    q.snap("watch-b")
    q.control("#skip")
    q.phase("review")
    q.control("#save")
    q.phase("saved")
    s = q.read()
    first = s["study"]["rounds"][0]
    q.check("明确收好后才替换作品，确认只计一次",pos(s["saved"])==b and first["confirmCount"]==1
            and first["voluntaryAgain"] and first["adjustedAgainCount"]==1 and first["skipCount"]>=1
            and first["replayCount"]==1 and first["firstActionMs"]<=first["firstGoalMs"]<=first["confirmMs"],
            roundSummary=first)
    q.snap("saved")
    q.control("#replay")
    q.phase("watch")
    q.control("#skip")
    q.phase("saved")
    q.check("已收好作品重播后仍是原作品，无重复提交",pos(q.read()["saved"])==b and
            sum(r["confirmCount"] for r in q.read()["study"]["rounds"])==1)
    q.control("#again")
    q.phase("edit")
    q.control("#reset")
    s = q.read()
    q.check("重置仅恢复本次试摆，已收好的作品保持不变",pos(s["committed"])==base and s["steps"]==0
            and pos(s["saved"])==b)
    q.control("#home")
    q.p.wait_for_selector("#exit[open]")
    q.control("#stay")
    q.check("取消退出继续试摆",q.read()["phase"]=="edit" and pos(q.read()["committed"])==base)
    q.control("#home")
    q.control("#discard")
    q.phase("home")
    q.control("#open")
    q.phase("edit")
    q.check("放弃后重新进入仍加载上次确认作品",pos(q.read()["committed"])==b)
    rows = q.export()
    reasons = [r["退出原因"] for r in rows]
    q.check("匿名数据能区分确认、重置和放弃",sum(int(r["确认次数"]) for r in rows)==1 and
            {"已收好","重置","放弃改动"}.issubset(reasons),reasons=reasons)
    q.finish()


def mobile(q):
    base = q.initial()
    a, b = q.point("book3"), q.point("book3",dy=-60)
    q.down(a)
    q.slide(a,b,5)
    before = q.read()
    other = q.point("book0")
    q.fire("Start",b,other)
    # CDP expects the released point, not the point that stays down.
    q.fire("End",other,first=2)
    s = q.read()
    ptr = q.p.evaluate("window.pointerLog")
    q.check("模拟副指抬起，主指仍持有同一本书",s["held"] and s["held"]==before["held"]
            and pos(s["items"])==pos(before["items"]) and
            any(k=="pointerup" and typ=="touch" and not primary and trusted
                for k,typ,_,primary,trusted in ptr), events=ptr)
    q.fire("Cancel")
    s = q.read()
    q.check("模拟主指取消，原位与步数恢复",not s["held"] and not s["steps"] and pos(s["committed"])==base)
    q.control("#hint")
    q.p.wait_for_timeout(140)
    q.check("手动灯泡仅提示凸出的书",q.read()["hint"]=="book3", hint=q.read()["hint"])
    q.control("#settings")
    q.p.select_option("#delay","5")
    q.control("#close")
    start = time.perf_counter()
    q.p.wait_for_timeout(4310)
    early = q.read()["hint"]
    q.p.wait_for_function("s1.read().hint==='book3'", timeout=4200)
    elapsed = round((time.perf_counter()-start)*1000)
    q.check("五秒自动提示只定位相关物件",not early and q.read()["hint"]=="book3" and elapsed>=4800,
            elapsedMs=elapsed)
    ready = q.place()
    q.check("接触后停止提示",not q.read()["hint"])
    q.p.set_viewport_size({"width":320, "height":568})
    q.clear_controls()
    q.snap("compact")
    q.p.set_viewport_size({"width":390, "height":844})
    q.clear_controls()
    q.control("#save")
    q.phase("saved")
    s = q.read()
    q.check("直接收好无需观看演出",pos(s["saved"])==ready and s["study"]["rounds"][0]["confirmCount"]==1
            and not s["study"]["rounds"][0]["admireCount"])
    q.snap("saved")
    q.p.set_viewport_size({"width":844, "height":390})
    q.clear_controls()
    q.snap("landscape")
    q.p.set_viewport_size({"width":390, "height":844})
    q.control("#again")
    q.phase("edit")
    q.export()
    q.finish()


def write_report(report):
    desktop = report["runs"]["desktop"]
    first = desktop["study"]["rounds"][0]
    lines = [
        "# 午后书架 · 独立浏览器自测", "",
        f"{desktop['build']}，Edge {report['edge']} 无界面模式。离线打开 shelf.html，共通过 {report['passed']} 项检查。",
        "",f"HTML SHA-256 为 `{report['sha256']}`。", "",
        "通过浏览器鼠标与模拟触控操作界面。只用 s1.read() 和 s1.xy() 读取状态及换算坐标。本次禁用浏览器联网，页面未尝试请求外网。","",
        "## QA-01 记录核对","",
        f"桌面首回合首次错误为{first['firstError']['reason']}，逻辑坐标为 ({first['firstError']['x']}, {first['firstError']['y']})。"
        f"最长连续停顿为 {first['longestIdleMs']} 毫秒，从 {first['idleAfter']} 到 {first['idleUntil']}。"
        f"主动再摆后调整 {first['adjustedAgainCount']} 次，最终确认 {first['confirmCount']} 次。","",
        "脚本故意制造空点、受阻、越界和十秒等待。以下记录及耗时仅用于机制验证，不能计入真人首玩样本。","",
        "## 检查清单",""
    ]
    for key,label in [("desktop","桌面鼠标"),("touch","移动视口模拟触控")]:
        data = report["runs"][key]
        lines += [f"### {label} · {len(data['checks'])} 项","",
                  f"[下载的匿名 CSV]({data['csv']})","",
                  "　".join(f"[{f[:-4]}]({f})" for f in data["images"]),""]
        lines.extend("- 通过　"+c["name"] for c in data["checks"])
        lines.append("")
    lines += ["## 复现","",
              "从仓库根目录运行 `python tests/shelf_qa.py`，需要 Python Playwright 及 Microsoft Edge。同目录的 browser.json 保存断言、操作轨迹及观测值。","",
              "模拟触控不覆盖手机真机性能、手指实际遮挡程度、浏览器差异及主观手感。QA-02 仍需首次接触版本的玩家独立验证。"]
    (OUT/"report.md").write_text("\n".join(lines)+"\n","utf8")


def run():
    report = dict(sha256=digest(), runs={}, method="Edge headless, local HTML, browser input, CDP touch simulation")
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="msedge", headless=True)
        report["edge"] = b.version
        try:
            mobile(Shelf(b,"touch",390,844,True,report))
            desktop(Shelf(b,"desktop",1360,840,False,report))
        finally:
            b.close()
    assert digest()==report["sha256"], "Build changed during validation"
    total = sum(len(r["checks"]) for r in report["runs"].values())
    report["passed"] = total
    (OUT/"browser.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),"utf8")
    write_report(report)
    print("S1", total, "PASS", report["sha256"])


if __name__=="__main__":
    run()

