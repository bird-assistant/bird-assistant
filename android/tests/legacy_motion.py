"""Force a stuck first frame, as observed on the API 28 / WebView 66 emulator."""
from playwright.sync_api import sync_playwright
from fixtures import mock
import os
from media_geometry import serve, sample, setup
import sighting_motion as sightings

stalled = """
const originalAnimation = Element.prototype.animate;
window.stuck = [];
Element.prototype.animate = function (...args) {
    const a = originalAnimation.apply(this, args);
    if (args[1] && !args[1].fill) {
        a.pause();
        a.currentTime = 0;
        window.stuck.push(a);
    }
    return a;
};
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    p = browser.new_page(viewport={'width':360,'height':712}, is_mobile=True, has_touch=True,
                         user_agent='Mozilla/5.0 (Linux; Android 9; wv) Chrome/66.0.3359.158 Mobile Safari/537.36')
    p.set_default_timeout(7000)
    p.route('**/*',serve)
    p.add_init_script(mock)
    p.add_init_script(stalled)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    assert p.evaluate('legacyPaper')
    def settle():
        p.wait_for_timeout(710)
        report = p.evaluate("""()=> ({
            alpha:getComputedStyle(root).opacity,
            started:stuck.length,
            remaining:stuck.filter(a=>a.playState!=='idle' && a.effect.target.isConnected)
                           .map(a=>a.effect.target.className.toString())
        })""")
        assert report['alpha']=='1' and not report['remaining'],report
        assert not errors,errors
        print(report)
        return report['started']
    for name in ('focus','user','home','guide'):
        p.evaluate("name=>go(name)",name)
        assert settle()>0
    p.evaluate("act('gl:tab,saved')")
    settle()
    p.evaluate("FieldPages.bird(BirdIndex.find('鸳鸯'))")
    settle()
    p.evaluate("back()")
    p.evaluate(sample)
    p.evaluate(setup)
    p.evaluate('showFeed(1)')
    target=p.locator('.flip-target').first
    target.tap()
    settle()
    assert target.get_attribute('aria-pressed')=='true'
    assert p.evaluate("!document.querySelector('.turning')")
    target.tap()
    settle()
    assert target.get_attribute('aria-pressed')=='false'
    # A stalled sheet animation must release both the map and the drawer.
    p.unroute('**/*')
    p.route('**/*',sightings.serve)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    p.evaluate(sightings.setup)
    for key in ('tiles','enable'):
        p.locator(f'[data-act="geo:{key}"]:visible').first.tap()
    for _ in range(80):
        if p.evaluate("!!(last('records') && last('cells') && last('viewport'))"):
            break
        p.wait_for_timeout(60)
    else:
        raise AssertionError('map viewport missing')
    p.evaluate(sightings.populate)
    settle()
    p.evaluate("Atlas.act('expand')")
    settle()
    assert p.evaluate("getComputedStyle(document.querySelector('.atlas-dock')).transform==='none'")
    p.evaluate("Atlas.act('focus,2')")
    settle()
    assert p.evaluate("Math.abs(topDiff())<=1")
    browser.close()
