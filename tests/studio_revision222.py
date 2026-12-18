"""S2.2.2 offline regression. Seed isolated draft slots, then use real UI input.
Usage: python -B tests/studio_revision222.py [desktop|mobile]
"""
from pathlib import Path
import json, math, hashlib, sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / 'studio.html'
OUT = ROOT / 'evidence/s222/revision'
OLD = 'tidy.studio.session.22'
NEW = 'tidy.studio.session.222'
CASES = [
    ('insert', [[144,140,0],[144,178,0],[144,216,0],[735,354,-180],[735,398,-180]], 1),
    ('fan', [[40+48*i,250,82+4*i] for i in range(5)], 0),
    ('edge', [[144,140,0],[144,184,0],[144,228,0],[735,460,-180],[735,493,-180]], 4)
]

def archive(rows):
    return dict(scene='S2',version=1,items=[dict(id='pencil'+str(i),x=x,y=y,angle=a)
        for i,(x,y,a) in enumerate(rows)])

def verify(b, mobile):
    name='mobile' if mobile else 'desktop'
    result=dict(sha256=hashlib.sha256(GAME.read_bytes()).hexdigest(),shots=[],errors=[],network=[],
                checks=[],version=b.version,device=name)
    ctx=b.new_context(offline=True,viewport={'width':390,'height':844} if mobile else
        {'width':1320,'height':820},device_scale_factor=2 if mobile else 1,
        reduced_motion='reduce',has_touch=mobile,is_mobile=mobile)
    p=ctx.new_page()
    p.set_default_timeout(15000)
    p.on('pageerror',lambda e:result['errors'].append(str(e)))
    p.on('request',lambda r:result['network'].append(r.url) if r.url.startswith(('https:','http:')) else None)
    cdp=ctx.new_cdp_session(p)
    click=p.tap if mobile else p.click
    def check(key,ok,**detail):
        result['checks'].append(dict(case=key,passed=bool(ok),**detail))
        assert ok,(key,detail)
    def wait(expr):
        p.wait_for_function("()=>{const s=window.s2?.read();return !!s&&("+expr+")}")
    def read():
        return p.evaluate('s2.read()')
    def shot(tag):
        p.screenshot(path=OUT/(name+'-'+tag+'.jpg'),quality=94)
    def visit(values,phase='home'):
        p.evaluate("""([keys,data])=>{
            for(const k of keys)sessionStorage.removeItem(k);
            for(const [k,v] of Object.entries(data))sessionStorage.setItem(k,JSON.stringify(v))
        }""",[[OLD,NEW,OLD+'.feel',NEW+'.feel'],values])
        p.reload()
        wait("s.phase==='"+phase+"' && s.frame>0")
    def settled():
        wait("s.phase==='edit' && !s.busy && !s.held && !s.paused")
        p.wait_for_timeout(140)
        return read()
    def touch(kind,xy=None):
        pts=[dict(id=1,x=xy[0],y=xy[1],radiusX=3,radiusY=3,force=.6)] if xy else []
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=pts))
    def hold(i,via,cancel=False):
        s=settled()
        q=s['items'][i]
        a=p.evaluate('i=>s2.spot(.5,0,i)',i)
        if mobile:touch('Start',a)
        else:
            p.mouse.move(*a)
            p.mouse.down()
        wait("s.gesture?.kind==='carry'")
        last=a
        previews=[]
        for x,y in via:
            target=[a[0]+(x-q['x'])*s['scale'],
                    a[1]+(y-q['y'])*s['scale']*math.sin(math.radians(s['elevation']))]
            if mobile:
                for k in (.35,.72,1):
                    touch('Move',[l+(r-l)*k for l,r in zip(last,target)])
                p.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
            else:p.mouse.move(*target,steps=4)
            last=target
            previews.append(read()['gesture'])
        if mobile:touch('Cancel' if cancel else 'End')
        else:
            if cancel:p.keyboard.press('Escape')
            p.mouse.up()
        return previews,settled()

    try:
        p.goto(GAME.as_uri())
        wait("s.frame>0")
        check('修订版本',read()['build']=='M2-S2.2.2')
        for case,rows,held in CASES:
            data=archive(rows)
            data['items'][held].update(x=444,y=236)
            for assist in (False,True):
                visit({NEW:dict(version=2,draft=data,saved=None),NEW+'.feel':
                       dict(params=dict(align=assist),elevation=90)})
                click('#open')
                p.wait_for_timeout(640)
                x,y,a=rows[held]
                views,s=hold(held,[(x,y)])
                q=s['items'][held]
                entry=dict(tag=case+('-on' if assist else '-off'),assist=assist,held=held,
                    actual=[q['x'],q['y'],q['angle']],goal=[x,y,a],
                    ready=s['ready'],visible=p.is_visible('#save'),steps=s['steps'],
                    aligned=views[-1].get('aligned'))
                result['shots'].append(entry)
                p.wait_for_timeout(330)
                shot(entry['tag'])
                check(entry['tag'],s['params']['align']==assist and entry['visible'] and s['ready']
                      and s['steps']==1 and s['goal']['neat'] and all(
                        abs(q[k]-views[-1][k])<1e-4 for k in ('x','y','angle')),placement=entry)
                click('#undo')
                check(entry['tag']+' 撤销还原',settled()['items'][held]['x']==444)
        visit({},'edit')
        p.wait_for_timeout(650)
        click('#settings')
        click('#align')
        click('#feel summary')
        click('[data-tab="snap"]')
        controls=['snapDistance','snapAngle','snapSide','snapPitch','snapReach']
        for key in controls:p.locator('#'+key).press('ArrowLeft')
        adjusted=read()['params']
        shot('parameters')
        with p.expect_download() as dl:click('#download')
        profile=json.loads(dl.value.path().read_bytes())
        check('辅助关闭及五项参数一同导出',not profile['params']['align'] and
              all(profile['params'][k]==adjusted[k] for k in controls))
        click('#defaults')
        check('恢复默认同步开关及五项数值',p.is_checked('#align') and
              all(read()['params'][k]==adjusted[k]+1 for k in controls))
        profile['params'].update(tolerance=8,paperW=226)
        p.set_input_files('#import',dict(name='roundtrip.json',mimeType='application/json',
                                         buffer=json.dumps(profile).encode()))
        wait('s.params.align===false')
        imported=read()['params']
        check('辅助设置完整往返且固定画纸判定',not p.is_checked('#align') and
              all(imported[k]==adjusted[k] for k in controls) and imported['tolerance']==0
              and imported['paperW']==300,params=imported)
        click('#resume')
        settled()
        p.reload()
        wait("s.frame>0")
        check('刷新保留辅助偏好',not read()['params']['align'])
        p.wait_for_timeout(650)
        views,s=hold(0,[(719,222),(700,440)])
        record=s['study']['current']
        check('拿起跨越刀座再合法落笔，无误记',views[0]['dropBlocked'] and s['steps']==1
              and not record['firstError'] and not record['rejected'] and not record['blocked'])
        click('#undo')
        views,s=hold(0,[(719,222)],True)
        check('在障碍上方取消不报错',not s['steps'] and not s['study']['current']['firstError'])
        views,s=hold(0,[(719,222)])
        record=s['study']['current']
        check('无效松手只记一次拒放',not s['steps'] and record['rejected']==1
              and not record['blocked'] and record['firstError']['reason']=='拒放',first=record['firstError'])

        previous=archive([[168,292,-15],[448,87,16],[737,334,-180],[175,123,-22],[411,418,169]])
        draft=archive([[386,292,-15],[448,201,16],[712,334,-180],[175,123,-22],[411,418,169]])
        def stored(key):return p.evaluate("k=>JSON.parse(sessionStorage.getItem(k))",key)
        pair=dict(version=2,saved=previous,draft=None)
        visit({OLD:pair})
        check('旧版散放成品以待整理稿打开',not p.is_visible('#finished') and read()['draft'][0]['x']==168)
        click('#open')
        settled()
        click('#bookmark')
        check('新书签不改旧版成品',stored(OLD)==pair and stored(NEW)['draft']==previous)
        pair['draft']=draft
        visit({OLD:pair})
        check('原草稿与找回旧作可分别打开',p.is_visible('#recover') and read()['draft'][0]['x']==386)
        shot('legacy')
        click('#recover')
        s=settled()
        check('打开副本不占用原草稿',s['items'][0]['x']==168 and s['draft'][0]['x']==386 and not s['steps'])
        click('#bookmark')
        p.wait_for_selector('#replace[open]')
        shot('protect')
        click('#cancelReplace')
        settled()
        check('取消替换保持两槽',stored(NEW) is None and stored(OLD)==pair)
        click('#bookmark')
        click('#acceptReplace')
        wait("s.draft[0].x===168")
        check('明确替换只写新版',stored(NEW)['draft']==previous and stored(OLD)==pair)
        check('离线无网络请求无脚本错误',not result['network'] and not result['errors'])
        result['complete']=True
    except Exception as exc:
        result['failure']=str(exc)
        shot('failure')
        raise
    finally:
        result['passed']=sum(q['passed'] for q in result['checks'])
        (OUT/(name+'.json')).write_text(json.dumps(result,indent=2,ensure_ascii=False),'utf8')
        ctx.close()
    print('revision',name,result['passed'],'passed',flush=True)

if __name__=='__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='msedge',headless=True)
        try:
            for mode in (sys.argv[1:] or ['desktop','mobile']):
                verify(browser,mode=='mobile')
        finally:browser.close()
