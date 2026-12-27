"""Swipe reveals actions without modifying notes. Exercise the keyboard-accessible alternative too."""
import os
from playwright.sync_api import sync_playwright
import fixtures

out=fixtures.assets.parent/'notebook'
out.mkdir(exist_ok=True)
with sync_playwright() as engine:
    b=engine.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,True)]:
        p=b.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,locale='zh-CN')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(7800)
        p.route('**/*',fixtures.handler);p.add_init_script(fixtures.mock)
        p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
        ev=p.evaluate
        ev("""dark=>{
          const note={date:'2026-12-25',title:'芦苇深处的水声',body:'岸边有两只鸳鸯在休息。',rev:3,tags:'荷塘',folder:'',time:7};
          patch({dark,memos:[{...note,id:'n1'},{...note,id:'n2',time:2,title:'清晨的西岸',body:'记得带望远镜。'}]});go('notes')
        }""",dark)
        c=p.context.new_cdp_session(p)
        def swipe(cancel=False):
            card=p.locator('.memo-card').first
            card.scroll_into_view_if_needed()
            a=card.bounding_box()
            for step,x in [('Start',0),('Move',28),('Move',85),('Move',154),('Cancel' if cancel else 'End',None)]:
                c.send('Input.dispatchTouchEvent',dict(type='touch'+step,touchPoints=[] if x is None else
                    [dict(x=a['x']+a['width']-65-x,y=a['y']+a['height']/2)]))
            p.wait_for_timeout(380)
        def action(op):p.locator('.revealed [data-act^="memo:'+op+',"]').click()
        swipe(True)
        assert not p.locator('.revealed').count()
        swipe()
        assert ev("!Notebook.active()&&data.memos.length===2&&!data.memos[0].removed")
        p.wait_for_selector('.revealed .memo-rail')
        assert ev("[...document.querySelectorAll('.revealed .memo-rail button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44&&b.getBoundingClientRect().right<=innerWidth+1)")
        p.screenshot(path=out/f'{w}-actions.png')
        ev("back()");assert ev("page==='notes'&&!$('.revealed')")
        more=p.locator('.memo-more').first
        more.focus();p.keyboard.press('Enter')
        action('move');p.fill('#moveFolder','冬季水鸟')
        ev('window.fail=true')
        p.click('[data-act="memo:file,n1"]');assert ev("!data.memos[0].folder")
        ev('window.fail=false')
        p.click('[data-act="memo:file,n1"]')
        assert ev("data.memos[0].folder==='冬季水鸟'&&data.memos[0].rev===4")
        more.tap();action('recycle')
        assert ev("data.memos.find(n=>n.id==='n1').removed")
        p.click('[data-act="lib:bin"]');swipe();action('restore')
        assert ev("!data.memos.some(n=>n.removed)")
        assert not errors,errors
        p.close();print('Swipe, cancellation, Back, keyboard, folder, save failure and recovery passed',w)
    b.close()
