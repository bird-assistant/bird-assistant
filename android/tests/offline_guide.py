"""Check that the real local bird index, references and comparisons work without a server."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out = assets.parent / 'guide'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    for width, height in [(393,852),(320,568),(812,375)]:
        p = browser.new_page(viewport=dict(width=width,height=height),is_mobile=True,has_touch=True,locale='zh-CN')
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.add_init_script(mock)
        p.route('**/*', handler)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        def tap(key):
            p.locator('[data-act="'+key+'"]').first.tap()
        def shot(key):
            p.wait_for_timeout(250)
            assert not errors, errors
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1 && !online')
            p.screenshot(path=out / f'{width}-{key}.png')
        def wait_image(selector):
            image = p.locator(selector).first
            image.wait_for(state='attached')
            image.evaluate('(img) => img.decode()')
            assert image.evaluate('(img) => img.naturalWidth > 0')
        tap('guide')
        shot('catalogue')
        p.locator('.gl-family').first.tap();shot('family')
        assert p.locator('.gl-species').count()>0
        p.fill('#search','苍鹭')
        tap('bird:567')
        wait_image('.scene')
        shot('heron')
        assert '441 mm' in p.inner_text('.guide-facts')
        assert 'AVONET' in p.inner_text('.guide-source')
        p.locator('.guide-credit summary').tap()
        wait_image('.guide-credit img')
        assert 'CC0' in p.inner_text('.guide-credit')
        p.locator('.guide-credit').scroll_into_view_if_needed()
        shot('credit')
        tap('lib:compare')
        p.fill('#compareFind','鸳鸯')
        tap('addBird:166')
        assert p.locator('.compare-card').count()==2
        assert '翼长' in p.inner_text('.match-rows') and '441 mm' in p.inner_text('.match-rows')
        assert 'AVONET' in p.inner_text('.guide-source')
        shot('traits')
        print(width,'passed offline photo, source, search and traits',flush=True)
        p.close()
    browser.close()
