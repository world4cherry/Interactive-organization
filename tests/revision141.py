"""S1.4.1 input + storage regression. Run after npm run build:arrange.
Offline Edge, fresh profile per case. Storage failure is injected in that page only.
"""
from playwright.sync_api import sync_playwright
from arrange_browser import QA, ui, locate, layout, top, SEQUENCE
import json, sys

OUT=ui.OUT=ui.ROOT/"evidence"/"s141"/"browser"
OUT.mkdir(exist_ok=True,parents=True)


def slider(q,tab,key,edge):
    q.click("#settings")
    q.click("#leanOpen")
    q.click("#tab"+tab)
    el=q.p.locator("#"+key)
    el.scroll_into_view_if_needed()
    el.press(edge)
    q.click("#leanDone")
    return q.wait()


def nudge(q,s,k,ratio):
    a=locate(s,k)
    start=q.xy(a["x"]+ratio*a["depth"],a["y"],top(a))
    q.touch_event("Start",start)
    q.p.wait_for_timeout(340)
    q.touch_event("Move",[start[0]+5,start[1]])
    q.p.wait_for_timeout(135)
    during=q.read()
    q.touch_event("End")
    after=q.wait()
    q.verify("长按顶面后向右移动 5 px，仍然在桌面 "+k,
             during["held"]==k and during["gesture"]["zone"]=="desk" and
             locate(after,k)["zone"]=="desk",touch=start)
    return after


def covers(q):
    q.disable_disturbance()
    base=(450,670)
    z=-72
    for i,k in enumerate(SEQUENCE):
        a=locate(q.read(),k)
        _,s=q.drag(k,q.xy(*base,z if i else z+a["w"]/2),hold=True)
        a=locate(s,k)
        q.verify("逐层叠放 "+str(i+1),a["zone"]=="desk" and abs(a["z"]-z)<.01)
        base=(a["x"],a["y"])
        z=top(a)
        if i==0:
            q.snap("single")
            for ratio in [-.4,0,.4]:
                end=nudge(q,s,k,ratio)
                b=locate(end,k)
                dx=q.xy(b["x"],b["y"],z)[0]-q.xy(*base,z)[0]
                q.verify("单册左中右抓点同向等距 "+str(ratio),
                         abs(dx-5)<.05 and abs(b["y"]-a["y"])<.05 and end["steps"]==2,
                         screenDx=dx,after=b)
                if ratio<0:q.snap("left")
                q.undo(s["items"])
        if i>=4:
            if i==6:q.snap("tower")
            end=nudge(q,s,k,0)
            q.verify("轻移回原摞不记步 "+str(i+1),
                     layout(end["items"])==layout(s["items"]) and end["steps"]==s["steps"],
                     steps=end["steps"],books=layout(end["items"]))
    q.snap("returned")
    _,back=q.drag(k,q.xy(450,195,0),hold=True)
    q.verify("主动送回架面仍可放下",locate(back,k)["zone"]=="shelf" and back["steps"]==8)
    q.undo(s["items"])


def draft(q):
    s=q.put_on_mat("book3",240,650)
    a=locate(s,"book3")
    _,s=q.drag("book4",q.xy(a["x"],a["y"],top(a)),hold=True)
    initial=layout(s["items"])
    result=slider(q,"Physics","friction","Home")
    q.verify("调低摩擦不改变已停稳的布局",abs(result["settings"]["friction"]-.15)<.001 and
             48<locate(s,"book2")["angle"]<50 and layout(result["items"])==initial)
    q.click("#bookmark")
    q.p.wait_for_timeout(120)
    q.snap("bookmark")
    rec=q.read()
    q.verify("新草稿写入标签页",rec["persistence"]=="session" and layout(rec["draft"])==initial)
    restored=q.reopen()
    q.snap("reopened")
    q.verify("同标签刷新能恢复原姿态并保留新参数",layout(restored["items"])==initial and
             layout(restored["draft"])==initial and abs(restored["settings"]["friction"]-.15)<.001,
             books=layout(restored["items"]),friction=restored["settings"]["friction"])
    q.verify("无作品和撤销历史仍可重置",not restored["saved"] and not restored["steps"]
             and q.p.is_enabled("#reset"))
    q.click("#reset")
    now=q.wait()
    q.verify("回到开局，保留已存进度",layout(now["draft"])==initial and
             layout(now["items"])==q.record["initial"]["books"] and q.p.is_disabled("#reset"))


def quota(q):
    _,s=q.move_by("book3",0,-109)
    q.click("#bookmark")
    q.wait()
    prior=layout(s["items"])
    result=slider(q,"Order","front","End")
    q.verify("改容差立即同步达标记录，步数不变",result["ready"] and
             result["study"]["rounds"][0]["goalCount"]==1 and result["steps"]==1)
    q.p.evaluate("""() => {
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,value){
          if(key==='tidy.arrange.session.14')throw new DOMException('Full','QuotaExceededError');
          return set.call(this,key,value);
        };
        window.restoreWrites=()=>{Storage.prototype.setItem=set};
    }""")
    q.click("#save")
    pending=q.wait()
    q.snap("temporary")
    q.verify("无法写入时提示仅本页保留，可重试",pending["persistence"]=="memory" and
             q.p.is_visible("#saveWarning") and q.p.is_enabled("#retrySave"))
    q.p.evaluate("restoreWrites()")
    q.click("#retrySave")
    result=q.wait()
    q.verify("重试成功后撤下提示",result["persistence"]=="session" and not q.p.is_visible("#saveWarning"))
    restored=q.reopen()
    q.verify("刷新只保留成功确认的作品",layout(restored["saved"])==prior and not restored["draft"])


def jitter(q):
    s=slider(q,"Grip","slop","End")
    q.verify("微动过滤已调至八格",s["settings"]["slop"]==8)
    b=locate(s,"book3")
    for ratio in [.5,.9]:
        a=q.xy(b["x"],b["y"]+b["h"]/2,b["depth"]*ratio)
        q.touch_event("Start",a)
        q.touch_event("Move",[a[0]+2.1,a[1]])
        q.p.wait_for_timeout(300)
        v=q.read()
        q.touch_event("End")
        end=q.wait()
        q.verify("小幅抖动仍能长按，松手不记步 "+str(ratio),v["held"]==b["id"] and
                 (v.get("gesture") or {}).get("kind")=="carry" and not end["steps"]
                 and layout(end["items"])==layout(s["items"]),preview=v.get("gesture"))
    a=q.xy(b["x"],b["y"]-b["h"]/2,b["depth"])
    a[1]-=6
    q.touch_event("Start",a)
    q.touch_event("Move",[a[0]+18.8,a[1]])
    q.p.wait_for_timeout(85)
    v=q.read()
    q.touch_event("Cancel")
    q.wait()
    q.verify("顶部外六像素仍识别为拨书，邻册不误推",
             abs(locate(v,"book3")["angle"])>1 and abs(locate(v,"book4")["x"]-552)<.05,
             gesture=v.get("gesture"),items=layout(v["items"]))


cases={"touch-covers":covers,"mouse-draft":draft,"touch-jitter":jitter,"touch-quota":quota}


def run():
    sha=ui.digest()
    runs={}
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel="msedge",headless=True)
        for key in sys.argv[1:] or cases:
            runs[key]=rec=dict(edge=b.version,sha256=sha)
            q=QA(b,key,rec)
            try:
                cases[key](q)
                q.verify("页面无异常和对外请求",not rec["errors"] and not rec["network"])
            except Exception:
                q.snap("failure")
                raise
            finally:
                q.ctx.close()
                (OUT/(key+".json")).write_text(json.dumps(rec,ensure_ascii=False,indent=1),"utf8")
        b.close()
    assert ui.digest()==sha
    count=sum(len(r["checks"]) for r in runs.values())
    if len(sys.argv)==1:
        (OUT/"results.json").write_text(json.dumps(dict(sha256=sha,passed=count,runs=runs),
                                     ensure_ascii=False,indent=1),"utf8")
    print(count,"checks passed",sha)


if __name__=="__main__":
    run()
