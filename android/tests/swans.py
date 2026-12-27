"""Touch refresh, error retention, reduced motion and duplicate requests."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixtures import mock, assets, handler

out=assets.parent/'swans'
out.mkdir(exist_ok=True)
seed=(Path(__file__).parent/'visual.py').read_text().split('seed = """')[1].split('"""')[0]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for width,height,dark in [(393,852,False),(320,568,True),(812,375,True)]:
        p=browser.new_page(viewport=dict(width=width,height=height),has_touch=True,is_mobile=True,locale='zh-CN')
        p.set_default_timeout(8000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.add_init_script(mock)
        p.route('**/*',handler)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(seed)
        ev("dark=>{patch({dark});act('chat');act('connect')}",dark)
        p.wait_for_selector('.feed-list')
        ev("""window.n=0; Field.query=(k,o,t)=>{window.n++;window.reply=ok=>receive('net'+t,ok?JSON.stringify({...network.posts,items:network.posts.items.slice(0,2)}):'')};true""")
        c=p.context.new_cdp_session(p)
        def touch(cmd,y=0):
            c.send('Input.dispatchTouchEvent',dict(type='touch'+cmd,touchPoints=[] if not y else [dict(x=90,y=y)]))
        def shot(name):
            p.screenshot(path=out/(str(width)+'-'+name+'.png'))
        def order():
            assert ev("""() => {
              const shore=$('.forum-shore'),tabs=$('.elastic');
              return document.querySelectorAll('.forum-shore').length===1&&
                shore.nextElementSibling===tabs&&shore.getBoundingClientRect().bottom<=tabs.getBoundingClientRect().top+1&&
                (!$('.swim')||shore.contains($('.swim')));
            }""")
        order()
        shot('idle')
        touch('Start',175);touch('Move',222);touch('End')
        assert ev('!pending&&!window.n'), ev('[pending,window.n,page,netPage,scrollY]')
        touch('Start',175);touch('Move',235);touch('Move',306);touch('End')
        assert ev('!!$(".swim")'), errors
        p.wait_for_selector('.swim')
        assert ev('n===1&&pending')
        assert ('ivory' if dark else 'black') in p.locator('.bird-0 span:first-child img').get_attribute('src')
        def phase():return p.locator('.bird-0 span:first-child img').evaluate('img=>getComputedStyle(img).transform')
        a=phase()
        assert ev('''()=>{
            const f=$('.bird-0').getBoundingClientRect(),s=$('.forum-shore').getBoundingClientRect()
            return f.left>s.left+s.width*.46&&f.right<s.right&&f.top>s.top&&f.bottom<=$('.swim small').getBoundingClientRect().top+4&&
                document.querySelectorAll('.swan-lane .echo').length===3
        }''')
        def position():return p.locator('.bird-0').bounding_box()['x']
        start=position()
        order()
        shot('pull')
        p.wait_for_timeout(201)
        assert phase()!=a and position()>start
        # Capture a repeatable frame after measuring real forward motion.
        ev('''async () => {
            await Promise.all([...document.querySelectorAll('.family img')].map(img=>img.decode()));
            for (const a of document.querySelector('.family').getAnimations({subtree:true})) {
                a.pause(); a.currentTime=940;
            }
        }''')
        shot('swim')
        ev("act('reload');reply(false)")
        p.wait_for_selector('.swim',state='detached')
        order()
        assert ev('network.posts.items.length===3&&!failed&&n===1')
        ev("patch({quiet:true});act('reload')")
        assert phase()=='none'
        assert ev("getComputedStyle($('.bird-0'),'::before').animationName==='none'")
        ev("reply(true)")
        p.wait_for_selector('.swim',state='detached')
        assert ev('network.posts.items.length===2&&n===2')
        ev("patch({quiet:false});act('reload');go('home');reply(true)")
        assert ev("page==='home'&&!document.querySelector('.swim')")
        assert not errors,errors
        print('Passed refresh',width,flush=True)
        p.close()
    browser.close()
