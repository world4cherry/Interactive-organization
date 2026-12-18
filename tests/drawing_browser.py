"""Offline S2.1.1 input regression. Run after npm run build:drawing.
Requires Python Playwright and installed Edge. The page API is read-only.
"""
import hashlib
import json
import math
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
html = root / "drawing.html"



def verify(browser, mobile, group):
    out = root / "evidence/s211/browser" / group
    out.mkdir(parents=True, exist_ok=True)
    name = "mobile" if mobile else "desktop"
    w, h = (390, 844) if mobile else (1360, 840)
    ctx = browser.new_context(viewport=dict(width=w, height=h), has_touch=mobile,
                              is_mobile=mobile, device_scale_factor=2 if mobile else 1,
                              offline=True, service_workers="block")
    page = ctx.new_page()
    page.set_default_timeout(6000)
    cdp = ctx.new_cdp_session(page)
    errors, network, checks = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
    page.on("request", lambda r: network.append(r.url) if r.url.startswith("http") else None)
    page.goto(html.as_uri())
    page.wait_for_function("!!window.s2")
    page.wait_for_timeout(450)
    read = lambda: page.evaluate("window.s2.read()")
    def click(selector):
        if mobile:
            page.tap(selector)
            page.wait_for_timeout(120)
        else:
            page.click(selector)
    pick = lambda key: click('[data-case="' + key + '"]')
    angle = lambda v: click('[data-angle="' + str(v) + '"]')
    pose = lambda: read()["items"][0]

    def snap(tag):
        page.wait_for_timeout(200)
        page.screenshot(path=out / f"{name}-{tag}.jpg", quality=93, scale="css")

    def record(tag, ok, **data):
        state = read()
        row = dict(case=tag, passed=bool(ok), example=state["example"], steps=state["steps"],
                   items=state["items"], goal=state["goal"], gesture=state["gesture"], **data)
        checks.append(row)
        if not ok:
            raise AssertionError(row)

    def touch(kind, x=None, y=None):
        points = [] if x is None else [dict(id=1, x=x, y=y, radiusX=4, radiusY=4, force=.6)]
        cdp.send("Input.dispatchTouchEvent", dict(type="touch" + kind, touchPoints=points))

    def grab(u=.5, hold=False, offset=0, index=0):
        nonlocal x0, y0, sx, sy
        page.wait_for_timeout(105)
        data = read()
        sx = data["scale"]
        sy = sx * math.sin(math.radians(data["state"]["elevation"]))
        x0, y0 = page.evaluate("([u,i])=>window.s2.spot(u,0,i)", [u,index])
        y0 += offset
        if mobile:
            touch("Start", x0, y0)
        else:
            page.mouse.move(x0, y0)
            page.mouse.down()
        if hold:
            page.wait_for_function('s2.read().gesture?.kind==="carry"')

    def move(x, y):
        a, b = x0 + sx*x, y0 + sy*y
        if mobile:
            touch("Move", a, b)
            # Chrome can align consecutive touch moves to the display refresh.
            page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
        else:
            page.mouse.move(a, b)

    def end(cancel=False):
        if mobile:
            touch("Cancel" if cancel else "End")
        else:
            if cancel:
                page.keyboard.press("Escape")
            page.mouse.up()
        page.wait_for_timeout(120)

    sx = sy = x0 = y0 = None
    def single():
        snap("start")
        start = pose()
        record("open", read()["goal"]["covered"] and len(read()["params"]) == 25
               and page.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        grab()
        move(-30, 110)
        page.wait_for_timeout(240)
        record("mid-grip locks translation", pose()["angle"] == -14 and read()["gesture"]["kind"] == "push")
        move(-30, 130)
        end()
        record("paper free", read()["steps"] == 1 and read()["goal"]["ready"])
        snap("clear")
        click("#undo")
        record("undo", pose() == start and not read()["steps"])
        pick("pivot")
        angle(90)
        click('[data-tab="grip"]')
        offset = read()["scale"]*16 + (5 if mobile else 2)
        page.locator("#padding").press("Home")
        grab(offset=offset)
        move(36, 0)
        end()
        record("no hit beyond contour", not read()["steps"] and read()["events"][-1]["event"] == "miss")
        click("#defaults")
        grab(offset=offset)
        move(36, 0)
        end()
        record("padding reaches physical edge", read()["steps"] == 1 and abs(pose()["x"]-324)<2)
        grab()
        move(0, 41)
        end()
        record("two strokes", read()["steps"] == 2)
        click("#undo")
        record("one tap one undo", read()["steps"] == 1 and abs(pose()["x"]-324)<2 and abs(pose()["y"]-234)<2)
        click("#undo")
        record("second undo", not read()["steps"] and pose()["x"] == 288)
        page.locator("#hold").press("End")
        page.locator("#liftHeight").press("End")
        grab()
        page.wait_for_timeout(235)
        record("adjusted hold delay", read()["gesture"]["kind"] == "pending")
        page.wait_for_function('s2.read().gesture?.kind==="carry"')
        record("adjusted carry height", read()["gesture"]["z"] == 110)
        end()
        record("stationary release", not read()["steps"])
        click("#defaults")
        pick("pivot")
        click("#debug")
        for u, sign, camera in [(.94, 1, 69), (.06, -1, 45), (.94, 1, 90)]:
            angle(camera)
            grab(u)
            move(0, 70)
            fx = read()["gesture"]
            record(f"turn {u} at {camera}", fx and fx["kind"] == "turn"
                   and pose()["angle"] * sign > 11 and abs(fx["pivot"]["x"] - (288-sign*114)) < .01)
            if camera == 69:
                snap("turn")
            end()
            record(f"commit rotation {camera}", read()["steps"] == 1 and abs(pose()["angle"]) > 11)
            click("#undo")
            page.wait_for_function("s2.read().steps===0")
        angle(69)
        grab(.94)
        move(44, 0)
        move(44, 45)
        record("axial intent stays push", pose()["angle"] == 0 and read()["gesture"]["kind"] == "push")
        end(True)
        record("cancel", not read()["steps"] and pose()["x"] == 288)
        grab()
        move(-260, 0)
        record("free overhang", abs(pose()["x"]-28)<2 and read()["gesture"]["pressure"]==0 and not read()["gesture"]["obstacle"])
        move(-252, 0)
        record("reverse free",abs(pose()["x"]-36)<2 and not read()["gesture"]["blocked"])
        end()
        snap("overhang")
        click("#undo")
        grab()
        move(-343,0)
        record("fall",pose().get("parked") and not read()["gesture"]["blocked"] and not read()["goal"]["ready"])
        end()
        page.wait_for_timeout(350)
        record("tray persists", read()["steps"]==1 and page.is_visible("#tray") and not read()["goal"]["covered"])
        snap("tray")
        click('[data-retrieve="pencil0"]')
        record("retrieve",read()["steps"]==2 and not pose().get("parked") and read()["goal"]["valid"])
        click("#undo")
        record("undo retrieve",pose().get("parked"))
        click("#undo")
        record("undo fall",pose()["x"]==288 and not pose().get("parked"))
        grab(hold=True)
        move(-305,0)
        record("carried beyond edge",read()["gesture"]["parked"] and not read()["gesture"]["blocked"])
        move(-130,0)
        end()
        record("carried back",not pose().get("parked") and abs(pose()["x"]-158)<2)
        pick("brake")
        grab()
        move(25, 0)
        damped = pose()["x"]-511
        record("deceleration", 16 < damped < 23, travel=damped)
        move(98, 0)
        record("stop", abs(pose()["x"]-539) < .01 and read()["gesture"]["blocked"])
        snap("blocked")
        move(92, 0)
        record("immediate reverse", 530 < pose()["x"] < 536 and not read()["gesture"]["blocked"])
        end()
        click("#reset")
        page.locator("#resistance").press("Home")
        grab()
        move(25, 0)
        travel = pose()["x"] - 511
        record("zero resistance", travel > damped+2 and abs(travel-25) < 2, travel=travel)
        move(140, 0)
        record("solid at zero", abs(pose()["x"]-539) < .01)
        end()
        click("#defaults")
        click("#reset")
        grab(hold=True)
        move(208, 0)
        record("invalid carry", not read()["goal"]["valid"] and read()["gesture"]["z"] == 75)
        snap("carry")
        end()
        record("rollback", not read()["steps"] and pose()["x"] == 511)
        grab(hold=True)
        move(208, 0)
        move(208, 120)
        record("legal preview", read()["gesture"]["valid"])
        preview = pose()
        end()
        record("legal release", read()["steps"] == 1 and pose() == preview)
        pick("tip")
        tip = pose()
        record("tip intrusion", abs(read()["goal"]["overlap"]-2) < .0001 and not read()["goal"]["ready"])
        snap("tip")
        page.locator("#tolerance").press("End")
        record("tolerance", pose() == tip and read()["goal"]["ready"] and read()["goal"]["pressed"])
        click("#defaults")
        record("restore settings", pose() == tip and not read()["goal"]["ready"])
        pick("corner")
        record("corner", read()["goal"]["ready"] and not read()["goal"]["pressed"]
               and page.locator("#traces polygon").count() >= 3 and page.locator("#traces rect[rx]").count()==1)
        snap("corner")
        click("#sound")
        record("mute", read()["state"]["muted"])
        angle(45)
        page.locator("#paperW").press("Home")
        page.locator("#lineWidth").press("End")
        with page.expect_download() as entry:
            click("#download")
        blob = entry.value.path().read_bytes()
        before = json.loads(blob)
        click("#defaults")
        angle(69)
        page.set_input_files("#import", dict(name="test.json", mimeType="application/json", buffer=blob))
        page.wait_for_function('s2.read().state.elevation===45')
        record("settings round trip", before["params"] == read()["params"] and read()["state"]["muted"]
               and read()["layout"]["paper"]["w"] == 226 and read()["params"]["lineWidth"] == 4)
        page.set_input_files("#import", dict(name="bad.json", mimeType="application/json", buffer=b'{}'))
        page.wait_for_function('document.getElementById("toast").textContent.includes("无法读取")')
        record("invalid settings rejected", before["params"] == read()["params"])
        click("#panelToggle")
        pick("pivot")
        grab()
        move(71, 0)
        end()
        record("compact panel projection", abs(pose()["x"]-359) < 3 and not page.is_visible("#panel"))
        click("#panelToggle")
        click("#help")
        record("guide", page.is_visible("#guide"))
        click("#guide button")
        if mobile:
            page.set_viewport_size(dict(width=844, height=390))
            page.wait_for_timeout(350)
            snap("landscape")
            grab(.06)
            move(0, 70)
            end()
            record("touch after resize", pose()["angle"] < -10)

    def pair():
        pick("parallel")
        initial = read()["items"]
        record("pair start", len(initial) == 2 and read()["goal"]["valid"])
        snap("start")
        grab()
        move(0, 24)
        record("no transfer before contact", read()["items"][1] == initial[1])
        move(0, 100)
        pushed = read()["items"][1]
        record("push after contact", read()["gesture"]["pushed"] == ["pencil1"]
               and pushed["y"]>304 and abs(pushed["y"]-pose()["y"]-32)<.01 and read()["goal"]["valid"])
        snap("contact")
        move(0, 89)
        record("instant reverse", read()["items"][1] == pushed and not read()["gesture"]["pushed"])
        end()
        record("one stroke", read()["steps"]==1 and read()["items"][1]==pushed)
        click("#undo")
        record("undo both", read()["items"]==initial and read()["steps"]==0)
        page.locator("#pushLimit").press("Home")
        grab()
        move(0, 110)
        record("locked neighbour", read()["gesture"]["blocked"] and read()["items"][1]==initial[1]
               and abs(pose()["y"]-220)<.01)
        end()
        click("#defaults")
        pick("arc")
        click("#debug")
        grab(.94)
        move(0, 110)
        detail = read()
        record("rotation contact", detail["gesture"]["kind"]=="turn" and detail["goal"]["valid"]
               and detail["items"][1]["y"]>272 and pose()["angle"]>14)
        snap("turn")
        end()
        record("turn commit",read()["steps"]==1 and read()["items"]==detail["items"])
        click("#undo")
        click('[data-tab="chain"]')
        page.locator("#turnPush").press("Home")
        grab(.94)
        move(0, 110)
        record("turn stop", read()["items"][1]["y"]==262 and 5 < pose()["angle"] < 17
               and read()["gesture"]["blocked"] and read()["goal"]["valid"])
        end()
        click("#defaults")
        click("#debug")
        pick("glancing")
        grab()
        move(10,115)
        record("oblique push", read()["goal"]["valid"] and read()["items"][1]["y"]>304)
        end(True)
        record("cancel group", read()["steps"]==0 and read()["items"][1]["y"]==304)
        pick("opposed")
        grab()
        move(190,0)
        record("second hits block",read()["goal"]["valid"] and abs(read()["items"][1]["x"]-539)<.01)
        move(184,0)
        record("release after chain stop",abs(pose()["x"]-305)<2 and abs(read()["items"][1]["x"]-539)<.01)
        end()
        pick("parallel")
        angle(45)
        grab(index=1,hold=True)
        move(0,-66)
        record("blocked carry", read()["gesture"]["id"]=="pencil1" and not read()["goal"]["valid"]
               and read()["goal"]["blocked"]=="pencil")
        snap("lift")
        end()
        record("failed drop rollback", read()["items"]==initial and read()["steps"]==0)
        grab(index=1,hold=True)
        move(0,-66)
        move(-204,-143)
        record("clear carry", read()["goal"]["valid"])
        end()
        record("one remains on paper",read()["steps"]==1 and read()["goal"]["coveredIds"]==["pencil0"])
        click("#undo")
        record("carry undo", read()["items"]==initial)
        angle(69)

    def five():
        def pens():
            return read()["items"]

        def drag(i, x, y, hold=False):
            grab(index=i, hold=hold)
            move(x,y)
            end()

        start = pens()
        record("studio open", len(start)==5 and len(read()["goal"]["coveredIds"])==3
               and page.locator("#swatches b").count()==3 and read()["example"]=="studio"
               and page.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        snap("start")
        click("#sound")
        record("muted five",read()["state"]["muted"])
        for i,dx,dy in [(0,-218,0),(1,0,-114),(2,25,0)]:
            drag(i,dx,dy)
            record("clear pencil "+str(i), read()["steps"]==i+1 and len(read()["goal"]["coveredIds"])==2-i)
        record("all clear", read()["goal"]["ready"] and page.locator("#state").inner_text()=="纸面已腾空")
        snap("clear")
        drag(2,-42,0)
        record("can move back", read()["goal"]["coveredIds"]==["pencil2"] and not read()["goal"]["ready"])
        click("#undo")
        record("undo back", read()["goal"]["ready"] and read()["steps"]==3)
        click("#reset")
        record("reset studio", pens()==start and read()["steps"]==0)
        pick("chain")
        initial=pens()
        grab()
        counts=[]
        pressures=[]
        for dy in [8,20,38,47,125,190]:
            move(0,dy)
            counts.append(len(read()["gesture"]["pushed"]))
            pressures.append(read()["gesture"]["pressure"])
            assert read()["goal"]["valid"]
        record("sequential contact", counts==[0,1,2,3,4,4], counts=counts)
        record("pressure rises with count", all(a<b for a,b in zip(pressures[:4],pressures[1:5])),
               pressures=pressures)
        packed=pens()
        record("five follow", all(abs(packed[i+1]["y"]-packed[i]["y"]-32)<.01 for i in range(4))
               and all(q["angle"]==0 for q in packed))
        snap("chain")
        record("muted chain readout","5" in page.locator("#mode").inner_text()
               and page.locator("#swatches b").count()==5 and read()["state"]["muted"])
        end()
        record("one history entry",read()["steps"]==1 and pens()==packed)
        click("#undo")
        record("undo whole chain",pens()==initial and not read()["steps"])
        grab()
        move(0,384)
        record("chain free edge",468<pens()[-1]["y"]<510 and not pens()[-1].get("parked") and not read()["gesture"]["blocked"])
        reached=pens()
        move(0,374)
        record("leave followers",pens()[1:]==reached[1:] and abs(pens()[0]["y"]-reached[0]["y"]+10)<2)
        end(True)
        record("rollback whole action",not read()["steps"] and pens()==initial)
        grab()
        move(0,498)
        end()
        waiting=read()["goal"]["parked"]
        record("chain falls", len(waiting)>=2 and not read()["goal"]["ready"])
        page.wait_for_timeout(340)
        snap("tray")
        for key in waiting:click('[data-retrieve="'+key+'"]')
        record("recover followers",not read()["goal"]["parked"] and read()["goal"]["valid"])
        click("#reset")
        page.locator("#pushLimit").press("ArrowLeft")
        page.locator("#pushLimit").press("ArrowLeft")
        grab()
        move(0,190)
        record("limit two",read()["gesture"]["limit"] and pens()[3:]==initial[3:]
               and read()["gesture"]["pushed"]==["pencil1","pencil2"])
        end()
        click("#defaults")
        click("#reset")
        page.locator("#chainResistance").press("End")
        drag(0,0,190)
        record("strong resistance",pens()[0]["y"]+30<packed[0]["y"])
        click("#reset")
        page.locator("#chainResistance").press("Home")
        drag(0,0,190)
        record("free chain",abs(pens()[0]["y"]-304)<2 and read()["goal"]["valid"])
        click("#defaults")
        pick("groups")
        groups=pens()
        drag(0,0,110)
        record("two uncoupled clusters",pens()[3:]==groups[3:] and pens()[2]["y"]>groups[2]["y"]+10)
        click("#undo")
        page.locator("#transfer").press("Home")
        drag(0,0,110)
        record("direction coupling", abs(pens()[1]["x"]-groups[1]["x"])<2 and pens()[1]["y"]>groups[1]["y"])
        click("#defaults")
        pick("tight")
        tight=pens()
        angle(45)
        grab(index=2)
        move(-177,0)
        record("slide out of middle", read()["gesture"]["id"]=="pencil2"
               and abs(pens()[2]["x"]-276)<2 and pens()[:2]+pens()[3:]==tight[:2]+tight[3:])
        snap("extract")
        end()
        click("#undo")
        grab(index=2,hold=True)
        move(0,-64)
        record("lift over group",read()["gesture"]["kind"]=="carry" and not read()["goal"]["valid"]
               and read()["goal"]["blocked"]=="pencil")
        move(-210,-258)
        preview=pens()
        record("empty drop site",read()["goal"]["valid"] and read()["gesture"]["valid"])
        end()
        record("group drop vs preview", pens()==preview and read()["steps"]==1)
        click("#undo")
        record("restore tight",pens()==tight)
        pick("last")
        record("last tip",read()["goal"]["coveredIds"]==["pencil0"] and abs(read()["goal"]["overlap"]-2)<.01)
        page.locator("#tolerance").press("End")
        record("tolerated in group",read()["goal"]["ready"] and read()["goal"]["pressed"] and not read()["steps"])
        click("#defaults")
        drag(0,-21,0)
        record("clear last",read()["goal"]["ready"] and read()["steps"]==1)
        snap("freestyle")
        pick("studio")
        angle(90)
        grab(.94,index=3)
        move(0,48)
        record("rotate a different pencil", read()["gesture"]["kind"]=="turn" and read()["gesture"]["id"]=="pencil3"
               and read()["goal"]["valid"] and pens()[3]["angle"]>-19)
        end()
        click("#undo")
        record("rotation undo",pens()==start)
        click('[data-tab="chain"]')
        page.locator("#chainResistance").press("End")
        page.locator("#transfer").press("Home")
        page.locator("#turnPush").press("Home")
        page.locator("#pushLimit").press("ArrowLeft")
        with page.expect_download() as entry:
            click("#download")
        blob=entry.value.path().read_bytes()
        exported=json.loads(blob)
        click("#defaults")
        page.set_input_files("#import",dict(name="new.json",mimeType="application/json",buffer=blob))
        page.wait_for_function("s2.read().params.pushLimit===3")
        record("new profile",read()["params"]==exported["params"] and read()["params"]["transfer"]==0)
        exported["format"]="tidy-drawing-1"
        for k in ("transfer","turnPush","pushLimit","chainResistance","passive","yawPower","yawLimit","yawChain","yawDead"):
            del exported["params"][k]
        exported["params"]["hold"]=350
        page.set_input_files("#import",dict(name="old.json",mimeType="application/json",buffer=json.dumps(exported).encode()))
        page.wait_for_function("s2.read().params.hold===350")
        record("old profile", read()["params"]["pushLimit"]==4 and read()["params"]["turnPush"]==.65
               and not read()["params"]["passive"])
        click("#defaults")
        angle(69)
        if mobile:
            page.set_viewport_size(dict(width=844,height=390))
            page.wait_for_timeout(360)
            snap("landscape")
            pick("chain")
            drag(0,0,190)
            record("landscape chain",read()["steps"]==1 and pens()[-1]["y"]>350 and read()["goal"]["valid"])

    def impact():
        record("start",read()["example"]=="rightEnd" and read()["params"]["passive"]
               and not page.is_visible("#tray") and page.is_visible("#bench"))
        snap("start")
        def trial():
            click("#probe")
            page.wait_for_function("s2.read().steps===1&&!s2.read().trial")
            page.wait_for_timeout(130)
            return read()["items"][1]["angle"]
        turns=[]
        for key in ["leftEnd","leftMid","center","rightMid","rightEnd"]:
            pick(key)
            d=trial()
            turns.append(d)
            record(key,read()["goal"]["valid"] and read()["items"][0]["angle"]==90
                   and abs(read()["impact"]["total"]-d)<.001 and page.is_visible("[data-impact]"),impact=read()["impact"])
            if key in ["leftEnd","rightEnd"]:snap(key)
        record("ordered",turns[0]<turns[1]<turns[2]==0 and 0<turns[3]<turns[4],turns=turns)
        click("#undo")
        page.wait_for_timeout(90)
        record("reset impact",not page.is_visible("[data-impact]") and read()["items"][1]["angle"]==0)
        grab()
        move(0,110)
        record("real push",read()["gesture"]["kind"]=="push" and read()["items"][1]["angle"]>5)
        end(True)
        record("cancel real push",not read()["steps"] and read()["items"][1]["angle"]==0)
        click("#passive")
        record("original",trial()==0 and read()["items"][1]["y"]>335 and read()["impact"] is None)
        click("#passive")
        page.locator("#yawLimit").press("Home")
        record("limit",abs(trial()-1)<.01)
        click("#defaults")
        page.locator("#yawPower").press("Home")
        record("zero power",trial()==0)
        click("#defaults")
        page.locator("#yawDead").press("End")
        pick("rightMid")
        record("protected",trial()==0)
        click("#defaults")
        click('[data-set="five"]')
        pick("relay")
        def push():
            grab()
            for i in range(1,10):move(0,i*10)
            end()
            return read()["items"][1]["angle"]
        record("default relay",push()==0)
        click("#reset")
        page.locator("#yawChain").press("End")
        click("#debug")
        record("optional relay",push()>0 and read()["goal"]["valid"] and read()["steps"]==1)
        snap("relay")
        with page.expect_download() as entry:
            click("#download")
        exported=json.loads(entry.value.path().read_bytes())
        record("profile v3",exported["format"]=="tidy-drawing-3" and exported["params"]["yawChain"]==1)
        exported["format"]="tidy-drawing-2"
        for k in ["passive","yawPower","yawLimit","yawChain","yawDead"]:del exported["params"][k]
        page.set_input_files("#import",dict(name="previous.json",mimeType="application/json",buffer=json.dumps(exported).encode()))
        page.wait_for_function("!s2.read().params.passive")
        record("v2 compatibility",not read()["params"]["passive"] and read()["params"]["yawChain"]==0)

    try:
        if read()["group"]!=group:
            click('[data-set="'+group+'"]')
        {"impact":impact,"pair":pair,"single":single,"five":five}[group]()
        record("offline, no errors", not errors and not network, errors=errors, network=network)
    except Exception:
        snap("error")
        print(name, "FAILED", checks[-1]["case"] if checks else None, read()["events"][-5:], errors)
        raise
    finally:
        result = dict(version=browser.version, sha256=hashlib.sha256(html.read_bytes()).hexdigest(),
                      touch=mobile, viewport=[w, h], checks=checks, errors=errors, network=network)
        (out/f"{name}.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        ctx.close()
    print(group, name, len(checks), "passed", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="msedge", headless=True)
        for group in [k for k in sys.argv if k in ("single", "pair", "five", "impact")] or ("impact", "single", "five", "pair"):
            for key in [k for k in sys.argv if k in ("desktop", "mobile")] or ("desktop", "mobile"):
                verify(b, key == "mobile", group)
        b.close()
