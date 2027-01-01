"""A failed local read or catalogue must not open a writable blank archive."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler,mock,assets


def check(browser):
    for case in ('read','shape','guide','null','array','old'):
        page=browser.new_page(viewport=dict(width=320,height=568),is_mobile=True,locale='zh-CN')
        page.set_default_timeout(4400)
        errors=[]
        page.on('pageerror',lambda e:errors.append(e.stack))
        def serve(route):
            if case=='guide' and not ready and route.request.url.endswith('/birds.json'):
                route.fulfill(status=500,body='unavailable')
            else:
                handler(route)
        ready=False
        page.route('**/*',serve)
        page.add_init_script(mock)
        page.add_init_script("""()=>{
            if(localStorage.reopen==='ok')return;
            localStorage.writes='0';
            Field.save=()=>{localStorage.writes=String(+localStorage.writes+1);return true};
            const store={read:'!',shape:'{"books":[]}',null:'null',array:'[]',
                guide:'{"records":[],"dark":true}',old:'{"records":[],"cover":1}'}[CASE];
            Field.load=()=>store;
        }""".replace('CASE',repr(case)).replace('()=>{','(()=>{',1)+' )()')
        page.goto('https://appassets.androidplatform.net/index.html')
        if case=='old':
            page.wait_for_selector('.hero')
            assert page.evaluate("data.coverMode==='fixed'&&openedStore")
        else:
            page.wait_for_selector('#open-again')
            assert page.locator('nav').is_hidden()
            assert ('图鉴' if case=='guide' else '记录') in page.locator('.launch').inner_text()
            assert page.evaluate("!openedStore&&!write(blank())&&localStorage.writes==='0'")
            if case=='guide':
                out=assets.parent/'launch'
                out.mkdir(exist_ok=True)
                page.screenshot(path=out/'error.png')
            ready=True
            page.evaluate("localStorage.reopen='ok'")
            page.click('#open-again')
            page.wait_for_selector('.hero')
            assert page.evaluate("openedStore&&data.records.length===0")
        assert not errors,errors
        page.close()


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    check(b)
    b.close()
    print('Blocked writes after bad reads, guide errors and invalid JSON, recovered and opened an older record store')
