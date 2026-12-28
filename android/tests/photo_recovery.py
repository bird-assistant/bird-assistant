"""A broken middle image must leave its original slot, actions and credit intact."""
from media_geometry import assets, mock, out, sample, setup, serve
from playwright.sync_api import sync_playwright
from collections import Counter
import os

def verify(browser,w,h):
    p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.add_init_script(mock)
    p.set_default_timeout(7500)
    attempts=Counter()
    def interrupt(route):
        u=route.request.url
        if u.endswith('/photos/1') or u.endswith('/photos/4'):
            attempts[u]+=1
            if attempts[u]==1:
                route.fulfill(status=503,body='')
                return
        serve(route)
    p.route('**/*',interrupt)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(sample)
    if w==320:ev('patch({dark:true})')
    ev(setup)
    def tap(act):
        p.locator('[data-act="'+act+'"]:visible').last.tap()
    def retry(selector):
        error=p.locator(selector+'.image-failed')
        error.wait_for(state='visible')
        assert '重试' in error.get_attribute('aria-label')
        error.tap()
        error.wait_for(state='detached')
        item=p.locator(selector)
        assert item.evaluate("el=>!el.hasAttribute('aria-busy')&&el.querySelector('img').naturalWidth>0")
        assert not errors,errors
    ev("showFeed(4)")
    selector='[data-act="attachment:0,1"]'
    retry(selector)
    assert not p.locator('.story').count()
    assert p.locator('.preview-grid button').count()==4
    attempts.clear()
    tap('attachment:0,0')
    p.wait_for_selector('.album-strip')
    tap('pc:next')
    p.wait_for_timeout(560)
    retry('.album-page:nth-child(2) .flip-target')
    assert ev("strip().index===1&&Math.max(...delta())<1.5"),ev('delta()')
    attempts.clear()
    ev("guideView()")
    p.wait_for_selector('.guide-film')
    tap('pc:next')
    p.wait_for_timeout(455)
    bad='.guide-film>div:nth-child(2) button'
    p.wait_for_selector(bad+'.image-failed')
    p.screenshot(path=out/(str(w)+'-retry.png'))
    assert p.locator('.guide-film img').count()==2
    assert '羽迹' in p.locator('.photo-by:visible').inner_text()
    retry(bad)
    assert ev("strip().index===1&&Math.max(...delta())<1.5"),ev('delta()')
    p.locator(bad).tap()
    assert '2 / 2' in p.locator('.photo-view').inner_text()
    assert not errors,errors
    print(w,'recovered feed, flip surface, guide credit and fullscreen index')
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for spec in [(360,644),(320,568),(812,375)]:
        verify(b,*spec)
    b.close()
