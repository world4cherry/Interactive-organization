"""S1.2 integration checks. Read-only projection/state; browser input changes the shelf."""
import json
import sys
from shelf_qa import Shelf, OUT, digest, pos, sync_playwright


def ids(items):
    return [a["id"] for a in sorted(items,key=lambda a:a["x"]) if not a.get("parked")]


def book(items, key):
    return next(i for i in items if i["id"]==key)


def peers(items, key):
    return pos([a for a in items if a["id"]!=key])


def gap(items, left="book0", right="book1"):
    l,r = book(items,left),book(items,right)
    return r["x"]-l["x"]-(r["w"]+l["w"])/2


def angles(state):
    values=state["angles"]
    if isinstance(values,list):
        return dict(zip([i["id"] for i in state["items"]],values))
    return values


def magnitude(state):
    return max(abs(v) for v in angles(state).values())


def settle(q, delay=340):
    q.p.wait_for_timeout(delay)
    return q.read()


def trace_start(q):
    q.p.evaluate("""()=>{
      if(window.contactSamples)return;
      let start=null;
      window.contactSamples=[];
      for(const type of ["pointerdown","pointermove","pointerup","pointercancel"]){
        document.addEventListener(type,e=>{
          if(!e.isPrimary||e.target.id!=="canvas")return;
          if(type==="pointerdown"){
            start={x:e.clientX,y:e.clientY,source:e.timeStamp,begin:performance.now()};
            window.contactSamples=[];
          }
          if(!start)return;
          const dt=performance.now()-start.begin,sourceMs=e.timeStamp-start.source;
          const s=s1.read();
          contactSamples.push({type,dt,sourceMs,x:e.clientX,y:e.clientY,
            distance:Math.hypot(e.clientX-start.x,e.clientY-start.y),held:s.held,
            effect:s.gesture?.kind||null});
          if(type==="pointerup"||type==="pointercancel")start=null;
        });
      }
    }""")


def flush(q,key,short=False,probe=False):
    # Preserve the slow 65-unit movement. On a narrow viewport its first
    # two samples can both fall below the touch intent threshold.
    trace_start(q)
    h=Hand(q,key,False)
    during=h.go(h.start[0],h.start[1]-(65 if short else 95),7 if short else 3)
    s=h.end()
    frames=q.p.evaluate("window.contactSamples")
    trial=dict(key=key,short=short,frames=frames,gesture=during["gesture"],held=during["held"],
               ready=s["ready"],steps=s["steps"],layout=pos(s["items"]))
    q.run.setdefault("flushes",[]).append(trial)
    if probe:
        print(json.dumps(trial,ensure_ascii=False),flush=True)
        return s
    q.check("最后一推命中回插书册并齐平",during["held"]==key and s["ready"],
            held=during["held"],gesture=during["gesture"],positions=pos(s["items"]))
    return s


class Hand:
    """Drag in model coordinates while retaining any off-centre pickup offset."""
    def __init__(self,q,key,hold=True,offset=0):
        self.q=q
        self.key=key
        b=book(q.read()["items"],key)
        self.start=(b["x"],b["y"])
        self.anchor=q.p.evaluate("s1.parkedXY()") if b.get("parked") else q.point(key,offset)
        self.reference=q.xy(*self.start)
        self.at=self.anchor
        q.down(self.anchor)
        if hold:
            q.p.wait_for_timeout(310)

    def go(self,x,y,n=5):
        dest=[a+b-c for a,b,c in zip(self.anchor,self.q.xy(x,y),self.reference)]
        self.q.slide(self.at,dest,n)
        self.at=dest
        return self.q.read()

    def end(self,ms=335):
        self.q.up()
        return settle(self.q,ms)

    def cancel(self):
        if self.q.touch:
            self.q.fire("Cancel")
        else:
            self.q.slide(self.at,[-19,self.at[1]],3)
            self.q.up()
        return settle(self.q)


def lean_controls(q,parked):
    def slider(name,fraction):
        sel="#lean"+name.title()
        element=q.p.locator(sel)
        element.scroll_into_view_if_needed()
        rect=element.bounding_box()
        x=rect["x"]+10+(rect["width"]-20)*fraction
        y=rect["y"]+rect["height"]/2
        if q.touch:
            q.p.touchscreen.tap(x,y)
        else:
            q.p.mouse.click(x,y)
        q.p.wait_for_timeout(110)
        return float(element.input_value())
    defaults={"enabled":True,"angle":7,"gap":40,"delay":250}
    s=settle(q,1080)
    ang=angles(s)
    q.check("抽走一册后，两侧邻书向空隙相向倾斜，未移动书底",
            s["lean"]==defaults and 0<magnitude(s)<=7.01 and
            ang["book2"]*ang["book4"]<0 and s["committed"]==parked,
            lean=s["lean"],angles=ang)
    q.snap("lean")
    q.control("#settings")
    q.control("#leanOpen")
    q.p.wait_for_selector("#leanEnabled")
    # The options dialog dispatches its close event in the next task.
    q.p.wait_for_function("!s1.read().paused")
    q.check("倾斜面板不阻塞书架，默认值及参数边界正确",
            not q.read()["paused"] and all(
                q.p.locator("#lean"+key).evaluate("(e)=>[+e.min,+e.max,+e.step]")==span
                for key,span in [("Angle",[0,12,.5]),("Gap",[4,160,1]),("Delay",[0,1200,50])]))
    q.control("#leanEnabled")
    flat=settle(q,760)
    q.check("关闭倾斜后恢复直立，暂放书与操作历史不变",not flat["lean"]["enabled"] and
            magnitude(flat)<.15 and flat["committed"]==parked and flat["steps"]==1,angles=angles(flat))
    q.control("#leanEnabled")
    angle=slider("angle",.25)
    delay=slider("delay",.04)
    low=settle(q,960)
    q.check("实时调小角度，视觉倾角受限且书仍在原处",
            .5<=angle<6 and 0<=delay<=150 and low["lean"]["angle"]==angle and
            low["lean"]["delay"]==delay and 0<magnitude(low)<=angle+.08 and
            low["committed"]==parked,lean=low["lean"],angles=angles(low))
    threshold=slider("gap",.995)
    wide=settle(q,900)
    q.check("提高触发间隙到当前空隙以上，邻书恢复直立",
            threshold>130 and wide["lean"]["gap"]==threshold and magnitude(wide)<.15,
            lean=wide["lean"],angles=angles(wide))
    q.snap("tuning")
    q.control("#leanReset")
    reset=settle(q,1050)
    q.check("还原倾斜参数后恢复斜靠，不产生整理步骤",
            reset["lean"]==defaults and 0<magnitude(reset)<=7.01 and
            reset["committed"]==parked and reset["steps"]==1,
            lean=reset["lean"],angles=angles(reset))
    q.control("#leanClose")


def order(q):
    q.initial()
    # Observe the browser's scheduled buffers independently of model fields.
    # This does not capture the speaker output or measure perceived loudness.
    q.p.evaluate("""()=>{
      const proto=AudioBufferSourceNode.prototype,start=proto.start;
      window.scheduled=[];
      proto.start=function(...args){
        const r=start.apply(this,args);
        let peak=0;
        for(const v of this.buffer.getChannelData(0))peak=Math.max(peak,Math.abs(v));
        scheduled.push({when:performance.now(),peak});
        return r;
      };
    }""")
    q.control("#mute")
    q.p.wait_for_timeout(250)
    def scheduled():
        return q.p.evaluate("window.scheduled")
    initial=q.read()["committed"]
    before=ids(initial)
    # Reaching a neighbouring spine no longer reorders the books.
    hand=Hand(q,"book3",False)
    pushed=hand.go(553,342)
    q.p.wait_for_timeout(330)
    held=q.read()
    pushed=hand.end()
    q.check("立即横推碰邻书，途中停顿不会改成拿起换序",ids(pushed["items"])==before and
            pushed["steps"]==1 and not (held["gesture"] or {}).get("kind") in ("insert","carry")
            and book(pushed["items"],"book4")["x"]>552 and
            book(pushed["items"],"book3")["y"]==342, positions=pos(pushed["items"]))
    q.control("#undo")
    q.check("撤销一次恢复原间距和凸出量",q.read()["committed"]==initial and not q.read()["steps"])
    held=Hand(q,"book3")
    state=q.read()
    q.check("长按约三百毫秒进入拿起，原布局未提交",
            (state["gesture"] or {}).get("kind")=="carry" and state["committed"]==initial,
            gesture=state["gesture"])
    none=held.end()
    q.check("长按后不移动直接松开，不暂放也不计步",none["committed"]==initial and none["steps"]==0)
    held=Hand(q,"book3",offset=10)
    before_contact=len(scheduled())
    crossing=held.go(141,342)
    q.check("横移到书脊前方时未接触，邻书不提前让位",
            peers(crossing["items"],"book3")==peers(initial,"book3") and
            (crossing["gesture"] or {}).get("kind")=="carry",gesture=crossing["gesture"])
    q.check("书悬空越过邻书时没有启动碰撞声源",len(scheduled())==before_contact,
            before=before_contact,after=len(scheduled()))
    blocked=held.go(141,219)
    q.check("对着书脊正中向里顶，未瞄准接缝时不拆开整排",
            peers(blocked["items"],"book3")==peers(initial,"book3") and
            (blocked["gesture"] or {}).get("blocked"),gesture=blocked["gesture"])
    cancel=held.cancel()
    q.check("越界或触控中断后恢复所有书，不加步数",cancel["committed"]==initial and cancel["steps"]==0)

    # The gap is only 15 units. It must open progressively as the book enters.
    held=Hand(q,"book3")
    coast=held.go(191,342)
    before_contact=len(scheduled())
    partial=held.go(191,291)
    q.check("对准窄缝向内移动，邻书从接触开始逐渐分开",
            gap(coast["items"])==gap(initial) and gap(initial)<gap(partial["items"])<96 and
            0<(partial["gesture"] or {}).get("progress",0)<1 and partial["committed"]==initial,
            gesture=partial["gesture"],gapBefore=gap(initial),gapDuring=gap(partial["items"]))
    q.check("挤开窄缝时实际提交了接触音频",len(scheduled())>before_contact,
            voices=scheduled()[before_contact:])
    q.snap("insert")
    preview=held.go(191,226)
    inserted=held.end()
    q.control("#mute")
    want=["book0","book3","book1","book2","book4","book5","book6"]
    q.check("挤入后仍有一截凸出，松手提交一次，与最终预览相同",
            ids(inserted["committed"])==want and inserted["committed"]==preview["items"] and
            inserted["steps"]==1 and not inserted["ready"] and
            abs(book(inserted["items"],"book3")["y"]-254)<.1 and not q.p.is_visible("#save"),
            layout=pos(inserted["items"]),gesture=preview["gesture"])
    q.snap("inserted")
    ready=flush(q,"book3")
    q.check("补最后一推才可收好",ready["ready"] and ready["steps"]==2 and
            ids(ready["items"])==want and q.p.is_visible("#save"))
    q.snap("ordered")
    q.control("#undo")
    q.check("单独撤销最后一推，恢复插入后的凸出状态",q.read()["committed"]==inserted["items"])
    q.control("#undo")
    q.check("再次撤销，整排和凸出书回到最初位置",q.read()["committed"]==initial)

    # A pull without any hold must enter the same carried state.
    hand=Hand(q,"book3",False)
    carry=hand.go(450,456,4)
    parked=hand.end()
    chosen=book(parked["items"],"book3")
    q.check("直接向外抽出后暂放一册，原书架留空，暂不可收好",
            (carry["gesture"] or {}).get("kind")=="carry" and chosen.get("parked") and
            peers(parked["items"],"book3")==peers(initial,"book3") and
            not parked["ready"] and parked["steps"]==1, temporary=chosen)
    lean_controls(q,parked["committed"])
    q.move("book0",dx=-36)
    shifted=settle(q)
    q.check("暂放期间可另推架上的书，暂放点和书本不动",
            shifted["steps"]==2 and book(shifted["items"],"book0")["x"]<120 and
            book(shifted["items"],"book3")==chosen and not shifted["ready"],
            layout=pos(shifted["items"]))
    left=book(shifted["items"],"book0")
    seam=(left["x"]+left["w"]/2+198)/2
    back=Hand(q,"book3",False)
    hover=back.go(seam,448)
    q.check("从暂放区拿回并悬至书架前，无接触时不分开",
            hover["held"]=="book3" and peers(hover["items"],"book3")==peers(shifted["items"],"book3"),
            gesture=hover["gesture"])
    back.go(seam,308)
    replaced=back.end()
    q.check("暂放书重新入架，保留前次整理，不擅自推齐",
            replaced["steps"]==3 and ids(replaced["items"])==want and
            not book(replaced["items"],"book3").get("parked") and not replaced["ready"],
            layout=pos(replaced["items"]))
    q.control("#undo")
    q.check("回插撤销还原暂放状态",q.read()["committed"]==shifted["committed"])
    q.control("#undo")
    q.control("#undo")
    q.check("暂放和另一册挪动均可单独撤销",q.read()["committed"]==initial and q.read()["steps"]==0)

    held=Hand(q,"book3")
    held.go(76,342)
    held.go(76,213)
    leftmost=held.end()
    q.check("最左端也能插入，其余书相对顺序不变",ids(leftmost["items"])==
            ["book3","book0","book1","book2","book4","book5","book6"] and not leftmost["ready"],
            layout=pos(leftmost["items"]))
    q.control("#undo")
    q.move("book3",dy=-155)
    original=settle(q)
    hand=Hand(q,"book0")
    hand.go(604,218)
    hand.go(604,110)
    middle=hand.end()
    q.check("第一本跨四本插到第五格，未推齐前仍不可收尾",middle["steps"]==2 and not middle["ready"] and
            ids(middle["items"])==["book1","book2","book3","book4","book0","book5","book6"],
            layout=pos(middle["items"]))
    b=flush(q,"book0",short=True)
    q.control("#watch")
    q.phase("watch")
    q.control("#skip")
    q.control("#again")
    q.check("欣赏后再摆保留顺序与撤销记录",q.read()["committed"]==b["items"] and q.read()["steps"]==3)
    q.control("#undo")
    q.control("#undo")
    q.check("再摆时撤销回换序之前",q.read()["committed"]==original["items"])
    held=Hand(q,"book0")
    held.go(830,218)
    held.go(830,110)
    interrupted=held.cancel()
    q.check("完全打开另一端插槽后取消整次换序",interrupted["committed"]==original["committed"] and
            interrupted["steps"]==1)
    held=Hand(q,"book0")
    held.go(830,218)
    held.go(830,110)
    last=held.end()
    q.check("从头移到尾，其他书保持相对次序",ids(last["items"])==before[1:]+before[:1] and last["steps"]==2,
            layout=pos(last["items"]))
    c=flush(q,"book0")
    q.control("#save")
    q.control("#again")
    q.move("book1",dy=74)
    q.control("#home")
    q.control("#discard")
    q.control("#open")
    q.check("改摆后放弃，恢复已收好的新顺序",settle(q)["committed"]==c["items"])
    handle=max(854,c["goal"]["right"]+6)+10
    p1=q.xy(handle,280,112)
    p2=q.xy(661,280,112)
    q.down(p1)
    q.slide(p1,p2,12)
    q.snap("squeeze")
    q.up()
    d=settle(q)
    q.check("推右侧书挡收紧整排，顺序保留",d["goal"]["right"]<700 and ids(d["items"])==ids(c["items"])
            and d["steps"]==1 and d["ready"],result=d["goal"])
    q.control("#undo")
    q.check("撤销推挡只恢复原间距",q.read()["committed"]==c["items"])
    if not q.touch:
        q.p.reload()
        q.phase("home")
        q.check("同标签页刷新后保留新顺序",q.read()["saved"]==c["items"])
    q.finish()


def main():
    data={"sha256":digest(),"runs":{},"method":"Local mouse and browser-simulated touch; no participant data"}
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel="msedge",headless=True)
        data["edge"]=b.version
        try:
            if "--probe" in sys.argv:
                q=Shelf(b,"narrow-probe",390,844,True,data)
                for i in range(3):
                    if i:
                        q.control("#reset")
                        settle(q)
                    q.move("book3",dy=-155)
                    settle(q)
                    held=Hand(q,"book0")
                    held.go(604,218)
                    held.go(604,110)
                    held.end()
                    flush(q,"book0",short=True,probe=True)
                q.finish()
                (OUT/"small-motion.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),"utf8")
                return
            for args in [("order-touch",390,844,True),("order-mouse",1280,800,False)]:
                order(Shelf(b,*args,data))
        finally:
            b.close()
    assert data["sha256"]==digest()
    data["passed"]=sum(len(r["checks"]) for r in data["runs"].values())
    (OUT/"order.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),"utf8")
    print(data["passed"],"passed",flush=True)


if __name__=="__main__":
    main()

