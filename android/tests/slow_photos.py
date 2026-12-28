"""Unresolved guide photos must not replace the visible credit or eat a reverse tap."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out=assets.parent/'slow-photos'
out.mkdir(exist_ok=True)
setup="""()=>{
 online=true;
 Field.fieldRead=null;
 const bird=BirdIndex.find('鸳鸯');
 FieldPages.bird({...bird,guide:{photos:['one','two','three'].map((id,i)=>({id,credit:'测试照片 '+(i+1)}))}});
 window.filmEl=document.querySelector('.guide-film');
}"""

def check(b,w,h):
    page=b.new_page(viewport={'width':w,'height':h},locale='zh-CN',is_mobile=True,has_touch=True)
    held={}
    errors=[]
    def serve(route):
        url=route.request.url
        if '/photos/' not in url:
            return handler(route)
        key=url.rsplit('/',1)[-1]
        if key=='one':
            return route.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
        held[key]=route
    page.set_default_timeout(14000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',serve)
    page.add_init_script(mock)
    page.goto('https://appassets.androidplatform.net/index.html')
    page.wait_for_selector('.hero')
    page.evaluate(setup)
    ev=page.evaluate
    def step(by):
        page.locator('[data-act="pc:'+by+'"]:visible').first.tap()
    page.wait_for_function("()=>filmEl.children[0].querySelector('img').naturalWidth>0")
    step("next")
    page.wait_for_timeout(410)
    assert ev("filmEl.scrollLeft===0 && filmEl.index===0 && filmEl.getAttribute('aria-busy')==='true'")
    assert '测试照片 1' in page.locator('.photo-by:visible').inner_text()
    page.screenshot(path=out/f'{w}-pending.png')
    step('prev')
    assert ev("filmEl.index===0&&!filmEl.pendingImage")
    step('next')
    step('next')
    assert ev("filmEl.pendingImage.index===2")
    held['two'].fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
    page.wait_for_timeout(170)
    assert ev("filmEl.index===0&&filmEl.pendingImage.index===2")
    held['three'].fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
    page.wait_for_function("()=>filmEl.index===2&&!filmEl.pendingImage")
    assert '测试照片 3' in page.locator('.photo-by:visible').inner_text()
    assert not errors,errors
    print(w,'pending frame, reverse, rapid skip and late completion passed',flush=True)
    page.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for size in [(320,568),(393,890),(673,791),(812,375)]:check(b,*size)
    b.close()
