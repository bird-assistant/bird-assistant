"""Local profile, preview containment, persistence and safe fallbacks."""
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, assets, handler

out=assets.parent/'appearance'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False),(432,960,True),(673,791,False)]:
        p=browser.new_page(viewport=dict(width=w,height=h),has_touch=True,is_mobile=True,locale='zh-CN')
        p.set_default_navigation_timeout(18000)
        p.set_default_timeout(4000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.add_init_script(mock)
        def serve(route):
            if '/local/' in route.request.url:
                route.fulfill(path=assets/'common-kingfisher.jpg',content_type='image/jpeg')
            else:handler(route)
        p.route('**/*',serve)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev("""dark=>{
           patch({nick:'南枝',dark,records:['鸳鸯','普通翠鸟','白鹭','红头长尾山雀','白鹭'].map((name,id)=>({
              name,id:String(id),date:'2026-12-12',photo:id?'':'local/11111111-2222-3333-4444-555555555555.jpg'}))});
           act('user');
        }""",dark)
        def tap(k):p.locator('[data-act="look:'+k+'"]').first.click()
        def shot(k):
            p.wait_for_timeout(250)
            assert ev('document.documentElement.scrollWidth<=innerWidth+1'),(w,k)
            assert ev("""Array.from(document.querySelectorAll('#look,.look-controls,.look-options,.look-head,.look-tabs')).every(e=>e.scrollWidth<=e.clientWidth+1)"""),(w,k)
            p.screenshot(path=out/f'{w}-{k}.png')
        tap('open')
        tap('cover,1')
        shot('cover')
        y=p.locator('.look-preview').bounding_box()['y']
        tap('face,7');tap('frame,2');tap('tag,2')
        shot('avatar')
        assert abs(p.locator('.look-preview').bounding_box()['y']-y)<1
        assert ev("!data.look&&!!$('#look .calling .rim')")
        tap('tab,1');tap('tone,1');tap('spacing,1');tap('paper,4')
        shot('paper')
        assert ev("!document.body.classList.contains('with-paper')")
        tap('tab,2');tap('chat,3');shot('chat')
        ev('window.fail=true')
        tap('apply')
        assert ev("!!$('#look')&&!data.look")
        ev('window.fail=false')
        tap('apply')
        assert ev("data.look.chat===3&&data.look.tone===1&&document.body.classList.contains('close-set')")
        p.reload()
        p.wait_for_selector('.hero')
        ev("act('user')")
        assert ev("""$('.scenery').src.endsWith('common-kingfisher.jpg')&&$('.calling .plume').src.endsWith('avatar-bird-robin.jpg')&&$('.calling small').textContent.includes('4 种鸟')&&data.cover===0""")
        shot('saved')
        tap('open');tap('reset');ev("back()")
        assert ev("data.look.face===7&&!$('#look')")
        tap('open');tap('cover,p0');tap('face,p0');tap('apply')
        assert ev("$('.calling .plume').src.includes('/local/')&&$('.scenery').src.includes('/local/')")
        ev("patch({records:[],nick:'超长昵称'.repeat(15)});render()")
        assert ev("!$('.scenery').src.includes('/local/')&&!$('.calling .plume').src.includes('/local/')")
        shot('removed')
        assert not errors,errors
        if w==393:
            from pathlib import Path
            script=(Path(__file__).parent/'field.py').read_text()
            ev((Path(__file__).parent/'visual.py').read_text().split('seed = """')[1].split('"""')[0])
            ev('window.publicSample={};true')
            ev(script.split('account = """')[1].split('"""')[0])
            ev("act('chat');act('connect')")
            def press(key):p.locator('[data-act="so:'+key+'"]').first.click()
            press('inbox');p.wait_for_selector('#pairCode')
            p.fill('#pairCode','A3B4C5D6E7F8');press('pair')
            p.wait_for_selector('.avatar-entry')
            press('inbox');press('room,0');p.wait_for_selector('#compose')
            p.fill('#compose','明早见！')
            previous=ev('data.look.chat')
            tap('chat');tap('chat,2');shot('room');tap('apply')
            assert ev('data.walls[SocialUI.wallpaperKey()].chat===2')
            assert ev('data.look.chat')==previous
            assert ev('$("#compose").value==="明早见！"&&!$("#toast").textContent')
            shot('thread')
            tap('chat');tap('inherit');tap('apply')
            assert ev('!data.walls[SocialUI.wallpaperKey()]&&$("#compose").value==="明早见！"')
            assert ev('data.look.chat')==previous
            assert not errors,errors
        p.close()
        print(w,h,'ok',flush=True)
    browser.close()
