"""Keyboard navigation, short map controls and note-editor focus in actual client code."""
import os
from playwright.sync_api import sync_playwright
import fixtures

out = fixtures.assets.parent / 'accessibility'
out.mkdir(exist_ok=True)
with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    for w,h in [(320,568),(393,852),(412,890),(812,375),(720,540)]:
        p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,locale='zh-CN')
        p.route('**/*',fixtures.handler)
        p.add_init_script(fixtures.mock)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(4200)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev("go('notes',true)")
        button=p.locator('[data-act="memo:new"]').first
        button.focus()
        p.keyboard.press('Enter')
        p.wait_for_selector('.memo-pad')
        assert ev("$('.memo-pad').getAttribute('aria-modal')==='true'")
        # Keyboard users can enter the sheet and never tab behind the scrim.
        for _ in range(17):
            p.keyboard.press('Tab')
            assert ev("$('.memo-pad').contains(document.activeElement)")
        for _ in range(10):
            p.keyboard.press('Shift+Tab')
            assert ev("$('.memo-pad').contains(document.activeElement)")
        p.fill('#memoTitle','随手记')
        p.fill('#memoBody','保留这句话')
        p.keyboard.press('Escape')
        p.wait_for_selector('.memo-pad',state='detached')
        assert ev("data.memos[0].body==='保留这句话'&&document.activeElement.dataset.act==='memo:new'")
        p.locator('.memo-card').first.tap()
        assert ev("document.activeElement.id!=='memoBody'&&document.activeElement.id!=='memoTitle'")
        ev("back();Atlas.enter()")
        p.get_by_role('button',name='找鸟',exact=True).first.wait_for()
        for action in ['geo:locate','geo:finder','geo:bookmarks']:
            el=p.locator('.atlas-tools [data-act="'+action+'"]').first
            assert el.get_attribute('aria-label'),(w,action)
            box=el.bounding_box()
            if box:
                assert min(box['width'],box['height'])>=43.9 and box['x']>=0
        ev("go('help',true)")
        p.locator('summary').first.focus()
        p.keyboard.press('Enter')
        p.wait_for_selector('details[open] button')
        p.screenshot(path=out/(str(w)+'-help.png'))
        assert not errors,errors
        print(w,'passed',flush=True)
        p.close()
    browser.close()
