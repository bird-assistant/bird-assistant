"""Playwright runs the packaged UI. Only the native Android methods and two target boxes are fixtures."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

legacy = os.getenv('YUJI_LEGACY') == '1'
options = {'user_agent':'Mozilla/5.0 (Linux; Android 9; wv) AppleWebKit/537.36 Chrome/66.0.3359.158 Mobile Safari/537.36'} if legacy else {}
out=assets.parent/('layout-legacy' if legacy else 'layout')
out.mkdir(exist_ok=True)
with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    p=browser.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN',**options)
    p.set_default_timeout(7800)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on("requestfailed",lambda r: errors.append(r.url))
    p.route('**/*',handler)
    p.route('**/local/temporary.jpg',lambda r:r.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg'))
    p.add_init_script(mock+"""
    window.removed=[];
    Field.remove=s=>removed.push(s);
    Field.insert=kind=>window.picked=kind;
    Field.play=(path,video)=>window.played=[path,video];
    """)
    def click(a):
        p.locator('[data-act="'+a+'"]').first.click()
        assert not errors,errors
    def sd(a):click('sd:'+a)
    def ready():
        p.wait_for_selector('#artboard[data-ready=yes]')
        assert not errors,errors
    def shot(name):
        p.wait_for_timeout(260)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        p.screenshot(path=out/(name+'.png'))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    click('focus')
    shot('focus')
    p.evaluate("""() => {
     Field.photo=k=>{window.selection=k;receive('cancel','')};
    }""")
    click('photo:live')
    assert p.evaluate("window.selection==='live'&& !busy")
    p.evaluate("""receive("photo",JSON.stringify({photo:'mandarin-water.jpg',width:1200,height:900,ranks:[[166,188]],
        targets:[{x:.23,y:.35,w:.52,h:.58,ranks:[[166,188]]},{x:.01,y:.05,w:.11,h:.16,ranks:[[567,50]]}]}))""")
    click('target:1')
    assert p.evaluate("data.draft.target===1 && data.draft.ranks[0][0]===567")
    click('target:0')
    click('pick:166')
    p.fill('#note','不应出现在手帐中的私人笔记')
    p.fill('#place','私人地点')
    click('commit')
    p.wait_for_selector('#journal[data-ready]')
    assert p.evaluate("!('targets' in data.records[0])")
    sd('record')
    sd('create')
    ready()
    assert p.evaluate("!JSON.stringify(data.books).includes('私人')")
    shot('single')
    click('back')
    click('back')
    assert p.evaluate("page==='user' && !!document.querySelector('.grove-album')")
    click('journal')
    p.evaluate("""() => {
      const d=data.records[0];patch({records:[d,{...d,id:'y',name:'普通翠鸟',photo:'common-kingfisher.jpg'}]});render()
    }""")
    sd('new')
    sd('check.0')
    sd('check.1')
    p.fill('#bookTitle','冬日水岸')
    shot('new')
    sd('create')
    ev=p.evaluate
    ev("""() => {
      Field.social=(op,s,t)=>{
        if(op==='pair')return receive('account'+t,JSON.stringify({result:{id:'a'}}));
        if(op!=='journalAI')return;
        const body=JSON.parse(s);window.upload=body;
        const result={version:1,requestId:body.requestId,imageReceipt:body.images.map(m=>m.id),title:'荷塘午后',body:'翠鸟停在枝头，水边的鸳鸯收起了翅膀。',
         design:{style:'magazine',variant:2,lead:'p1',layout:'stack',tilt:2,prints:[
         {id:'p1',size:96,rotation:3,anchor:'end'},{id:'p0',size:84,rotation:-2,anchor:'start'}]},
         captions:[{id:'p0',text:'水中倒影'},{id:'p1',text:'枝头小憩'}]};
        window.sendReply=()=>receive('account'+t,JSON.stringify({result}));
        if(!window.pause)sendReply()
      };
    }""")
    sd('pages')
    sd('duplicate')
    ready()
    before=ev("data.books[0]")
    sd('layout')
    p.wait_for_selector('#proof[data-ready]')
    stage=p.locator('.plan-preview')
    options=p.locator('.plan-options')
    action=p.locator('[data-act="sd:plan.apply"]')
    def pinned():
        p.evaluate("() => Promise.all(document.querySelector('.plan-sheet').getAnimations().map(a=>a.finished))")
        a=stage.bounding_box()
        b=action.bounding_box()
        assert a['y']>=0 and b['y']+b['height']<=p.viewport_size['height']
        options.evaluate('n=>n.scrollTop=n.scrollHeight')
        assert stage.bounding_box()==a and action.bounding_box()==b
        options.evaluate('n=>n.scrollTop=0')
    pinned()
    sd('plan.r2')
    p.wait_for_selector('[data-act="sd:plan.apply"]:enabled')
    assert ev("$('#proof').width>$('#proof').height") and ev("data.books[0]")==before
    click('close')
    assert ev("data.books[0]")==before
    sd('layout')
    p.wait_for_selector('#proof[data-ready]')
    def visible_proof():
        face=p.locator('#proof[data-ready]')
        assert face.evaluate('n=>n.tagName')==('IMG' if legacy else 'CANVAS')
        assert face.is_visible()
        assert face.evaluate('''async n=>{
            if(n.tagName==='IMG'){
                if(!n.src)return false;
                await n.decode();
                return n.naturalWidth>0 && n.naturalHeight>0;
            }
            return n.getContext('2d').getImageData(n.width/2,n.height/2,1,1).data[3]>0;
        }'''), 'Page preview has no rendered pixels'
    visible_proof()
    sd('plan.v2')
    p.wait_for_selector('[data-act="sd:plan.apply"]:enabled')
    sd('plan.ask')
    p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','ABCD EFGH JKLM')
    click('so:pair')
    p.wait_for_selector('#planWords')
    prompt=p.locator('#planWords')
    prompt.focus()
    p.set_viewport_size({'width':393,'height':370})
    p.wait_for_selector('body.typing')
    first=prompt.bounding_box()['height']
    prompt.fill('留住水面的细节和远处的芦苇。' * 20)
    p.wait_for_function("""() => {
        const box=$('#planWords'),r=box.getBoundingClientRect();
        return r.height>65 && r.height<=101 && r.top>=0 && r.bottom<=innerHeight && box.scrollHeight>box.clientHeight;
    }""")
    assert prompt.bounding_box()['height']>first
    prompt.fill('翠鸟作主图')
    p.set_viewport_size({'width':393,'height':852})
    p.wait_for_selector('body.typing',state='detached')
    assert prompt.input_value()=='翠鸟作主图'
    p.wait_for_function("() => $('#planWords').getBoundingClientRect().height<=65")
    visible_proof()
    sd('plan.ask')
    p.wait_for_selector('#planAnswer b')
    p.wait_for_selector('[data-act="sd:plan.apply"]:enabled')
    visible_proof()
    assert ev("upload.images.length===2&&upload.images.every(x=>x.dataUrl.startsWith('data:image/jpeg;'))&&!/私人|冬日|[.]jpg|path|latitude/.test(JSON.stringify(upload,(k,v)=>k==='dataUrl'?'':v))")
    assert before==ev('data.books[0]')
    sd('plan.words')
    p.wait_for_timeout(260)
    print(ev("$('#planNote').textContent"),errors,flush=True)
    for width,height in [(320,568),(393,852),(812,375),(432,960)]:
        p.set_viewport_size(dict(width=width,height=height))
        pinned()
        shot('preview-'+str(width))
        assert ev("$('#plan').scrollWidth<=$('#plan').clientWidth+1")
    sd('plan.apply')
    ready()
    shot('after')
    book=ev("data.books[0]")
    assert book['pages'][0]==before['pages'][0] and book['title']==before['title']
    assert any(x.get('title')=='荷塘午后' for x in book['elements']), book['title']
    print([(x["src"],x["rotation"],x["w"]) for x in book["elements"] if x["type"]=="photo"])
    assert [x['rotation'] for x in book['elements'] if x['type']=='photo']==[-2,2]
    sd('undo')
    assert ev('data.books[0].pages')==before['pages']
    sd('layout')
    sd('plan.p1')
    ev('window.pause=true')
    sd('plan.ask')
    for attempt in range(120):
        if ev('upload.images.length===1'):break
        p.wait_for_timeout(50)
    assert ev('upload.images.length===1')
    click('close')
    ev("sendReply()")
    assert not p.locator('#plan').count() and ev('data.books[0].pages')==before['pages'] and not errors,errors
    browser.close()
    print('Layout passed selection, privacy, late return, preview, geometry, page isolation and undo')
