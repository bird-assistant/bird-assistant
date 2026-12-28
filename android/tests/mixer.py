"""Packaged player controls and native command boundaries. No recordings or device needed."""
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
import os

out=assets.parent/'mixer'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.route('**/*',handler)
        p.set_default_timeout(5200)
        p.add_init_script(mock+"""
        Field.insert=()=>{};
        window.mixLog=[];
        Field.bookAudio=raw=>mixLog.push(JSON.parse(raw));
        """)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        if dark:ev('patch({dark:true});render()')
        def tap(key):
            assert not errors,errors
            p.locator('[data-act="'+key+'"]:visible').first.click()
            assert not errors,errors
        def shot(name):
            p.wait_for_timeout(240)
            p.screenshot(path=out/f'{w}-{name}.png')
            assert ev("Array.from(document.querySelectorAll('.mix-panel,.mix-rail,.mix-tracks')).every(n=>n.scrollWidth<=n.clientWidth+1)")
        def ready():p.wait_for_selector('#artboard[data-ready=yes]')
        tap('journal');tap('sd:new');p.fill('#bookTitle','湖畔的清晨');tap('sd:create');ready()
        for i,t in enumerate(['湖水与清晨的风','林间鸟鸣','栈道的脚步声','夜鹭']):
            if i==1:
                tap('sd:pages');tap('sd:add');ready()
            ev("act('sd:clips');act('sd:import.audio')")
            ev("""([id,title])=>receive('insert',JSON.stringify({type:'audio',src:'local/'+id.repeat(36)+'.m4a',
               media:{version:1,duration:6,start:1,end:4,loop:false,muted:false,format:'m4a',title}}))""",[str(i+1),t])
            ready()
        ev("act('sd:clips')")
        tap('sd:mix');tap('mix:layered')
        p.select_option('#mix-track','0')
        p.eval_on_selector('#mix-level',"el=>{el.value=30;el.dispatchEvent(new Event('input',{bubbles:true}))}")
        tap('mix:track,0');tap('mix:track,1');shot('edit')
        assert ev("mixLog[0].start===1000 && mixLog[0].end===4000 && mixLog[0].loop && mixLog[0].volume===.3")
        tap('mix:save')
        assert ev("""data.books[0].playback.mode==='layered'&&data.books[0].playback.soundtrack.volume===.3
        &&!JSON.stringify(data.books[0].playback).includes('local/') && mixLog.at(-1).action==='clear'""")
        ev("act('sd:done')");ready()
        tap('mix:panel')
        ev('mixLog=[]')
        for i in range(4):tap('mix:track,'+str(i))
        assert ev('mixLog.length===3 && mixLog[0].loop'),ev('mixLog')
        p.wait_for_timeout(2300)
        shot('reader')
        tap('close');ev("act('sd:prev')");ready()
        assert ev("mixLog.filter(e=>e.action==='stop').length===2&&!mixLog.some(e=>e.action==='stop'&&e.key===mixLog[0].key)")
        p.wait_for_selector('.mix-active:visible')
        shot('turn')
        tap('mix:panel');tap('mix:single');tap('mix:track,1');tap('mix:track,2')
        assert ev("mixLog.at(-2).action==='clear'")
        ev("receive('mixEnded',mixLog.at(-1).key)")
        assert not p.locator('.mix-tracks [aria-pressed=true]').count()
        tap('mix:track,0');tap('close');ev("go('home',true)")
        assert ev("mixLog.at(-1).action==='clear'")
        assert not errors,errors
        print(w,'saved settings, range, track limit, cross-page music, end and exit passed',flush=True)
        p.close()
    browser.close()
