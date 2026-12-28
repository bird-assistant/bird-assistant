"""The Android viewport path is one-use. Never re-read it during map drag."""
import base64
import os
from playwright.sync_api import sync_playwright
from fixtures import mock,handler

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(393,852),(320,568),(812,375)]:
        p=browser.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,locale='zh-CN')
        imgs={}
        consumed=[]
        def get(route):
            url=route.request.url
            if '/terrain/' in url:
                key=url.split('/')[-1]
                consumed.append(key)
                if key not in imgs:return route.abort()
                return route.fulfill(body=imgs.pop(key),content_type='image/png',headers={'Cache-Control':'no-store'})
            handler(route)
        p.route('**/*',get)
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.set_default_timeout(6000)
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev("""()=>{
         window.viewports=[];window.stopped=0;
         Field.streets=()=>{};Field.observations=()=>{};Field.releaseTerrain=()=>stopped++;
         Field.mapRequest=(op,q,id)=>{if(op==='viewport')viewports.push({id,q:JSON.parse(q)})};
         window.sendFrame=(d,id=viewports[viewports.length-1].id)=>receive('mapReq'+id,JSON.stringify(d));
         patch({autoLayer:'roadmap'});Atlas.enter();
        }""")
        def until(predicate,arg=None):
            for _ in range(100):
                if ev(predicate,arg):return
                p.wait_for_timeout(45)
            raise AssertionError((predicate,ev('viewports')))
        def send(i):
            until(f'viewports.length>={i}')
            b64=ev("""()=>{
             const c=document.createElement('canvas'),s=viewports[viewports.length-1].q;
             c.width=s.width;c.height=s.height;return c.toDataURL().split(',')[1];
            }""")
            key=str(i)*32
            imgs[key]=base64.b64decode(b64)
            ev("k=>sendFrame({result:{image:'terrain/'+k,scale:1}})",key)
            until("k=>document.querySelector('.atlas-tiles img')?.src.endsWith(k)",arg=key)
        send(1)
        def pan():
            box=p.locator('.atlas-surface').bounding_box()
            p.mouse.move(box['width']*.44,box['height']*.47)
            p.mouse.down()
            p.mouse.move(box['width']*.44-30,box['height']*.47-10,steps=4)
            p.mouse.up()
        pan()
        until('viewports.length===2')
        ev('sendFrame({error:504})')
        p.wait_for_selector('.atlas-no')
        assert '重试' in p.locator('.atlas-no').inner_text()
        assert ev("$('.atlas-tiles img') && !$('.atlas-tiles').hidden")
        ev("Atlas.act('retryTiles')")
        send(3)
        assert len(consumed)==2,consumed
        pan()
        until("viewports.length===4")
        ev('sendFrame({error:403})')
        until("!$('.atlas-tiles img')")
        ev("Atlas.act('retryTiles')")
        ev("sendFrame({result:{image:'terrain/../assets'}})")
        until("$('.atlas-no').textContent.includes('图像异常')")
        assert len(consumed)==2
        ev('back()')
        until("stopped>0")
        print(w,'frame, drag, timeout kept aligned pixels, retry, revocation and exit passed',flush=True)
        p.close()
    browser.close()
