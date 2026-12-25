"""Offline UI tests. Android bridge fixtures are synthetic and never packaged."""
from pathlib import Path
import os, json, mimetypes
from playwright.sync_api import sync_playwright

assets=Path(__file__).resolve().parents[1]/'.build/assets'
out=assets.parent/'previews'
out.mkdir(exist_ok=True)
def handler(route):
    url=route.request.url
    f=assets/url.split('/')[-1]
    if not f.is_file():
        route.abort()
    else: route.fulfill(path=f,content_type=mimetypes.guess_type(f.name)[0] or 'text/plain')

mock="""
window.Field={
 load:()=>localStorage.data||'{}',
 save:s=>{if(window.fail)return false;localStorage.data=s;return true;},
 start:()=>{},permission:b=>window.permission=b,
 photo:k=>{
    window.selection=k;
    if(k==='finder'||k==='system')return window.receive(window.behaviour||'cancel','');
    window.receive('photo',JSON.stringify({photo:'mandarin-water.jpg',ranks:[[166,252]]}))},
 query:(k,o,i)=>setTimeout(()=>{
 const post={id:'post_'+'a'.repeat(32),title:'<b>鸳鸯</b>',body:'湖面上的光',publicName:'匿名鸟友',replyCount:1,
  replies:[{publicName:'鸟友',body:'冬天也有！',status:'approved'},{body:'hidden',status:'pending'}]};
 const map={speciesName:'苍鹭',date:'2026-12-24',placeName:'公开示例',displayLocation:{latitude:40,longitude:116}};
 receive('net'+i,JSON.stringify(k==='map'?{items:[map]}:k==='posts'?{items:[post]}:post));
 },1),
 remove:()=>{},clearExports:()=>{},send:(x,s)=>window.sent=[x.length,s]
}
"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROME","/usr/bin/chromium"),args=["--no-sandbox","--disable-gpu","--disable-features=UseDBus","--disable-software-rasterizer","--disable-dev-shm-usage"])
    for w,h in [(320,568),(360,740),(393,852),(432,960),(720,560),(812,375)]:
        page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True)
        page.set_default_timeout(8000)
        page.route("**/*",handler)
        page.add_init_script(mock)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def shot(name):
            page.wait_for_timeout(90)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
            assert not errors,errors
            page.screenshot(path=out/f"{w}-{name}.png",full_page=False)
        def click(key):
            page.locator(f'[data-act="{key}"]').first.click()
        page.goto('https://appassets.androidplatform.net/index.html')
        page.wait_for_selector('.hero')
        def inspect_camera():
            page.wait_for_timeout(270)
            assert page.locator('[role=dialog]').is_visible()
            assert page.evaluate('''Array.from(document.querySelectorAll(".sheet button")).every(el=>{
                const rect=el.getBoundingClientRect()
                return rect.width>=44&&rect.height>=44&&rect.y>=-1&&rect.bottom<=innerHeight+1&&rect.x>=0&&rect.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1
            })''')
        shot('home')
        click('photo:camera');inspect_camera();shot('camera-menu')
        page.locator('[data-act="photo:finder"]').scroll_into_view_if_needed()
        rect=page.locator('[data-act="photo:finder"]').bounding_box()
        page.mouse.move(rect['x']+53,rect['y']+21)
        page.mouse.down();shot('camera-pressed');page.mouse.up()
        assert page.evaluate("window.selection==='finder' && !busy")
        click('photo:camera');click('photo:system')
        assert page.evaluate("window.selection==='system' && !busy")
        click('photo:camera');click('close')
        assert not page.locator('[role=dialog]').count()
        page.evaluate("window.behaviour='denied'")
        click('photo:camera');click('photo:finder')
        inspect_camera();shot('denied')
        page.locator('[role=dialog] [data-act="photo:album"]').click()
        assert page.evaluate("window.selection==='album' && !busy && page==='identify'")
        click('discard');click('drop')
        click('home')
        click('focus');shot('focus')
        click('photo:mandarin-water');shot('result')
        click('pick:166')
        page.fill('#place','水木清华')
        page.fill('#note','冬天的湖面上，还有一对鸳鸯。 <div> test')
        click('theme:1')
        shot('editor')
        page.reload();click('resume')
        assert page.input_value('#place')=='水木清华'
        page.evaluate('window.fail=true')
        page.locator('[data-act=commit]').first.click();assert page.locator('#note').is_visible()
        page.evaluate('window.fail=false')
        page.locator('[data-act=commit]').first.click();page.wait_for_selector('#journal[data-ready]')
        shot('detail');click('export')
        page.wait_for_selector('#journal[data-ready]')
        assert not page.is_checked('#includePlace') and not page.is_checked('#includeNote')
        shot('share')
        click('saveImage');assert page.evaluate('window.sent[0] > 25000 && !window.sent[1]')
        page.check('#includeNote');page.wait_for_selector('#journal[data-ready]');click('send')
        assert page.evaluate('window.sent[1]')
        click('back');click('fav');click('back');shot('journal')
        page.fill('#filter','不存在');click('reset')
        click('home');click('guide');page.fill('#search','鸳鸯');shot('search')
        assert page.locator('#results .cell').first.get_attribute('data-act')=='bird:166'
        page.fill('#search','AIX GALERICULATA')
        assert page.locator('#results .cell').first.get_attribute('data-act')=='bird:166'
        page.fill('#search','不存在')
        assert not page.locator('#results .cell').count()
        page.fill('#search','鸳鸯')
        click('bird:166');click('star');shot('species')
        click('back');click('back');click('stars');shot('stars');click('back')
        click('plan');page.fill('#where','校园');shot('plan');click('savePlan')
        click('chat');shot('opt-in');click('connect');page.wait_for_selector('.card')
        shot('feed-fixture');click('post:0');page.wait_for_selector('text=冬天也有！');shot('post-fixture')
        assert not page.locator('text=hidden').count()
        click('back');click('map');page.wait_for_selector('.graph');shot('map-fixture')
        click('back');click('user');click('dark');shot('profile')
        click('nickname');page.fill('#nick','飞羽');click('nickSave')
        click('privacy');shot('privacy');click('offline');click('back')
        click('credits');shot('credits');click('back')
        click('home');shot('dark')
        click('photo:camera');inspect_camera();shot('dark-camera');click('close')
        page.evaluate("window.behaviour='denied'")
        click('photo:camera');click('photo:finder');inspect_camera();shot('dark-denied');click('close')
        click('journal');click('only');page.locator('#items .cell').first.click()
        click('delete');click('erase')
        click('manual');page.fill('#name','苍鹭');page.fill('#note','一只')
        page.wait_for_timeout(450);page.reload();click('resume')
        assert page.input_value('#note')=='一只'
        click('discard');click('drop')
        click('user');click('privacy');click('wipe');click('doWipe')
        assert page.evaluate('JSON.parse(localStorage.data).stars.length===0')
        assert page.evaluate('JSON.parse(localStorage.data).records.length===0')
        assert not errors,errors
        print(w,h,'passed')
        page.close()
    browser.close()
