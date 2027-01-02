"""Navigation, dismissal, login callbacks and resize while a soft keyboard is visible."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets,handler,mock

out=assets.parent/'transitions'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(320,568),(393,852),(812,375)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.add_init_script(mock)
        p.route('**/*',handler)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(8000)
        p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
        p.wait_for_selector('.hero')
        ev=p.evaluate
        # Tab switches animate the destination glyph. Fading the entire root
        # makes a mounted page look like it is loading again.
        assert ev("""()=>{
         const button=nav.querySelector('[data-act="user"]');
         const icon=button.querySelector('svg');
         button.click();
         return button.isConnected&&button.matches('[aria-current="page"]')&&
          nav.querySelectorAll('[aria-current="page"]').length===1&&
          !root.getAnimations().length&&getComputedStyle(root).transform==='none'&&
          icon.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.transform));
        }""")
        p.wait_for_timeout(290)
        ev("act('so:account')")
        p.wait_for_timeout(310)
        p.fill('#loginID','sample@example.org')
        p.fill('#loginPass','test-only-password')
        p.set_viewport_size({'width':w,'height':min(370,h-120)})
        p.wait_for_timeout(480)
        r=p.locator('#loginPass').bounding_box()
        assert r['y']>=0 and r['y']+r['height']<=min(370,h-120)+1,(w,r)
        p.screenshot(path=out/f'{w}-password.png')
        assert ev("()=>{back();return !overlay.firstChild&&!document.querySelector('#loginPass')&&!document.body.classList.contains('hasSheet')}")
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(330)
        assert ev("""()=>{
         act('so:account');back();
         const old=document.querySelector('.retiring');
         return !overlay.firstChild&&old&&old.hasAttribute('inert')&&!old.querySelector('[id],[data-act]')&&
          getComputedStyle(old).pointerEvents==='none';
        }""")
        ev("act('so:account')")
        assert ev("!document.querySelector('.retiring')&&document.querySelectorAll('#loginID').length===1")
        ev("back();data.quiet=true;act('home');act('user');act('so:account');back()")
        assert ev("!document.querySelector('.retiring')&&!root.getAnimations().length&&!overlay.firstChild&&!nav.querySelector('.active svg').getAnimations().length")
        ev("data.quiet=false;render()")
        p.emulate_media(reduced_motion='reduce')
        assert ev("()=>{act('home');return !root.getAnimations().length&&!nav.querySelector('.active svg').getAnimations().length&&Motion.less()}")
        assert not errors,errors
        print(w,'navigation, inert dismissal, rapid reopen, IME bounds and both motion settings passed')
        p.close()
    b.close()
