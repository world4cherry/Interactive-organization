"""Headless Edge on a local S1.4 build. Reuse S1.3 pointer and projection helpers.
Run python -B tests/arrange_browser.py or append individual mouse- / touch- case names.
"""
import json
import sys
from playwright.sync_api import sync_playwright
import reading_browser as ui
from reading_browser import layout, locate, slope, desk, top, SEQUENCE

ui.HTML = ui.ROOT / "arrange.html"
OUT = ui.OUT = ui.ROOT / "evidence" / "s14" / "browser"
OUT.mkdir(exist_ok=True,parents=True)


class QA(ui.QA):
    def disable_disturbance(self):
        self.click("#settings")
        self.click("#leanOpen")
        self.click("#tabPhysics")
        if self.p.is_checked("#leanEnabled"):
            self.click("#leanEnabled")
        self.click("#leanDone")
        s=self.wait()
        self.verify("仅关闭抽书扰动，未启用操作菜单",
                    not s["settings"]["leanEnabled"] and not s["settings"]["assist"])

    def move_by(self,key,dx,dy,hold=False,photo=None):
        origin=self.center(key)
        u=self.xy(450,218,0)
        v=self.xy(450+dx,218+dy,0)
        return self.drag(key,[n+y-x for n,x,y in zip(origin,u,v)],hold,photo)

    def put_on_mat(self,key,x,y):
        book=locate(self.read(),key)
        v,s=self.drag(key,self.xy(x,y,-72+book["w"]*.5),hold=True)
        target=locate(s,key)
        self.verify("长按放到桌面 · "+key,v["held"]==key and target["zone"]=="desk" and
                    abs(target["angle"])==90 and abs(target["z"]+72)<.1,book=target)
        return s

    def place_in_gap(self,key,x,label):
        v,s=self.drag(key,self.xy(x,235,0),hold=True,photo=label)
        actual=locate(s,key)
        g=v["gesture"] or {}
        self.verify("插入预览可放，松手竖放回架 · "+label,
                    v["held"]==key and g.get("valid") and not g.get("blocked") and
                    actual["zone"]=="shelf" and abs(actual["angle"])<.1 and abs(actual["y"]-218)<.1,
                    book=actual,preview=g)
        return s

    def reopen(self):
        self.p.reload()
        self.p.wait_for_function("!!window.s1")
        s=self.wait()
        if s["phase"]=="home":
            self.click("#open")
            s=self.wait()
        return s


def seam(q):
    a=q.put_on_mat("book3",242,650)
    q.verify("抽帆船后行星靠住邻书",slope(locate(a,"book2")),angle=locate(a,"book2")["angle"])
    blocked,still=q.drag("book3",q.xy(141,235,0),True,"blocked")
    g=blocked["gesture"] or {}
    q.verify("瞄准书脊正中给出受阻反馈，松手还原原位且不计步",
             g.get("blocked") and not g.get("valid") and still["steps"]==a["steps"] and
             layout(still["items"])==layout(a["items"]),preview=g)
    b=q.put_on_mat("book0",658,650)
    q.snap("two")
    c=q.place_in_gap("book3",605,"outer")
    q.verify("桌上仍有一本，插缝优先利用右侧空间，保留左侧斜书",
             locate(c,"book4")["x"]<locate(c,"book3")["x"]<locate(c,"book5")["x"] and
             locate(c,"book0")==locate(b,"book0") and locate(c,"book2")==locate(b,"book2"),
             books=layout(c["items"]))
    q.snap("first")
    q.put_on_mat("book3",242,650)
    d=q.place_in_gap("book3",450,"middle")
    q.verify("第二次插回斜书与月亮之间，只扶正有干涉的书",
             abs(locate(d,"book2")["angle"])<.1 and
             locate(d,"book2")["x"]<locate(d,"book3")["x"]<locate(d,"book4")["x"] and
             locate(d,"book0")==locate(b,"book0"),books=layout(d["items"]))
    q.snap("second")
    e=q.place_in_gap("book0",142,"start")
    q.verify("最后一本从桌面回到书架左侧，无需菜单",not desk(e) and not e["selected"] and
             locate(e,"book0")["x"]<locate(e,"book1")["x"])
    book=locate(e,"book3")
    moon=locate(e,"book4")
    gap=moon["x"]+moon["w"]/2
    v,f=q.move_by("book3",gap-book["x"],-127,hold=True,photo="across")
    q.verify("架上原地拿起，横移后再次向里挤入",v["held"]=="book3" and
             locate(f,"book4")["x"]<locate(f,"book3")["x"]<locate(f,"book5")["x"] and
             f["steps"]==e["steps"]+1,books=layout(f["items"]))
    q.undo(e["items"])


def mixed(q):
    q.put_on_mat("book3",242,650)
    q.put_on_mat("book4",658,650)
    a=q.put_on_mat("book5",242,870)
    base=locate(a,"book2")
    q.verify("连续取下三本，原来倾斜的书自然倒平",abs(base["angle"])>89.9,book=base)
    q.snap("flat")
    _,tight=q.drag("book3",q.xy(base["x"],218,0),hold=True,photo="long")
    upper=locate(tight,"book3")
    rim=locate(tight,"book6")
    q.verify("长封面叠到靠近直立书的短封面时略偏让位，避免穿过相邻书",
             upper["zone"]=="shelf" and abs(upper["angle"])>89.9 and
             abs(upper["z"]-top(base))<.1 and abs(upper["x"]-base["x"])<12.1 and
             upper["x"]+upper["depth"]/2 <= rim["x"]-rim["w"]/2+.1,
             book=upper,base=base,neighbor=rim)
    q.snap("tight")
    q.undo(a["committed"])
    _,b=q.drag("book4",q.xy(base["x"],218,0),hold=True,photo="cover")
    upper=locate(b,"book4")
    q.verify("从桌上放回平放封面形成架上书摞",upper["zone"]=="shelf" and
             abs(upper["angle"])>89.9 and abs(upper["z"]-top(base))<.1,book=upper)
    c=q.place_in_gap("book3",190,"beside")
    q.verify("平放摞旁立书挤缝，桌上另一本及两层架上横书均保持原位",
             all(locate(b,k)==locate(c,k) for k in ["book2","book4","book5","book6"]) and
             locate(c,"book0")["x"]<locate(c,"book3")["x"]<locate(c,"book1")["x"],
             books=layout(c["items"]))
    q.snap("mixed")
    q.undo(b["items"])


def stack(q):
    q.disable_disturbance()
    base=(450,670)
    z=-72
    for i,key in enumerate(SEQUENCE):
        book=locate(q.read(),key)
        dest=q.xy(*base,z if i else z+book["w"]/2)
        v,s=q.drag(key,dest,True,"aim" if i==6 else None)
        actual=locate(s,key)
        q.verify(f"对准真实封面逐层叠放 · 第 {i+1} 册",v["held"]==key and
                 abs(actual["z"]-z)<.1 and len(desk(s))==i+1 and abs(actual["angle"])>89.9 and
                 s["steps"]==i+1,book=actual)
        if not i:
            base=(actual["x"],actual["y"])
        z=top(actual)
    q.snap("seven")
    pile=s["committed"]
    q.verify("七层同心相接，整摞可收好",z==544 and s["ready"] and
             all(abs(a["x"]-base[0])<.1 and abs(a["y"]-base[1])<.1 for a in pile))
    v,moved=q.move_by(key,103,72)
    delta=[(a["x"]-locate(s,a["id"])["x"],a["y"]-locate(s,a["id"])["y"]) for a in moved["items"]]
    q.verify("直接拖顶层，七本一起平移",v["held"]==key and moved["steps"]==8 and
             delta[0][0]>50 and all(abs(x-delta[0][0])<.1 and abs(y-delta[0][1])<.1 for x,y in delta) and
             all(a["z"]==locate(s,a["id"])["z"] for a in moved["items"]),movement=delta)
    q.snap("moved")
    q.undo(pile)
    q.click("#save")
    saved=q.wait()
    q.verify("七层布局可确认收好",saved["phase"]=="saved" and layout(saved["saved"])==layout(pile))
    q.click("#home")
    q.wait()
    q.click("#open")
    back=q.wait()
    q.verify("返回书房后重新打开，七层位置一致",layout(back["committed"])==layout(pile))
    reload=q.reopen()
    q.verify("刷新后已收好作品仍可恢复",layout(reload["saved"])==layout(pile))


def push(q):
    initial=q.read()
    q.verify("辅助操作菜单默认关闭",not initial["settings"]["assist"])
    q.snap("initial")
    v,a=q.move_by("book1",76,0)
    q.verify("中部横推会连推相邻书，未误拨或换序",
             v["held"]=="book1" and locate(a,"book2")["x"]>locate(initial,"book2")["x"]+15 and
             [b["index"] for b in sorted(a["items"],key=lambda b:b["x"])]==list(range(7)) and
             all(abs(b["angle"])<.1 for b in a["items"]),books=layout(a["items"]))
    q.undo(initial["items"])
    start=q.center("book3")
    end=q.xy(242,650,-24)
    if q.touch:
        q.touch_event("Start",start)
    else:
        q.p.mouse.move(*start)
        q.p.mouse.down()
    q.p.wait_for_timeout(330)
    if q.touch:
        q.touch_event("Move",end)
    else:
        q.p.mouse.move(*end,steps=5)
    q.p.wait_for_timeout(100)
    held=q.read()
    if q.touch:
        q.touch_event("Cancel")
    else:
        q.p.keyboard.press("Escape")
        q.p.mouse.up()
    cancelled=q.wait()
    q.verify("拿起后取消，回到原位不计步",held["held"]=="book3" and not cancelled["held"] and
             not cancelled["steps"] and layout(cancelled["items"])==layout(initial["items"]))
    _,tidy=q.move_by("book3",0,-160)
    q.verify("直接把书推齐，可收好",tidy["ready"] and q.p.is_visible("#save"),books=layout(tidy["items"]))
    q.click("#save")
    saved=q.wait()
    finished=layout(saved["saved"])
    q.verify("确认作品保存",saved["phase"]=="saved" and finished==layout(tidy["items"]))
    q.click("#again")
    q.wait()
    _,work=q.move_by("book3",0,55)
    draft=layout(work["items"])
    q.verify("再摆时未齐可欣赏，不能误作已收好",draft!=finished and not work["ready"] and
             q.p.is_visible("#watch") and (not q.p.is_visible("#save") or q.p.is_disabled("#save")))
    q.snap("unfinished")
    q.click("#watch")
    q.p.wait_for_function("s1.read().phase==='review'")
    review=q.wait()
    q.verify("未齐布局欣赏完成后仍保留原作品",not review["ready"] and layout(review["saved"])==finished)
    q.click("#again")
    q.wait()
    q.click("#bookmark")
    marked=q.wait()
    q.verify("进度与作品分开",layout(marked["draft"])==draft and layout(marked["saved"])==finished,
             draft=draft,finished=finished)
    q.click("#home")
    q.wait()
    q.snap("home")
    q.click("#open")
    reopened=q.wait()
    q.verify("继续进度回到未完成状态，作品不变",reopened["phase"]=="edit" and
             layout(reopened["committed"])==draft and layout(reopened["saved"])==finished)
    after=q.reopen()
    q.verify("刷新后两份数据仍独立",layout(after["saved"])==finished and layout(after["draft"])==draft)
    if after["phase"]=="edit":
        q.click("#home")
        q.wait()
    q.click("#finished")
    older=q.wait()
    q.verify("查看已收好找回旧作品，草稿未丢失",older["phase"]=="saved" and
             layout(older["items"])==finished and layout(older["draft"])==draft,
             phase=older["phase"],dirty=older["dirty"])
    q.snap("finished")
    q.click("#home")
    back=q.wait()
    q.verify("仅查看已收好，未改动可直接回房间",back["phase"]=="home" and
             not q.p.is_visible("#discard"),phase=back["phase"],dirty=back["dirty"])


tests={"seam":seam,"mixed":mixed,"stack":stack,"push":push}
cases=[device+"-"+case for case in tests for device in ("mouse","touch")]

def archive(q):
    _,almost=q.move_by("book3",0,-109)
    diff=locate(almost,"book3")["y"]-218
    q.verify("实际前沿差超过默认标准，初次不能确认",8<diff<20 and not almost["ready"]
             and almost["settings"]["front"]==8,offset=diff)
    q.click("#settings")
    q.click("#leanOpen")
    q.click("#tabOrder")
    q.wait()
    slider=q.p.locator("#front")
    slider.scroll_into_view_if_needed()
    r=slider.bounding_box()
    point=(r["x"]+r["width"]-3,r["y"]+r["height"]/2)
    if q.touch:
        q.p.touchscreen.tap(*point)
    else:
        q.p.mouse.click(*point)
    q.click("#leanDone")
    relaxed=q.wait()
    q.verify("滑至 20 后原位置符合收好条件",relaxed["settings"]["front"]==20 and
             relaxed["ready"] and layout(relaxed["items"])==layout(almost["items"]))
    q.click("#save")
    saved=q.wait()
    original=layout(almost["items"])
    q.verify("按放宽后的标准保存作品",saved["phase"]=="saved" and
             layout(saved["saved"])==original,books=original)
    q.snap("saved")
    q.click("#again")
    q.wait()
    q.click("#settings")
    q.click("#leanOpen")
    q.click("#leanReset")
    q.click("#leanDone")
    reset=q.wait()
    q.verify("恢复默认前沿容差后重新编辑，旧作品仍在",reset["settings"]["front"]==8 and
             not reset["ready"] and layout(reset["saved"])==original)
    back=q.reopen()
    q.verify("刷新后旧作按原标准恢复，当前编辑用新标准判定",back["phase"]=="edit" and
             back["settings"]["front"]==8 and not back["ready"] and not q.p.is_visible("#save") and
             layout(back["saved"])==original and layout(back["items"])==original,state=ui.snapshot(back))
    q.snap("reopen")


def report():
    sha=ui.digest()
    runs={k:json.loads((OUT/(k+".json")).read_text("utf8")) for k in cases}
    assert all(r["sha256"]==sha and not r.get("failure") and not r["errors"] and not r["network"] and
               all(c["passed"] for c in r["checks"]) and
               all((OUT/name).stat().st_size>0 for name in r["images"]) for r in runs.values())
    count=sum(len(r["checks"]) for r in runs.values())
    data=dict(passed=count,sha256=sha,runs=runs)
    (OUT/"browser.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),"utf8")
    lines=["# 午后书架 · 独立浏览器复测","",
           f"离线使用 Edge {runs['mouse-seam']['edge']}。鼠标与模拟触控共通过 {count} 项检查。","",
           f"本地 arrange.html 的 SHA-256 为 `{sha}`。","",
           "所有摆放通过浏览器指针完成。除七层叠放暂时关闭抽书扰动，其他场景按默认参数运行，全程关闭辅助操作菜单。"
           "每次操作等待物件与镜头稳定后再留至少 350 毫秒。两种输入均未记录脚本错误或对外请求。","",
           "| 操作场景 | 鼠标 1360 × 840 | 模拟触控 390 × 844 |",
           "| --- | ---: | ---: |"]
    for key,label in (("seam","多次跨桌架插入与受阻还原"),("mixed","倒平、错位叠放、立书插回"),
                      ("stack","七层叠放、平移、撤销与恢复"),("push","中部推书、取消与进度保护")):
        names=["mouse-"+key,"touch-"+key]
        lines.append("| "+label+" | "+" | ".join(f"[{len(runs[n]['checks'])} 项通过]({n}.json)" for n in names)+" |")
    lines+=["","## 两次插回帆船书","",
            "先将帆船和小花放在桌上。第一次在月亮右侧插入帆船，让行星保留原倾角。"
            "再抽出来，第二次对准行星与月亮的缝，行星让开并扶正。小花在这两次插入中均留在桌上。","",
            "| 输入 | 操作 | 帆船中心横坐标 | 行星倾角 |","| --- | --- | ---: | ---: |"]
    for device,label in [("mouse","鼠标"),("touch","模拟触控")]:
        r=runs[device+"-seam"]
        for check in r["checks"]:
            if not check["name"].startswith(("桌上仍有一本","第二次插回")):
                continue
            books={b[0]:b for b in check["books"]}
            which="保留斜书" if "优先" in check["name"] else "让路扶正"
            lines.append(f"| {label} | {which} | {books['book3'][2]:.2f} | {books['book2'][5]:.2f}° |")
    lines+=["","## 截图",""]
    for device,label in [("mouse","桌面"),("touch","模拟触控")]:
        lines+=["### "+label,""]
        for scene,names in [("seam",[("blocked","正中受阻"),("first","第一次插入"),("middle","扶开插入"),("second","第二次插入")]),
                            ("mixed",[("flat","行星倒平"),("tight","贴边叠放"),("mixed","横竖混排")]),
                            ("stack",[("aim","第七本落下前"),("seven","七层叠放"),("moved","整摞平移")]),
                            ("push",[("unfinished","未齐可欣赏"),("home","进度与作品"),("finished","查看已收好")])]:
            lines+=["　".join(f"[{caption}]({device}-{scene}-{name}.png)" for name,caption in names),""]
    if (OUT/"archive.json").exists():
        extra=json.loads((OUT/"archive.json").read_text("utf8"))
        if extra["sha256"]==sha:
            lines+=["## 补测 · 按确认时的容差恢复作品","",
                    f"另有 {extra['passed']} 项检查通过，单独记录在 [archive.json](archive.json)，未计入前述 {count} 项。"
                    "复现时执行 `python -B tests/arrange_browser.py --archive`。","",
                    "先保留明显前沿差，滑动容差到 20 后收好。再恢复默认值 8 并刷新。"
                    "旧作按当时的条件恢复，重新编辑则按今天的容差隐藏“收好”。","",
                    "| 输入 | 实测前沿差 | 保存时 | 恢复编辑 |","| --- | ---: | --- | --- |"]
            for device,label in [("mouse","鼠标"),("touch","模拟触控")]:
                k=device+"-archive"
                delta=next(c["offset"] for c in extra["runs"][k]["checks"] if "offset" in c)
                lines.append(f"| [{label}]({k}.json) | {delta:.2f} | [已收好]({k}-saved.png) | [原布局]({k}-reopen.png) |")
            lines.append("")
    lines+=["## 复现与边界","",
            "安装 Python Playwright 与 Edge 后，在仓库根运行 `python -B tests/arrange_browser.py`。"
            "脚本使用隔离的离线浏览器上下文，通过公开接口观察坐标和状态。每组流程单独记录并汇总到 [browser.json](browser.json)。"
            "测试仅验证程序的可观察结果，未测实体手机性能、真人手感和新手发现率。"]
    (OUT/"report.md").write_text("\n".join(lines)+"\n","utf8")
    print(count,"passed",sha)


def run():
    requested=sys.argv[1:]
    extra=requested==["--archive"]
    if extra:
        tests["archive"]=archive
        requested=["mouse-archive","touch-archive"]
    if requested==["--report"]:
        report()
        return
    assert extra or all(k in cases for k in requested)
    errors=[]
    sha=ui.digest()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="msedge",headless=True)
        try:
            for key in requested or cases:
                info=dict(sha256=sha,edge=browser.version)
                q=None
                try:
                    q=QA(browser,key,info)
                    tests[key.split("-")[1]](q)
                    q.verify("页面无异常和对外请求",not info["errors"] and not info["network"])
                except Exception as e:
                    errors.append(key)
                    info["failure"]=str(e)
                    print("FAILED",key,str(e)[:1800],flush=True)
                    if q:
                        info["last"]=ui.snapshot(q.read())
                        q.snap("failure")
                finally:
                    if q:
                        q.ctx.close()
                    (OUT/(key+".json")).write_text(json.dumps(info,ensure_ascii=False,indent=2),"utf8")
        finally:
            browser.close()
    assert ui.digest()==sha,"Build changed during QA"
    assert not errors,errors
    if extra:
        runs={k:json.loads((OUT/(k+".json")).read_text("utf8")) for k in requested}
        count=sum(len(r["checks"]) for r in runs.values())
        data=dict(sha256=sha,passed=count,runs=runs)
        (OUT/"archive.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),"utf8")
        print(count,"archive passed",sha)
    if not requested:
        report()


if __name__=="__main__":
    run()
