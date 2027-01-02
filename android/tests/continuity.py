"""Local cross-screen transitions. No backend or private user data."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out=assets.parent/'continuity'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 for width,height in [(393,852),(320,568),(812,375)]:
    p=b.new_page(viewport=dict(width=width,height=height),is_mobile=True,has_touch=True,locale='zh-CN')
    p.set_default_timeout(8500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',handler);p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def tap(key):p.locator('[data-act="'+key+'"]').first.tap()
    def shot(label):
        p.wait_for_timeout(350)
        assert ev('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        p.screenshot(path=out/(str(width)+'-'+label+'.png'))
    ev("""()=>{patch({records:[{id:'o',name:'鸳鸯',photo:'mandarin-water.jpg',date:dateNow(),place:'荷塘'}]});act('user');act('lib:notes')}""")
    tap('memo:new')
    p.fill('#memoBody','芦苇旁的鸳鸯')
    p.fill('#memoFolder','荷塘')
    tap('memo:close')
    tap('memo:new');p.fill('#memoTitle','水库边');p.fill('#memoFolder','郊外');tap('memo:close')
    p.locator('.memo-folders button',has_text='荷塘').tap()
    assert p.locator('.memo-card').count()==1
    shot('folder')
    p.locator('.memo-card').tap()
    ev("""()=>{const memos=data.memos.map(n=>n.folder==='荷塘'?{...n,rev:n.rev+1,body:'新版本'}:n);patch({memos})}""")
    p.fill('#memoBody','新的笔记草稿')
    tap('memo:close')
    assert ev("data.memos.length===3&&data.memos.some(n=>n.body==='新版本')&&data.memos.some(n=>n.body==='新的笔记草稿')")
    ev("""()=>{go('home',true);act('focus');receive("photo",JSON.stringify({photo:'mandarin-water.jpg',width:1200,height:900,ranks:[[166,188],[107,21],[567,5]]}))}""")
    assert p.locator('.rec-weak summary').is_visible()
    p.locator('.rec-weak summary').click()
    tap('lib:shortlist')
    assert p.locator('.compare-card').count()==3
    assert p.locator('.compare-photo img').get_attribute('src')=='mandarin-water.jpg'
    assert p.locator('.match-score i').count()==3
    assert ev('document.documentElement.scrollWidth<=innerWidth+1')
    assert ev("$('.match-rail').scrollWidth<=$('.match-rail').clientWidth+1")
    tap('lib:full')
    assert ev("$('.compare-photo').getAttribute('aria-expanded')==='true'")
    tap('lib:full')
    shot('compare')
    tap('pick:107')
    assert ev("page==='edit'&&data.draft.latin===birds[107][1]&&data.draft.photo==='mandarin-water.jpg'")
    ev("""()=>{go('home',true);Field.storageSummary=()=>JSON.stringify({photos:8400000,clips:14200999,index:26408,exports:0});act('user');act('lib:storage')}""")
    shot('storage')
    tap('lib:recordsHere')
    assert ev("page==='journal'&&!!document.querySelector('#logbook')")
    print(width,'passed folder, conflict copy, candidate choice and storage links',flush=True)
    p.close()
 b.close()
