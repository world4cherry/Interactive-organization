"""Independent M1.1 browser audio probe. Reads the raw Web Audio buffers at start()."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib, json, math

root = Path(__file__).resolve().parents[1]
out = root / "evidence" / "audio"
out.mkdir(parents=True, exist_ok=True)
html = root / "index.html"
sha = lambda: hashlib.sha256(html.read_bytes()).hexdigest()
probe = """(()=>{
const proto=AudioBufferSourceNode.prototype;
const start=proto.start,stop=proto.stop,disconnect=proto.disconnect;
const records=new WeakMap();
window.voiceSamples=[];
proto.start=function(...args){
  const f=window.lab?.read().frame,t=performance.now(),v=this.buffer.getChannelData(0);
  let peak=0,sum=0,hi=0,signature=2166136261;
  const bits=new Uint32Array(v.buffer,v.byteOffset,v.length);
  for(let i=0;i<v.length;i++){
    peak=Math.max(peak,Math.abs(v[i]));sum+=v[i]*v[i];
    if(i)hi+=(v[i]-v[i-1])**2;
    signature=Math.imul(signature^bits[i],16777619)>>>0;
  }
  const data={frame:f,time:t,peak,rms:Math.sqrt(sum/v.length),deltaEnergy:hi/sum,
    signature,rate:this.buffer.sampleRate,count:v.length};
  const result=start.apply(this,args);
  records.set(this,data);window.voiceSamples.push(data);
  return result;
};
proto.stop=function(...args){
  const data=records.get(this);
  if(data)data.stop=performance.now();
  return stop.apply(this,args);
};
proto.disconnect=function(...args){
  const data=records.get(this);
  if(data)data.disconnect=performance.now();
  return disconnect.apply(this,args);
};
})()"""

def write_report(evidence):
    cases=evidence["cases"]
    summary=evidence["summary"]
    def main(tag):
        return [s for s in cases[tag]["events"] if s["event"] in ("hit","drop")]
    soft=main("soft-push-glass-to-edge")
    edge=main("glass-to-edge")[0]
    ratio=soft[1]["gain"]/edge["gain"]
    labels={
        "soft-push-books":"软垫推一排书",
        "soft-push-glass-to-edge":"软垫把玻璃杯推至桌沿",
        "glass-to-edge":"直接推玻璃杯撞桌沿",
        "glass-on-tray":"从桌垫拿杯放上托盘"
    }
    rows=[]
    for tag,label in labels.items():
        for event in main(tag):
            rows.append("| "+label+" | "+event["pairName"]+" | "+str(event["frame"])+
                " | "+str(event["depth"])+" | "+format(event["gain"],".5f")+
                " | "+(event["suppressed"] or "已提交")+" |")
    report=f"""# 整理小屋 M1.1.0 · 声效独立自测

在本机无界面 Edge {evidence['edge']} 中运行单文件游戏，共通过 {summary['cases']} 项实拖和面板试验。截获 {summary['sources']} 次声源启动，逐一核对了事件日志中的增益与提交帧，页面报错 0 次。

HTML SHA-256 为 `{evidence['sha256']}`。

## 实拖结果

| 操作 | 材质 | 逻辑帧 | 传递层数 | 归一化峰值 | 状态 |
| --- | --- | ---: | ---: | ---: | --- |
{chr(10).join(rows)}

本次软垫间接推动玻璃杯时，杯与桌沿接触的峰值相当于直接推动杯撞桌沿的 {ratio:.1%}。两次鼠标实拖的速度可能不同。托盘上的落杯音在松手约 {main('glass-on-tray')[0]['contactMs']} 毫秒后随落地提交。

## 面板与设置

- 软垫和书互换顺序后，重碰的原始声源采样指纹一致。轻碰峰值为 {cases['cloth-book-slow']['sources'][0]['peak']:.5f}，重碰为 {cases['cloth-book']['sources'][0]['peak']:.5f}。
- 这组响度调到 40% 后，实测峰值为原来的 40%。调明亮度后采样指纹随之改变。连锁、吸声及滑动与挤压的设置均影响输出。
- 测试了全部六项音效参数的导出、重置和导入。导回后重碰的采样指纹与保存前一致。
- 播放中按静音，已启动的声源执行停止并断开。静音状态试听，未创建新声源。解除静音后恢复。

## 验证范围

脚本通过鼠标拖动和面板控件操作，用 Web Audio 的声源启动方法独立读取声源样本。每个声源的绝对峰值与日志误差小于 0.000001，提交时的游戏帧号与日志关联到同一待绘制帧。未测量声卡输出延迟、多声源混音总峰值或真实设备上的主观听感。

同目录的 `browser.json` 保存逐项日志与声源证据，`adjusted.json` 是调音样例，`panel.png` 展示试听面板。可在项目根目录执行 `python tests/soundUI.py` 重新验证。
"""
    (out/"report.md").write_text(report,"utf8")

def run(p, browser):
    errors=[]
    p.on("pageerror",lambda e:errors.append(e.stack))
    p.set_default_timeout(9500)
    p.add_init_script(probe)
    evidence=dict(sha256=sha(),edge=browser.version,cases={})
    p.goto(html.as_uri())
    p.wait_for_function("window.lab?.read().version==='M1.1.0'")
    read=lambda:p.evaluate("lab.read()")
    click=lambda s:p.locator(s).first.click()
    def capture(name,action):
        n=len(read()["log"])
        p.evaluate("window.voiceSamples=[]")
        action()
        logs=read()["log"][n:]
        pcm=p.evaluate("window.voiceSamples")
        audible=[e for e in logs if e.get("gain",0)>0]
        print(name,[(e["event"],e.get("pair",""),round(e["gain"],5),e.get("suppressed")) for e in logs],flush=True)
        assert len(audible)==len(pcm), (name,logs,pcm)
        for event,src in zip(audible,pcm):
            assert abs(src["peak"]-event["gain"])<1e-6
            assert 0<src["rms"]<=src["peak"]<=.47+1e-6
            assert event["soundFrame"]==event["frame"]==src["frame"]+1
        evidence["cases"][name]=dict(events=logs,sources=pcm)
        return logs,pcm
    def pair(a,b):
        p.select_option("#soundA",a)
        p.select_option("#soundB",b)
    def preview(tag,key="hard",silent=False):
        p.wait_for_timeout(110)
        events,sources=capture(tag,lambda:click("[data-audition="+key+"]"))
        assert len(events)==1 and events[0]["preview"]
        if silent:
            assert not sources and events[0]["suppressed"]
            return
        assert len(sources)==1
        return sources[0]
    def change(k,v):
        sel='[data-sound="'+k+'"]' if k!="volume" else "#volume"
        p.locator(sel).fill(str(v))
        assert p.input_value(sel)==str(v)
    def mouse_case(name,scene,obj,target,steps,mode="push"):
        click("[data-scene="+scene+"]")
        click("#reset")
        click("[data-mode="+mode+"]")
        item=next(i for i in read()["items"] if i["id"]==obj)
        def xy(x,y):
            return p.evaluate("a=>lab.xy(...a)",[x,y,item["z"]+item["depth"]*.65])
        def drag():
            p.mouse.move(*xy(item["x"],item["y"]))
            p.mouse.down()
            p.mouse.move(*xy(*target),steps=steps)
            p.mouse.up()
            if mode=="lift":
                p.wait_for_function("lab.read().log.at(-1)?.event==='drop'")
        events,samples=capture(name,drag)
        assert events[0]["event"]=="pick" and events[0]["id"]==obj
        assert events[-1]["event"]==("drop" if mode=="lift" else "rest")
        return [e for e in events if e["event"] in ("hit","drop")]
    click("[data-tab=soundTab]")
    p.wait_for_timeout(380)
    p.locator("#settings").screenshot(path=out/"panel.png")
    assert not p.locator(".sound-mix").evaluate("el=>el.scrollWidth>el.clientWidth+1")
    # Mixed desktop, real pointer input. No direct calls to engine methods.
    books=mouse_case("soft-push-books","mix","cloth0",(451,148),10)
    assert books[0]["pair"]=="book+cloth" and books[0]["gain"]>0
    assert any(e["depth"]>0 and e["pair"]=="book+book" for e in books)
    glass=mouse_case("soft-push-glass-to-edge","mix","cloth0",(729,351),9)
    assert [e["pair"] for e in glass][:2]==["cloth+cup","cup+wood"]
    assert glass[1]["depth"]==1 and glass[0]["gain"]>glass[1]["gain"]>=0
    direct=mouse_case("glass-to-edge","glass","cup2",(834,272),4)
    assert direct[0]["pair"]=="cup+wood" and direct[0]["gain"]>glass[1]["gain"]
    tray=mouse_case("glass-on-tray","tray","cup1",(326,222),6,"lift")
    assert tray[0]["pair"]=="cup+tray" and tray[0]["gain"]>0
    assert tray[0]["contactMs"]>=math.floor(read()["settings"]["settle"]*.65)
    click("[data-scene=mix]")
    click("#reset")
    p.wait_for_timeout(420)
    pair("cloth","book")
    low=preview("cloth-book-slow","soft")
    ref=preview("cloth-book")
    assert ref["peak"]>low["peak"]
    pair("book","cloth")
    assert preview("opposite")["signature"]==ref["signature"]
    change("gain",40)
    assert math.isclose(preview("quiet")["peak"],ref["peak"]*.4,rel_tol=1e-5)
    change("bright",88)
    tuned=preview("bright")
    assert tuned["signature"]!=evidence["cases"]["quiet"]["sources"][0]["signature"]
    change("chain",22)
    assert preview("chain","chain")["peak"]<tuned["peak"]*.22
    change("absorb",65)
    assert preview("absorb")["peak"]>tuned["peak"]
    change("rub",73)
    assert preview("slide","slide")["peak"]>0
    assert preview("squeeze","squeeze")["peak"]>0
    change("rub",0)
    preview("no-slide","slide",True)
    change("rub",74)
    change("merge",130)
    custom=read()["sound"]
    assert custom==dict(chain=22,absorb=65,merge=130,rub=74,pairs={"book+cloth":dict(gain=40,bright=88)})
    with p.expect_download() as download:
        click("#export")
    file=out/"adjusted.json"
    download.value.save_as(file)
    assert json.loads(file.read_text("utf8"))["sound"]==custom
    click("[data-sound-reset=pair]")
    click("[data-sound-reset=global]")
    assert read()["sound"]["pairs"]=={} and read()["sound"]["merge"]==60
    p.set_input_files("#file",file)
    p.wait_for_function("lab.read().sound.merge===130")
    assert read()["sound"]==custom
    pair("cloth","book")
    assert p.input_value("[data-sound=gain]")=="40"
    assert preview("reload")["signature"]==evidence["cases"]["absorb"]["sources"][0]["signature"]
    invalid=json.loads(file.read_text("utf8"))
    invalid["sound"]["pairs"]["book+cloth"]["gain"]=999
    p.set_input_files("#file",dict(name="outside-range.json",mimeType="application/json",buffer=json.dumps(invalid).encode()))
    p.wait_for_function("document.getElementById('feedback').textContent.includes('文件无效')")
    assert read()["sound"]==custom
    click("[data-sound-reset=pair]")
    click("[data-sound-reset=global]")
    pair("cup","table")
    table=preview("drop-mat","drop")
    pair("cup","tray")
    assert preview("drop-tray","drop")["peak"]>table["peak"]
    pair("cup","cup")
    loud=preview("glass")
    assert loud["peak"]>4*ref["peak"]
    change("volume",22)
    assert math.isclose(preview("master-volume")["peak"],loud["peak"]*.4,rel_tol=1e-5)
    change("volume",55)
    def cut():
        click("[data-audition=hard]")
        click("#mute")
    _,voices=capture("cut",cut)
    assert len(voices)==1 and voices[0]["stop"]<=voices[0]["disconnect"]
    preview("muted","drop",True)
    click("#mute")
    preview("restored","drop")
    assert not errors,errors
    assert sha()==evidence["sha256"],"HTML build changed mid-run"
    samples=[s for case in evidence["cases"].values() for s in case["sources"]]
    evidence["summary"]=dict(cases=len(evidence["cases"]),sources=len(samples),
        peakMax=max(s["peak"] for s in samples),pageErrors=errors,configRoundtrip=custom)
    (out/"browser.json").write_text(json.dumps(evidence,indent=2,ensure_ascii=False),"utf8")
    write_report(evidence)
    print("PASS",evidence["summary"],flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel="msedge",headless=True)
        try:run(b.new_page(viewport={"width":1350,"height":890}),b)
        finally:b.close()

