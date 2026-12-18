"""Black-box M1.1 checks. Input uses Edge/Playwright, no movement logic imported."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import datetime, hashlib, json, math, os, subprocess, sys

root=Path(__file__).resolve().parents[1]
folder=root/'evidence'/'qa'
folder.mkdir(exist_ok=True,parents=True)
game=root/'index.html'
build='M1.1.0'
stamp=datetime.datetime.now().astimezone().isoformat(timespec='seconds')
digest=hashlib.sha256(game.read_bytes()).hexdigest()
proof=dict(build=build,time=stamp,sha256=digest,devices=[],errors=[])
report=[]
clip=[]
def dump(obj,name):
 (folder/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False),encoding='utf-8')

def poses(items):
 return {v['id']:[v['x'],v['y'],v['z']] for v in items}

def delta(a,b):
 assert set(a)==set(b),(a,b)
 return max(math.dist(a[i],b[i]) for i in a)

def same(a,b):
 d=delta(a,b)
 assert d<=0.1,(a,b,d)
 return d

def test(browser,touch):
 label='触控模拟' if touch else '鼠标'
 mode='touch' if touch else 'mouse'
 w,h=(390,844) if touch else (1366,860)
 d=dict(mode=mode,viewport=[w,h],snapshots=[],events=[])
 proof['devices'].append(d)
 p=browser.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=1)
 p.set_default_timeout(7500)
 p.on('pageerror',lambda err:proof['errors'].append(err.stack))
 cdp=p.context.new_cdp_session(p)
 p.goto(game.as_uri())
 p.wait_for_function('!!window.lab && !!lab.read().items.length')
 p.evaluate("""()=>{window.qaEvents=[];
 for(let n of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','blur']){
  addEventListener(n,e=>{
   if(n==='blur'&&e.target!==window)return;
   qaEvents.push([n,e.pointerType,e.pointerId,e.isPrimary,e.clientX,e.clientY,Math.round(performance.now())])
  },true);
 }
 }""")
 if touch and '--quick' not in sys.argv:
  p.evaluate("""()=>{
    let bar=document.createElement('div');bar.id='qaStatus';
    bar.style.cssText='pointer-events:none;position:fixed;z-index:99999;top:171px;left:14px;right:14px;background:#153c38ed;color:#fff8ee;border-radius:14px;padding:9px 14px;font:600 14px/1.6 Microsoft YaHei,sans-serif;text-align:center;box-shadow:0 4px 15px #3b292425';
    document.body.append(bar);
    let points={};
    for(let n of ['pointerdown','pointermove','pointerup','pointercancel']){
     addEventListener(n,e=>{
       if(e.pointerType!=='touch')return;
       if(n==='pointerdown'){
        const dot=points[e.pointerId]=document.createElement('div');
        dot.style.cssText='pointer-events:none;position:fixed;width:28px;height:28px;z-index:99998;border:2px solid white;box-shadow:0 1px 5px #0005;border-radius:50%;transform:translate(-50%,-50%);background:'+(e.isPrimary?'#129789b0':'#ee7236cd');
        document.body.append(dot);
       }
       const dot=points[e.pointerId];if(!dot)return;
       dot.style.left=e.clientX+'px';dot.style.top=e.clientY+'px';
       if(n==='pointerup'||n==='pointercancel'){dot.remove();delete points[e.pointerId]}
     },true)
    }
  }""")
 def frame(text='',repeat=1):
  if not touch or '--quick' in sys.argv:return
  if text:p.evaluate("text=>document.getElementById('qaStatus').textContent=text",text)
  clip.extend([p.screenshot(type='jpeg',quality=92)]*repeat)
 def button(s):
  el=p.locator(s+':visible').first
  if touch:el.tap()
  else:el.click()
  p.wait_for_timeout(180)
 def scene(name):
  button('button[data-scene='+name+']')
  p.wait_for_function('s=>lab.read().scene===s',arg=name)
  p.wait_for_timeout(200)
 def xy(x,y=270):
  return p.evaluate('([x,y])=>lab.xy(x,y,40)',[x,y])
 def read(tag):
  p.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))')
  a=p.evaluate('lab.read()')
  ret=dict(tag=tag,steps=a['steps'],dragging=bool(a['dragging']),live=poses(a['items']),committed=poses(a['committed']))
  if 'guides' in a:ret['guides']=a['guides']
  if 'mode' in a:ret['mode']=a['mode']
  d['snapshots'].append(ret)
  return ret
 def touch_event(phase,*points):
  cdp.send('Input.dispatchTouchEvent',dict(type='touch'+phase,touchPoints=[dict(id=i,x=x,y=y,radiusX=6,radiusY=6) for i,(x,y) in points]))
  p.wait_for_timeout(25)
 def down(x,y=270):
  pt=xy(x,y)
  if touch:touch_event('Start',(1,pt))
  else:p.mouse.move(*pt);p.mouse.down()
 def go(x,y=270):
  pt=xy(x,y)
  if touch:touch_event('Move',(1,pt))
  else:p.mouse.move(*pt)
 def release():
  if touch:touch_event('End')
  else:p.mouse.up()
 def record(key,name,result):
  print(mode,key,name,result,flush=True)
  report.append([key,label,name,result])
 def intact(before,after):
  assert not after['dragging'] and before['steps']==after['steps'],(before,after)
  d=same(before['committed'],after['committed'])
  same(after['live'],after['committed'])
  return d
 def commit_undo(before,candidate,title):
  same(before['committed'],candidate['committed'])
  assert delta(before['live'],candidate['live'])>2
  release()
  after=read(title+'提交')
  assert not after['dragging'] and after['steps']==before['steps']+1,after
  diff=same(candidate['live'],after['committed'])
  same(after['live'],after['committed'])
  frame('一次松手，只记一步',9)
  button('#undo')
  p.wait_for_timeout(220)
  final=read(title+'撤销')
  err=intact(before,final)
  frame('撤销一次，整组回到原位',10)
  record('TEC-03',title,f'预览与提交误差 {diff:.4g}，撤销后最大误差 {err:.4g}')
 def help_setting(align,even):
  if not p.locator('#settings').is_visible():button('#tune')
  for op,v in [('align',align),('even',even)]:
   if p.locator('#'+op).get_attribute('aria-pressed')!=str(v).lower():button('#'+op)
  if touch:button('#close')
  settings=p.evaluate('lab.read().settings')
  assert (settings['align'],settings['even'])==(align,even),settings
  assert settings['snap']==7 and settings['release']==13,settings
 def aids():
  trials=[
   ('align','仅对齐',True,False,130,190,175,186,180,167),
   ('even','仅等距',False,True,500,465,480,469,475,488),
   ('off','关闭辅助',False,False,500,465,480,469,475,488)]
  for key,title,align,even,start,goal,far,near,held,away in trials:
   help_setting(align,even)
   original=read(title+'起始')
   k=next(i for i,pt in original['live'].items() if pt[0]==start)
   frame(title+'　靠近目标位置',7)
   down(start);go(far)
   outside=read(title+'外侧')
   assert abs(outside['live'][k][0]-far)<3.5,outside
   frame(repeat=4)
   go(near);caught=read(title+'进入')
   actual=caught['live'][k][0]
   if align or even:assert abs(actual-goal)<.1,caught
   else:assert abs(actual-near)<3 and abs(actual-goal)>1,caught
   frame(title+f'　目标 {goal}，落点 {actual:.1f}',9)
   p.screenshot(path=folder/(mode+'-'+key+'.png'))
   go(held);latched=read(title+'阈值中间')
   expected=goal if align or even else held
   assert abs(latched['live'][k][0]-expected)<(0.1 if align or even else 3),latched
   p.wait_for_timeout(140)
   same(read(title+'静止')['live'],latched['live'])
   frame('轻微回拉仍贴合' if align or even else '关闭后仍可自由摆放',7)
   go(away);detached=read(title+'脱离')
   assert abs(detached['live'][k][0]-away)<3.5,detached
   frame('拉开后恢复自由拖动',7)
   record('TEC-02',title,f"依次输入约 {far}、{near}、{held}、{away}，实际中心为 "+'、'.join(f"{r['live'][k][0]:.2f}" for r in (outside,caught,latched,detached))+'。静置无跳位')
   release();button('#undo');p.wait_for_timeout(200)
   intact(original,read(title+'撤回'))
  help_setting(True,True)
 def push(scene_name):
  name='书册' if scene_name=='books' else '笔盒'
  before=read(name+'起始')
  ids=sorted(before['live'],key=lambda i:before['live'][i][0])
  assert len(ids)==4,(name,ids)
  frame('慢推'+name+'，碰到后邻件才移动',7)
  down(130)
  prev=before
  for x in [148,167,190,220,250,280,310,350,380,405,436,468,500,525,555,580,635,720,837]:
   go(x);a=read(name+'慢推'+str(x))
   frame()
   assert a['dragging'],a
   same(a['committed'],before['committed'])
   coords=[a['live'][i][0] for i in ids]
   for j,v in enumerate(coords):
    assert prev['live'][ids[j]][0]-0.1<=v<=827.1,coords
    if j:
     assert v-coords[j-1]>=89.9,coords
     if v>prev['live'][ids[j]][0]+.1:assert abs(v-coords[j-1]-90)<.1,coords
   prev=a
  assert all(abs(v-t)<.1 for v,t in zip(coords,[557,647,737,827])),coords
  frame('顶到挡板，四件物品都停下',6)
  p.screenshot(path=folder/(mode+'-'+scene_name+'-wall.png'))
  record('TEC-01',name+'逐步连推','19 个采样点无穿插、越墙或提前跟随')
  commit_undo(before,prev,name+'顶墙')
  down(130);go(837)
  wall=read(name+'快推')
  same(wall['live'],prev['live'])
  frame('单次快推，停在相同边界',7)
  go(727);reverse=read(name+'反拉')
  assert reverse['live'][ids[0]][0]<525,reverse
  for i in ids[1:]:assert math.dist(reverse['live'][i],wall['live'][i])<=.1
  frame('反向拉开，未接触的物件留在原位',6)
  record('TEC-01',name+'快推与反向','单次快推与慢推终点一致，反向只带回手中物件')
  commit_undo(before,reverse,name+'反向')
 try:
  scene('books')
  button('button[data-mode="push"]')
  r=p.evaluate('lab.read()')
  assert r['version']==build and r['options']['scheme']=='push',r
  d['options']=r['options']
  d['settings']=r['settings']
  d['canvas']=p.locator('#canvas').bounding_box()
  before=read('初始')
  ids=sorted(before['live'],key=lambda i:before['live'][i][0])
  frame('浏览器触控模拟　偏心抓住第一本书',11)
  down(152)
  pressed=read('偏心按下')
  assert pressed['mode']=='push',pressed
  same(before['live'],pressed['live'])
  frame('按下不跳到中心',8)
  for x in [162,170,180]:go(x);frame()
  first=read('偏心平移')
  shift=first['live'][ids[0]][0]-before['live'][ids[0]][0]
  assert abs(shift-28)<4,(first,shift)
  if touch:
   pt=xy(180);pt2=xy(650)
   touch_event('Start',(1,pt),(2,pt2));frame('加入副指，主指仍在抓取',8)
   touch_event('End',(2,pt2))
   assert read('副指抬起')['dragging']
   frame('副指离开，主指继续推',7)
   for x in [220,260,300,340,380,420,460,500,540,580]:go(x);frame()
   second=read('主指连推')
   assert second['dragging'] and second['live'][ids[0]][0]>480
   same(before['live'],second['committed'])
   touch_event('Cancel')
   recovered=read('主指取消')
   err=intact(before,recovered)
   frame('取消主指，布局复原，步数不变',13)
   events=p.evaluate('qaEvents')
   assert any(e[0]=='pointerup' and e[1]=='touch' and not e[3] for e in events),events
   assert any(e[0]=='pointercancel' and e[1]=='touch' and e[3] for e in events),events
   record('UX-02','主副指与取消',f'偏心位移 {shift:.2f}。副指抬起后继续连推，主指取消后误差 {err:.4g}，步数不变')
  else:
   go(567);assert read('失焦前')['dragging']
   p.evaluate("window.dispatchEvent(new Event('blur'))");release()
   recovered=read('模拟失焦')
   err=intact(before,recovered)
   record('UX-02','偏心与失焦',f'偏心位移 {shift:.2f}。合成 blur 事件后恢复，误差 {err:.4g}，步数不变')
  down(130);go(370);a=read('有效移动')
  commit_undo(before,a,'普通移动')
  down(130);go(420)
  assert delta(before['live'],read('越界前')['live'])>100
  box=d['canvas']
  target=(xy(420)[0],box['y']-9 if box['y']>=10 else box['y']+box['height']+9)
  if touch:touch_event('Move',(1,target))
  else:p.mouse.move(*target)
  read('超出画布');frame('越过画布边缘再松开',6);release()
  err=intact(before,read('越界后'))
  record('TEC-03','越界松手',f'回退至起始位置，误差 {err:.4g}，无多余步数')
  frame('越界未提交，整组复原',6)
  push('books')
  scene('cases')
  assert p.evaluate('lab.read().options.scheme')=='push'
  push('cases')
  aids()
  button('#swap')
  old=read('交换起始')
  left,second,third,right=sorted(old['live'],key=lambda i:old['live'][i][0])
  down(130);go(500)
  a=read('交换候选');expected=dict(old['live'])
  assert a['mode']=='swap',a
  expected[left],expected[third]=expected[third],expected[left]
  same(a['live'],expected)
  frame('拖到第三只笔盒上，预览交换',9)
  p.screenshot(path=folder/(mode+'-swap.png'))
  commit_undo(old,a,'笔盒交换')
  d['events']=p.evaluate('qaEvents')
  assert not proof['errors'],proof['errors']
  print(mode,'PASS',flush=True)
 except Exception:
  print('Last snapshots:',d['snapshots'][-2:],'Errors:',proof['errors'],flush=True)
  diagnostic=root/'checks'
  diagnostic.mkdir(exist_ok=True)
  p.screenshot(path=diagnostic/(mode+'-diagnostic.png'))
  d['events']=p.evaluate('qaEvents')
  (diagnostic/'qa-debug.json').write_text(json.dumps(proof,indent=2,ensure_ascii=False),encoding='utf-8')
  raise
 finally:p.close()

with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True)
 proof['edge']=b.version
 try:
  for t in [False,True]:test(b,t)
 finally:b.close()

assert len(report)==30,len(report)
assert digest==hashlib.sha256(game.read_bytes()).hexdigest(),'测试时试玩文件发生变更，请重新采集'
if '--quick' not in sys.argv:
 if clip:
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','12','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',str(folder/'touch.mp4')],input=b''.join(clip),check=True)
 dump(proof,'input-traces.json')
 doc=f"""# {build}　输入与预览独立核查

核验时间 {stamp}。本轮 Edge {proof['edge']}，Windows 无界面模式。试玩文件 SHA-256 为 `{digest}`。

通过浏览器派发鼠标与触控事件。鼠标为 1366 × 860，触控模拟为 390 × 844。触控分支使用浏览器双指协议，实际观测副指 pointerup 和主指 pointercancel。失焦分支使用合成 blur。未测试实体手机。

为复核原有交互，使用手动推移模式，最后切入笔盒交换模式。独立检查依据为只读布局快照，不调用内部拖动求解函数。坐标差按相同 ID 的物件计算三维欧氏距离，并取整组最大值。允许误差为 0.1 场景单位。

| 编号 | 输入 | 用例 | 实测 |
| --- | --- | --- | --- |
"""
 doc+=''.join('| '+' | '.join(row)+' |\n' for row in report)
 doc+="""
## 对齐与等距的取值依据

采用 A 预设。吸附距离 7，脱离距离 13，均为场景单位。等宽笔盒中心的对齐目标为相邻中心 280 减去宽度 90，即 190。等距目标为中心 280 与 650 的中点 465。按约 15、4、10、23 单位先靠近再移开，核对目标外、吸附、保持和脱离四种结果。关闭辅助时沿同一条等距测试路径复验，期望物件继续跟手。硬件像素取整会带来输入误差，吸附命中位置的断言容差为 0.1 场景单位。

## 复验材料

- `input-traces.json` 包含每次检查的预览、已提交位置、步数和浏览器输入事件。位置按物件 ID 记录。
- `touch.mp4` 是按操作步骤采集的触控模拟录像，绿色标记主指，橙色标记副指。每秒 12 帧，关键帧有停留，时长不用于评价设备性能。
- `mouse-*.png`、`touch-*.png` 为顶墙、对齐、等距、关闭辅助和交换预览截图。

运行原型源码目录下的 `python tests/qa.py` 可重新采集。需要 Python Playwright、Microsoft Edge 和 ffmpeg。仅执行断言可加 `--quick`。

这些结果仅覆盖表中操作，不代替项目方对触感的复核。
"""
 (folder/'input.md').write_text(doc,encoding='utf-8')
print('OK',len(report),'checks,',len(clip),'frames')
