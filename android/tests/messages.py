"""Render a local interaction study outside the APK. Run tests/visual.py first."""
import base64
import json
import os
from pathlib import Path
import re
from playwright.sync_api import sync_playwright

out=Path('.build/visual')
assets=Path('.build/assets')
html=Path('tests/messages.html').read_text(encoding='utf-8')
paths=Path('web/ui.js').read_text(encoding='utf-8')
html=html.replace('__ICONS__',json.dumps({
    k:re.search(k+":'([^']+)'",paths).group(1) for k in ('search','back','forward')
}))
for key,asset in [('PAPER',out/'paper.png'),('BRAND',assets/'yuji.png'),
                  ('DUCK',assets/'mandarin-water.jpg'),('BIRD',assets/'common-kingfisher.jpg')]:
    mime='image/jpeg' if asset.suffix=='.jpg' else 'image/png'
    html=html.replace('__'+key+'__','data:'+mime+';base64,'+base64.b64encode(asset.read_bytes()).decode())
path=out/'Yuji-0.4.4-messages.html'
path.write_text(html,encoding='utf-8')
with sync_playwright() as s:
    b=s.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'))
    for w,h,theme in [(360,696,'light'),(320,568,'light'),(412,850,'dark'),(640,320,'dark')]:
        p=b.new_page(viewport=dict(width=w,height=h),device_scale_factor=1.5,color_scheme=theme,
                     has_touch=True,is_mobile=True,offline=True)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
        p.goto(path.resolve().as_uri())
        def shot(name):
            assert p.evaluate("document.documentElement.scrollWidth===innerWidth && [...document.images].every(i=>i.complete&&i.naturalWidth)")
            p.screenshot(path=out/f'{w}-{name}.png')
        shot('inbox')
        p.get_by_text('群聊',exact=True).tap()
        assert p.locator('.row').count()==2
        p.get_by_text('全部',exact=True).tap()
        p.fill('input','林间')
        assert p.locator('.row').count()==1
        p.locator('.row').tap()
        shot('chat')
        p.fill('input','明早见')
        p.locator('.page').tap()
        shot('shared')
        p.locator('#back').tap()
        assert p.input_value('input')=='明早见'
        p.locator('footer button').tap()
        assert p.locator('.box').last.inner_text()=='明早见'
        p.locator('#back').tap()
        assert p.locator('#num').inner_text()=='3 条未读'
        assert not errors,errors
        p.close()
    b.close()
print('Offline message design study passed at four sizes')
