"""Exercise the visible handle itself, including the strip above the title button."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(360,712),(320,568),(393,852),(673,791)]:
        page=browser.new_page(viewport={'width':w,'height':h},locale='zh-CN',has_touch=True,is_mobile=True)
        page.add_init_script(mock)
        page.route('**/*',handler)
        page.goto('https://appassets.androidplatform.net/index.html')
        page.wait_for_selector('.hero')
        page.evaluate('Atlas.enter()')
        page.wait_for_timeout(320)
        touch=page.context.new_cdp_session(page)
        dock=page.locator('.atlas-dock')
        def swipe(offset,to):
            row=page.locator('.dock-row').bounding_box()
            x=round(row['x']+row['width']/2)
            y=round(row['y']+3)
            target=page.evaluate('([x,y])=>document.elementFromPoint(x,y).className',[x,y])
            for i in range(11):
                pos={'x':x,'y':round(y+i*offset/10)}
                touch.send('Input.dispatchTouchEvent',{'type':'touchStart' if i==0 else 'touchMove','touchPoints':[pos]})
                page.wait_for_timeout(22)
            touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            page.wait_for_timeout(350)
            assert dock.get_attribute('data-open')==to,(w,x,y,target,to,dock.get_attribute('data-open'))
        swipe(-140,'2')
        swipe(85,'0')
        swipe(-120,'2')
        page.locator('.dock-row .dock-grip').tap()
        page.wait_for_timeout(310)
        assert dock.get_attribute('data-open')=='0'
        print(w,'handle up, down, up and tap passed')
        page.close()
    browser.close()
