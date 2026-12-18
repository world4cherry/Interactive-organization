"""S1.3 offline input QA. Interact only through browser controls and pointers.
No programmatic state changes. The public read, center and xy hooks are observers.
Run python tests/reading_browser.py, or append a single case name while debugging.
"""
from pathlib import Path
import hashlib
import json
import math
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "reading.html"
OUT = ROOT / "evidence" / "s13" / "browser"
OUT.mkdir(parents=True, exist_ok=True)
SEQUENCE = ["book3","book2","book4","book1","book5","book0","book6"]


def digest():
    return hashlib.sha256(HTML.read_bytes()).hexdigest()


def locate(state, ident):
    return next(p for p in state["items"] if p["id"]==ident)


def desk(state):
    return [a for a in state["items"] if a["zone"]=="desk"]


def slope(a):
    return .2<abs(a["angle"])<89.8


def top(a):
    return a["z"]+a["w"]


def layout(items):
    if items is None:
        return None
    return [[a["id"],a["zone"],*[round(a[k],2) for k in ("x","y","z","angle")]]
            for a in sorted(items,key=lambda v:v["id"])]


def snapshot(state):
    keep=("phase","steps","busy","selected","ready","held","camera","settings","gesture")
    data={k:state.get(k) for k in keep}
    data["books"]=layout(state["items"])
    data["saved"]=layout(state["saved"])
    last=state.get("lastPhysics")
    if isinstance(last,dict):
        data["lastPhysics"]={k:v for k,v in last.items() if not isinstance(v,(list,dict))}
    return data


class QA:
    def __init__(self,browser,name,record):
        self.touch=name.startswith("touch")
        self.name=name
        viewport=dict(width=390,height=844) if self.touch else dict(width=1360,height=840)
        self.record=record
        record.update(viewport=viewport,touchSimulation=self.touch,checks=[],images=[],network=[],errors=[])
        self.ctx=browser.new_context(viewport=viewport,offline=True,has_touch=self.touch,
            device_scale_factor=2 if self.touch else 1,is_mobile=self.touch,service_workers="block",
            reduced_motion="no-preference")
        def deny(route):
            record["network"].append(route.request.resource_type)
            route.abort()
        self.ctx.route("https://**/*",deny)
        self.ctx.route("http://**/*",deny)
        self.p=self.ctx.new_page()
        self.p.set_default_timeout(8500)
        self.p.on("pageerror",lambda e:record["errors"].append(e.stack))
        self.cdp=self.ctx.new_cdp_session(self.p) if self.touch else None
        self.p.goto(HTML.as_uri())
        self.p.wait_for_function("!!window.s1")
        self.wait()
        s=self.read()
        record["build"]=s["build"]
        record["initial"]=snapshot(s)
        self.verify("七本书在架上开局，无已收好作品",len(s["items"])==7 and
                    not desk(s) and not s["saved"] and s["phase"]=="edit")

    def read(self):
        return self.p.evaluate("s1.read()")

    def wait(self,extra=365):
        self.p.wait_for_timeout(70)
        for _ in range(3):
            self.p.wait_for_function("()=>{const s=s1.read();return !s.busy&&!s.camera.moving}",timeout=14000)
            self.p.wait_for_timeout(extra)
            s=self.read()
            if not s["busy"] and not s["camera"]["moving"]:
                return s
        raise AssertionError("场景或镜头未稳定")

    def verify(self,label,passed,**evidence):
        self.record["checks"].append(dict(name=label,passed=bool(passed),**evidence))
        print(self.name,label,bool(passed),flush=True)
        if not passed:
            raise AssertionError((label,evidence,snapshot(self.read())))

    def snap(self,label):
        name=f"{self.name}-{label}.png"
        self.p.screenshot(path=OUT/name,scale="css")
        self.record["images"].append(name)

    def click(self,selector):
        element=self.p.locator(selector)
        if self.touch:
            element.tap()
        else:
            element.click()

    def center(self,ident):
        pt=self.p.evaluate("id=>s1.center(id)",ident)
        if not pt:
            raise AssertionError(f"{ident} 被遮挡，没有可用的拾取点")
        return pt

    def xy(self,x,y,z):
        return self.p.evaluate("v=>s1.xy(...v)",[x,y,z])

    def tap(self,ident):
        pt=self.center(ident)
        if self.touch:
            self.p.touchscreen.tap(*pt)
        else:
            self.p.mouse.click(*pt)
        return self.wait()

    def touch_event(self,kind,pt=None,pause=True):
        points=[] if pt is None else [dict(id=1,x=pt[0],y=pt[1],radiusX=5,radiusY=5,force=.7)]
        self.cdp.send("Input.dispatchTouchEvent",dict(type="touch"+kind,touchPoints=points))
        if pause:
            self.p.wait_for_timeout(24)

    def drag(self,ident,destination,hold=False,photo=None):
        a=self.center(ident)
        # Observe real input timing. A renderer round trip between touch
        # down and the first move can accidentally simulate a long press.
        if self.touch:
            self.p.evaluate("""() => {
                window.qaStroke={};
                const once={capture:true,once:true};
                document.addEventListener("pointerdown",()=>qaStroke.down=performance.now(),once);
                document.addEventListener("pointermove",()=>{
                    qaStroke.firstMoveMs=performance.now()-qaStroke.down;
                },once);
            }""")
            self.touch_event("Start",a,pause=hold)
        else:
            self.p.mouse.move(*a)
            self.p.mouse.down()
        if hold:
            self.p.wait_for_timeout(320)
        held=self.read() if hold or not self.touch else None
        if self.touch:
            for i in range(1,8):
                pt=[x+(y-x)*i/7 for x,y in zip(a,destination)]
                self.touch_event("Move",pt)
                if held is None:
                    held=self.read()
        else:
            self.p.mouse.move(*destination,steps=7)
        self.p.wait_for_timeout(100)
        preview=self.read()
        if photo:
            self.snap(photo)
        if self.touch:
            self.touch_event("End")
        else:
            self.p.mouse.up()
        done=self.wait()
        self.record.setdefault("drags",[]).append(dict(id=ident,hold=hold,start=a,end=destination,
            firstMoveMs=self.p.evaluate("qaStroke.firstMoveMs") if self.touch else None,
            held=held["held"],effect=preview.get("gesture"),preview=layout(preview["items"]),
            result=snapshot(done)))
        return preview,done

    def disable_disturbance(self):
        self.click("#settings")
        self.click("#leanOpen")
        self.p.wait_for_selector("#leanEnabled")
        if self.p.is_checked("#leanEnabled"):
            self.click("#leanEnabled")
        self.verify("关闭抽书扰动",not self.p.is_checked("#leanEnabled"))
        self.click("#leanDone")
        self.wait()

    def action(self,ident,command):
        picked=self.tap(ident)
        if picked.get("selected")!=ident:
            raise AssertionError(("未选中预期书本",ident,snapshot(picked)))
        self.click("#"+command)
        return self.wait()

    def undo(self,items):
        self.click("#undo")
        s=self.wait()
        self.verify("一次撤销还原整组位置和朝向",layout(s["committed"])==layout(items),actual=layout(s["items"]))
        return s


def high_stack(q):
    q.disable_disturbance()
    q.snap("initial")
    s=q.read()
    base=(450,670)
    height=-72
    for i,ident in enumerate(SEQUENCE):
        a=locate(s,ident)
        # Aim at the visible upper face, never through a high pile at the mat.
        dest=q.xy(*base,height if i else -72+a["w"]*.5)
        v,s=q.drag(ident,dest,hold=True,photo="aim"+str(i+1) if i in (0,4,6) else None)
        actual=locate(s,ident)
        q.verify(f"逐层拖到封面上，第 {i+1} 册稳定落下",
                 v["held"]==ident and len(desk(s))==i+1 and actual["zone"]=="desk" and
                 abs(actual["z"]-height)<.1 and abs(abs(actual["angle"])-90)<.01
                 and s["steps"]==i+1,
                 expectedBaseZ=height,book=actual,dropPoint=dest,gesture=v.get("gesture"))
        if i==0:
            base=(actual["x"],actual["y"])
            q.verify("桌上有书时镜头切到全景",s["camera"]["wide"],camera=s["camera"])
        height=top(actual)
    q.snap("seven")
    pile=s["committed"]
    q.verify("七册同摞且依次相接，无穿插",all(
        abs(a["x"]-base[0])<.1 and abs(a["y"]-base[1])<.1
        for a in desk(s)) and height==544,books=layout(pile))
    key=SEQUENCE[-1]
    now=q.center(key)
    p0=q.xy(450,670,0)
    p1=q.xy(553,742,0)
    end=[t+u-v for t,u,v in zip(now,p1,p0)]
    v,pushed=q.drag(key,end)
    delta=[(a["x"]-locate(s,a["id"])["x"],a["y"]-locate(s,a["id"])["y"]) for a in pushed["items"]]
    q.verify("直接推最上层带动整摞，层高和相对位置不变",v["held"]==key and
             pushed["steps"]==8 and delta[0][0]>50 and max(math.dist(delta[0],d) for d in delta)<.1 and
             all(abs(a["z"]-locate(s,a["id"])["z"])<.1 for a in pushed["items"]),
             movement=delta,layout=layout(pushed["items"]))
    q.snap("moved")
    q.undo(pile)
    q.verify("全部下架后可主动收好",q.p.is_visible("#save") and q.read()["ready"])
    q.click("#save")
    s=q.wait()
    q.verify("七层作品按原位收好",s["phase"]=="saved" and layout(s["saved"])==layout(pile))
    q.click("#home")
    q.wait()
    q.click("#open")
    s=q.wait()
    q.verify("从房间重新进入七层布局仍在",layout(s["committed"])==layout(pile) and s["phase"]=="edit")
    q.p.reload()
    q.p.wait_for_function("!!window.s1")
    s=q.wait()
    q.verify("同一标签刷新后恢复已保存的七层作品",layout(s["saved"])==layout(pile),state=snapshot(s))
    if s["phase"]=="home":
        q.click("#open")
        q.wait()
    s=q.action(key,"upright")
    q.verify("点击顶层书可单独扶回书架，剩下六层原位",locate(s,key)["zone"]=="shelf"
             and len(desk(s))==6 and all(a["z"]==next(i["z"] for i in pile if i["id"]==a["id"])
                                        for a in desk(s)))
    q.undo(pile)


def menu(q):
    q.disable_disturbance()
    q.snap("initial")
    baseline=q.read()["committed"]
    q.tap("book3")
    q.click("#cancelPick")
    s=q.wait()
    q.verify("取消选择不产生整理步骤",not s["selected"] and not s["steps"] and s["items"]==baseline)
    for i,key in enumerate(SEQUENCE):
        s=q.action(key,"toDesk")
        q.verify(f"点选移到桌面，第 {i+1} 册",len(desk(s))==i+1 and s["steps"]==i+1 and
                 locate(s,key)["zone"]=="desk" and abs(locate(s,key)["angle"])==90)
    q.snap("all-desk")
    all_desk=s["committed"]
    q.verify("七本通过菜单全搬到桌面后目标可确认",s["ready"] and q.p.is_visible("#save"),
             books=layout(all_desk))
    first=max(desk(s),key=top)
    key=first["id"]
    s=q.action(key,"lay")
    book=locate(s,key)
    q.verify("桌面顶层可横放回架面",book["zone"]=="shelf" and abs(book["angle"])>89.8
             and len(desk(s))==6,book=book)
    q.snap("flat")
    q.undo(all_desk)
    # Remove topmost books before their supports and stand each in turn.
    s=q.read()
    for i in range(7):
        key=max(desk(s),key=top)["id"]
        s=q.action(key,"upright")
        q.verify(f"逐本立回书架，第 {i+1} 册",len(desk(s))==6-i and
                 abs(locate(s,key)["angle"])<.1 and locate(s,key)["zone"]=="shelf")
    q.verify("全部回架后恢复近景",not s["camera"]["wide"] and not s["camera"]["moving"],
             camera=s["camera"])
    q.snap("restored")


def motion(q):
    before=q.read()["committed"]
    s=q.action("book3","toDesk")
    q.verify("有抽书扰动时仍可完整取出一册",len(desk(s))==1 and s["steps"]==1,state=snapshot(s))
    q.snap("gap")
    tilted=[a for a in s["items"] if slope(a)]
    if not tilted:
        s=q.action("book2","tipR")
        tilted=[a for a in s["items"] if slope(a)]
    q.verify("可观测到有实际支撑的倾斜书",len(tilted)>0,state=snapshot(s))
    q.snap("lean")
    b=max(tilted,key=lambda a:abs(a["angle"]))
    prior=s["committed"]
    new=q.tap(b["id"])
    angle=locate(new,b["id"])["angle"]
    q.verify("轻点斜书直接扶正，无需操作菜单",abs(angle)<.1 and
             not new["selected"] and new["steps"]==s["steps"]+1,book=b,after=angle)
    s=q.wait(1430)
    q.verify("扶正后保持直立，不自行倾回",abs(locate(s,b["id"])["angle"])<.1,state=snapshot(s))
    q.snap("stood")
    selected=q.tap(b["id"])
    q.verify("再次轻点才打开操作菜单",selected["selected"]==b["id"] and q.p.is_visible("#toDesk"))
    q.click("#cancelPick")
    q.wait()
    q.undo(prior)
    q.click("#reset")
    s=q.wait()
    q.verify("重置恢复七本直立的原始布局",layout(s["items"])==layout(before) and not s["steps"])
    q.click("#wide")
    wide=q.wait()
    q.verify("全景按钮拉远镜头，未改书的位置",wide["camera"]["wide"] and
             layout(wide["items"])==layout(before),camera=wide["camera"])
    q.click("#wide")
    q.wait()
    q.click("#settings")
    q.click("#leanOpen")
    q.p.wait_for_selector("#gravity")
    q.wait()
    defaults=q.read()["settings"]
    q.snap("controls")
    for name,fraction in [("gravity",.21),("friction",.76),("damping",.62),("power",.83),("disturbance",.21)]:
        r=q.p.locator("#"+name)
        r.scroll_into_view_if_needed()
        rect=r.bounding_box()
        point=(rect["x"]+rect["width"]*fraction,rect["y"]+rect["height"]/2)
        if q.touch:
            q.p.touchscreen.tap(*point)
        else:
            q.p.mouse.click(*point)
        q.p.wait_for_timeout(85)
    for name in ("chain","allowFall"):
        q.click("#"+name)
    adjusted=q.wait()
    q.verify("五项物理参数与连锁、拨倒开关可调，书架不计步",
             not adjusted["steps"] and all(adjusted["settings"][k]!=defaults[k] for k in
               ("gravity","friction","damping","power","disturbance","chain","allowFall")),
             before=defaults,after=adjusted["settings"])
    q.click("#leanReset")
    q.click("#leanDone")
    baseline=q.wait()
    q.verify("还原物理设置不改变书本布局",baseline["settings"]==defaults and
             layout(baseline["items"])==layout(before))
    for key,button,side in [("book0","tipR",1),("book6","tipL",-1)]:
        after=q.action(key,button)
        result=after.get("lastPhysics") or {}
        drive=result.get("drive",{})
        q.verify("拨书方向正确并稳定结束 · "+key,drive.get("id")==key and drive.get("side")==side and
                 result.get("settled") and result["tilt"]>0,physics=result,layout=layout(after["items"]))
        if after["steps"]:
            q.undo(before)


def manual_finish(q):
    initial=q.read()
    pt=q.center("book3")
    if q.touch:
        q.touch_event("Start",pt)
    else:
        q.p.mouse.move(*pt)
        q.p.mouse.down()
    q.p.wait_for_timeout(365)
    held=q.read()["held"]
    if q.touch:
        q.touch_event("End")
    else:
        q.p.mouse.up()
    s=q.wait()
    q.verify("长按拿起后原地松手，取消且不计步",held=="book3" and
             not s["selected"] and not s["held"] and not s["steps"] and
             layout(s["items"])==layout(initial["items"]),held=held,state=snapshot(s))
    p0=q.xy(450,342,0)
    p1=q.xy(450,282,0)
    end=[t+u-v for t,u,v in zip(q.center("book3"),p1,p0)]
    _,mixed=q.drag("book3",end)
    front=locate(mixed,"book3")["y"]
    q.verify("只推半程，书仍凸出且可收好",mixed["ready"] and mixed["steps"]==1 and
             not desk(mixed) and 230<front<335 and q.p.is_visible("#save"),front=front,state=snapshot(mixed))
    t0=time.monotonic()
    samples=[]
    for _ in range(10):
        q.p.wait_for_timeout(1000)
        s=q.read()
        samples.append(dict(ms=round((time.monotonic()-t0)*1000),phase=s["phase"],
            ready=s["ready"],saved=bool(s["saved"]),same=layout(s["items"])==layout(mixed["items"])))
    q.verify("静置十秒，未对齐布局保持可编辑且未自动结束",samples[-1]["ms"]>=10000 and
             all(a["phase"]=="edit" and a["ready"] and a["same"] and not a["saved"] for a in samples) and
             q.p.is_visible("#save") and q.p.is_enabled("#save"),samples=samples)
    q.snap("idle")
    q.click("#save")
    saved=q.wait()
    q.verify("主动收好后保留凸出的实际位置",saved["phase"]=="saved" and
             layout(saved["saved"])==layout(mixed["items"]),state=snapshot(saved))
    q.snap("saved")


def report(data):
    runs=data["runs"]
    assert all(r["sha256"]==data["sha256"] and r["edge"]==data["edge"] for r in runs.values())
    assert all(not r.get("failure") and not r["errors"] and not r["network"] and
               all(c["passed"] for c in r["checks"]) for r in runs.values())
    assert all((OUT/name).stat().st_size>0 for r in runs.values() for name in r["images"])
    data["passed"]=sum(len(r["checks"]) for r in runs.values())
    (OUT/"browser.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),"utf8")
    rows=[
        "# 午后书架与阅读桌 · 独立浏览器自测", "",
        f"构建 {runs['mouse-stack']['build']}。无界面 Edge {data['edge']} 离线运行，共通过 {data['passed']} 项检查。",
        "",f"HTML SHA-256 为 `{data['sha256']}`。","",
        "桌面使用 1360 × 840 视口，触控模拟使用 390 × 844 视口。浏览器仅用鼠标、触摸与界面控件改变状态。"
        "脚本通过公开接口读取快照和物件投影，每步等待物理与镜头稳定后再留至少 350 毫秒。未发现页面脚本异常和对外请求。","",
        "| 场景 | 鼠标检查 | 模拟触控检查 |",
        "| --- | ---: | ---: |"
    ]
    for case,label in [("stack","逐册拖放与七层书摞"),("menu","菜单摆放及回架"),("motion","抽书、扶正与参数"),("free","空按取消与自主收好")]:
        links=[]
        for device in ("mouse","touch"):
            key=device+"-"+case
            links.append(f"[{len(runs[key]['checks'])} 项通过]({key}.json)")
        rows.append("| "+label+" | "+" | ".join(links)+" |")
    rows.extend(["","## 七册同摞","","| 输入 | 由下至上的实测书底高度 | 最上层封面高度 |","| --- | --- | ---: |"])
    for device,label in (("mouse","鼠标"),("touch","模拟触控")):
        run=runs[device+"-stack"]
        z=sorted(b[4] for b in run["drags"][6]["result"]["books"])
        final=next(c["book"] for c in run["checks"] if c.get("book",{}).get("id")==SEQUENCE[-1])
        rows.append("| "+label+" | "+", ".join(format(v,"g") for v in z)+" | "+format(top(final),"g")+" |")
    rows.extend(["","用上一册实际封面位置作为下一册的放置目标。七层完成后，推动最上层带动整摞，撤销、保存、重新进入、刷新再取走顶层。", ""])
    rows.extend(["## 未推齐的作品","","其余书的中心在 218。只把凸出的一本向里推一部分，每秒记录一次编辑状态，十秒后由玩家主动收好。","",
                 "| 输入 | 仍凸出的书的中心 | 静置时长 | 收好后中心 |","| --- | ---: | ---: | ---: |"])
    for device,label in (("mouse","桌面"),("touch","模拟触控")):
        checks=runs[device+"-free"]["checks"]
        front=next(c["front"] for c in checks if "front" in c)
        duration=next(c["samples"][-1]["ms"] for c in checks if "samples" in c)
        saved=next(c["state"]["saved"] for c in checks if c.get("state",{}).get("saved"))
        rows.append(f"| {label} | {front:.2f} | {duration} 毫秒 | {saved[3][3]:.2f} |")
    rows.append("")
    for device,label in (("mouse","桌面"),("touch","模拟触控")):
        rows += ["## "+label+"截图",""]
        shots=[("stack-aim7","最后一册放下前"),("stack-seven","整摞"),("stack-moved","推移后"),
               ("menu-all-desk","七册在桌面"),("menu-flat","横放回架"),("menu-restored","全部回架"),
               ("motion-lean","抽书后"),("motion-stood","扶正后"),("motion-controls","参数面板"),
               ("free-idle","未推齐静置十秒"),("free-saved","自主收好")]
        rows += ["　".join(f"[{caption}]({device}-{name}.png)" for name,caption in shots),""]
    rows += ["## 复现与范围","","从仓库根目录执行 `python tests/reading_browser.py`，需要本机 Edge 和 Python Playwright。"
             "同目录 `browser.json` 汇总每项断言、观测数据和交互快照。"
             "测试未使用真人或实体手机，不能据此判断主观触感、手机实测性能或首次上手成功率。"]
    (OUT/"report.md").write_text("\n".join(rows)+"\n","utf8")
    print(data["passed"],"passed",data["sha256"])


def run():
    data=dict(sha256=digest(),suite="S1.3",scope="Headless Edge offline, automated mouse / CDP touch, no human subjects",runs={})
    tests=dict(stack=high_stack,menu=menu,motion=motion,free=manual_finish)
    requested=sys.argv[1:]
    cases=[f"{device}-{name}" for name in tests for device in ("mouse","touch")]
    if requested==["--report"]:
        for key in cases:
            data["runs"][key]=json.loads((OUT/(key+".json")).read_text("utf8"))
        data["edge"]=next(iter(data["runs"].values()))["edge"]
        report(data)
        return
    if requested:
        assert all(c in cases for c in requested)
        cases=requested
    failed=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="msedge",headless=True)
        data["edge"]=browser.version
        try:
            for name in cases:
                q=None
                info=data["runs"][name]={}
                try:
                    q=QA(browser,name,info)
                    tests[name.split("-")[1]](q)
                    q.verify("页面无错误且未尝试联网",not info["errors"] and not info["network"])
                except Exception as err:
                    failed.append(name)
                    info["failure"]=str(err)
                    print("FAILED",name,str(err)[:2200],flush=True)
                    if q:
                        info["last"]=snapshot(q.read())
                        q.snap("failure")
                finally:
                    if q:
                        q.ctx.close()
                info["sha256"]=data["sha256"]
                info["edge"]=browser.version
                (OUT/(name+".json")).write_text(json.dumps(info,ensure_ascii=False,indent=2),"utf8")
        finally:
            browser.close()
    assert data["sha256"]==digest(),"Build changed during QA"
    assert not failed,failed
    data["passed"]=sum(len(r["checks"]) for r in data["runs"].values())
    print(data["passed"],"passed",data["sha256"])
    if not requested:
        report(data)


if __name__=="__main__":
    run()

