"""Private snapshots: confirmation, media settings, editing isolation, failure and deletion."""
import os
from playwright.sync_api import sync_playwright
from media_geometry import sample, assets, mock, handler

out=assets.parent/'post-shelf'
out.mkdir(exist_ok=True)
def serve(route):
    if '/staged/' in route.request.url or '/publications/' in route.request.url:
        route.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
    else:handler(route)
def review(browser,w,h,dark):
    p=browser.new_page(viewport={'width':w,'height':h},locale='zh-CN',has_touch=True,is_mobile=True)
    errors=[]
    p.on('pageerror',lambda ex:errors.append(str(ex)))
    p.route('**/*',serve)
    p.add_init_script(mock)
    p.set_default_timeout(8000)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=20000)
    wait=p.wait_for_selector
    wait('.hero')
    ev=p.evaluate
    ev(sample.replace("reply:{status:", "publish:{status:'pending'},reply:{status:"))
    if dark:ev("patch({dark:true})")
    ev("""()=>{Field.draftInventory=()=>JSON.stringify(Object.fromEntries(Object.keys(files).filter(id=>!dropped.includes(id)).map(id=>[id,124]))); go('chat',true)}""")
    def tap(key):
        p.locator('[data-act="'+key+'"]:visible').last.tap()
    def shot(name):
        p.wait_for_timeout(300)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert ev("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors,errors
    def login():
        tap('so:inbox');tap('so:auth,pair')
        p.fill('#pairCode','A3B4C5D6E7F8');tap('so:pair')
        wait('.avatar-entry')
    def picker():
        tap('so:drafts')
        wait('.draft-picker')
    def write(title,body):
        p.fill('#discussionTitle',title)
        p.fill('#discussionText',body)
    def match(title,body):
        assert p.input_value('#discussionTitle')==title
        assert p.input_value('#discussionText')==body
    ev("""()=>{
      window.copies=[];window.failWrite=false;
      Field.postShelf=(op,json,t)=>{
        const value=JSON.parse(json),id='1'.repeat(32);
        if(value.owner!=='bird_'+'1'.repeat(32))throw Error('wrong owner');
        if(window.failWrite)return receive('account'+t,JSON.stringify({error:413}));
        if(op==='save')copies.push(value);
        if(op==='delete')copies=[];
        const items=copies.map(p=>({id,created:1798218000000,title:p.title,count:p.images.length}));
        const result=op==='open'?copies[0]:{items,used:728623,limit:96*1048576,max:8};
        setTimeout(()=>receive('account'+t,JSON.stringify({result})),12);
      }
    }""")
    tap('connect');wait('.feed-entry');login()
    tap('so:compose');wait('#discussionText')
    first=('清华园的冬候鸟 · 湖畔的一次短暂停留','今天有两只鸳鸯。')
    write(*first)
    tap('so:attach');tap('so:pick,photo');wait('.film img')
    tap('so:byline');tap('so:specs,0')
    p.fill('#spec-device','X-T5');tap('so:saveSpecs,0')
    picker();shot('options')
    tap('so:copyPrompt');wait('.save-copy');shot('confirm')
    assert ev('!copies.length')
    tap('close');match(*first)
    picker();tap('so:copyPrompt');ev('failWrite=true');tap('so:copySave')
    assert not ev('copies.length')
    ev('failWrite=false');tap('so:copySave');p.wait_for_selector('.save-copy',state='detached')
    assert ev("""copies[0].images[0].specs.device==='X-T5'&&copies[0].signed&&
        !('preview' in copies[0])&&!ops.some(a=>a[0]==='upload')""")
    write('另一篇','这段文字要保留。')
    picker();tap('so:copyList');wait('.copy-row');shot('list')
    p.tap('.copy-row .cell');wait('#discussionText')
    p.locator('.draft-picker,.copy-list').first.wait_for(state='detached');p.wait_for_timeout(120)
    match(*first)
    assert p.inner_text('#postDraftCount')=='2'
    tap('so:specs,0');assert p.input_value('#spec-device')=='X-T5';tap('close')
    picker();tap('so:copyList');wait('.copy-row');p.tap('.copy-row .round')
    wait('.copy-confirm');shot('delete')
    assert ev('copies.length===1')
    p.tap('.copy-confirm');wait('.copy-list');assert not p.locator('.copy-row').count()
    assert ev('!copies.length')
    tap('so:drafts');tap('so:resumeDraft,1');match('另一篇','这段文字要保留。')
    assert not errors,errors
    print(w,'confirmed copy, recover, retain active, failure, private metadata, delete passed',flush=True)
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for s in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:review(b,*s)
    b.close()
