"""Exercise real preview, touch crop and canvas JPEGs with a local picker/transport fixture."""
import os, base64, io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from fixtures import mock, assets, handler

out=assets.parent/'framing'
out.mkdir(exist_ok=True)
fixture="""
window.raw={},window.n=0,window.removed=[];
window.newKey=()=>String(++n).padStart(36,'0');
Field.insert=()=>receive('insert',JSON.stringify({type:'photo',src:'local/'+newKey()+'.jpg',width:1200,height:800}));
Field.remove=key=>removed.push(key);
Field.saveFrame=(key,jpeg)=>{
 if(window.failBake)return '';
 const path=key?newKey():'local/'+newKey()+'.jpg';
 raw[path]=jpeg;return path;
};
"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    errors=[]
    p=browser.new_page(viewport=dict(width=393,height=852),has_touch=True,is_mobile=True,locale='zh-CN')
    p.set_default_timeout(7000)
    p.on('pageerror',lambda e: errors.append(str(e)))
    def serve(route):
        src=route.request.url
        if '/local/' in src or '/staged/' in src:
            route.fulfill(path=assets/'common-kingfisher.jpg',content_type='image/jpeg')
        else:handler(route)
    p.route('**/*',serve)
    p.add_init_script(mock+fixture)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def press(k):p.locator('[data-act="'+k+'"]').first.click()
    def look(k):press('look:'+k)
    def sd(k):press('sd:'+k)
    def frame(k):p.locator('[data-frame="'+k+'"]').click()
    def ready():p.wait_for_selector('[data-frame=ok]:enabled')
    def complete():
        frame('ok')
        p.wait_for_selector('#framer',state='detached')
        assert not errors,errors
    def shot(k):
        p.wait_for_timeout(140)
        assert not errors,errors
        assert ev('document.documentElement.scrollWidth<=innerWidth+1'),k
        p.screenshot(path=out/(k+'.png'))
    def begin():
        ev("""Framing.open({src:'common-kingfisher.jpg',title:'裁剪照片',ratio:1.35,
          apply:(result,spec,ratio)=>{window.result={result,spec,ratio}}})""")
        ready()
    def check():
        assert ev("""()=>{
         const tools=$('.frame-tools'),box=$('.frame-aperture').getBoundingClientRect(),board=$('.frame-stage').getBoundingClientRect()
         return tools.scrollWidth<=tools.clientWidth+1&&tools.scrollHeight<=tools.clientHeight+1&&
           box.top>=board.top-1&&box.bottom<board.bottom&&box.left>=board.left-1&&box.right<board.right+1&&
           Array.from(document.querySelectorAll('#framer button')).every(b=>{
             const r=b.getBoundingClientRect()
             return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
               b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
           })
        }"""),ev("""()=>{const e=$('.frame-tools');return [innerWidth,e.scrollWidth,e.clientWidth,e.scrollHeight,e.clientHeight]}""")
    for w,h in [(393,852),(320,568),(812,375),(640,320),(540,720),(1024,768)]:
        p.set_viewport_size(dict(width=w,height=h))
        ev('dark=>{patch({dark});render()}',w in (812,540))
        begin()
        frame('shape2');shot('crop-'+str(w));check()
        frame('mode1');frame('rim1');shot('border-'+str(w));check()
        frame('turn');check()
        assert ev('back()&&!$("#framer")')
    p.set_viewport_size(dict(width=393,height=852))
    begin()
    frame('shape2')
    c=p.context.new_cdp_session(p)
    def touch(kind,*points):
        c.send('Input.dispatchTouchEvent',dict(type='touch'+kind,
         touchPoints=[dict(x=x,y=y,id=i) for i,(x,y) in enumerate(points)]))
    touch('Start',(158,213),(218,213))
    touch('Move',(124,213),(252,213))
    touch('Move',(108,210),(262,210))
    shot('pinch')
    touch('End')
    assert 2.4<float(p.locator('#mag').input_value())<2.7
    control=p.locator('[data-frame="turn"]')
    prior=ev("$('.frame-picture img').style.transform")
    box=control.bounding_box()
    touch('Start',(box['x']+18,box['y']+18))
    p.wait_for_selector('#hint')
    touch('End')
    assert ev("$('#hint').textContent==='向右旋转'&&$('.frame-picture img').style.transform")==prior
    before=ev("$('.frame-picture img').style.transform")
    touch('Start',(156,201));touch('Move',(113,252));touch('Cancel')
    assert ev("$('.frame-picture img').style.transform")!=before and not ev("!!$('.lining')")
    frame('reset');frame('shape3');frame('mode1');frame('rim2');frame('turn')
    p.locator('#mag').fill('0.84')
    ev('window.failBake=true')
    frame('ok');p.wait_for_selector('#framer :text("处理失败")')
    ev('window.failBake=false');complete()
    assert ev('result.spec.angle===90&&result.spec.mode==="contain"&&result.spec.zoom===.84')
    def jpeg(key):
        return Image.open(io.BytesIO(base64.b64decode(ev('key=>raw[key]',key))))
    pic=jpeg(ev('result.result.path'))
    assert abs(pic.width/pic.height-4/3)<.002
    assert max(abs(a-b) for a,b in zip(pic.getpixel((3,3)),(23,62,52)))<6
    assert pic.getpixel((pic.width//2,pic.height//2))!=pic.getpixel((3,3))
    print('Passed gestures, fit, borders, turned JPEG, retry and six responsive layouts',flush=True)
    ev("act('user')");look('open');look('album,face');ready();shot('circle');frame('cancel')
    assert ev('removed.length===1&&!data.look&&!!$("#look")')
    ev("window.tile=$('.prints button')")
    for key in ['cover','face','paper','chat']:
        if key=='paper':look('tab,1')
        if key=='chat':look('tab,2')
        look('album,'+key);ready()
        p.locator('#mag').fill('1.25')
        if key=='cover':shot('banner')
        complete()
        assert ev('!data.look&&!!$("#look")')
        if key=='cover':assert ev("tile===$('.prints button')")
        if key=='face':shot('custom')
        if key=='chat':shot('chat')
    look('apply')
    assert ev('Look.files(data.look).length===8&&document.body.classList.contains("local-chat")')
    assert jpeg(ev('data.look.face')).width==jpeg(ev('data.look.face')).height
    p.reload();p.wait_for_selector('.hero')
    ev("act('user')")
    assert ev("$('.calling .plume').src.endsWith(data.look.face)&&$('.scenery').src.endsWith(data.look.cover)")
    shot('saved')
    look('open');look('crop,face');ready()
    assert ev("$('.frame-picture img').src.endsWith(data.look.originals.face)")
    frame('cancel');look('reset');look('apply')
    assert ev('data.look.face===2&&Look.files(data.look).length===4&&removed.length===4')
    print('Passed private crop, picker cancellation, deferred save, reset, reload, original retention and cleanup',flush=True)
    ev("act('manual')")
    p.fill('#note','花园里见到一只翠鸟')
    press('addRecordPhoto');ready();frame('shape1');complete()
    original=ev('data.draft.photo')
    assert original!=ev('data.draft.composition.src') and ev("$('#note').value==='花园里见到一只翠鸟'")
    shot('observation')
    press('commit')
    assert ev('data.records[0].photo!==data.records[0].sourcePhoto&&data.records[0].width===data.records[0].height')
    press('modify');press('resetRecord');press('commit')
    assert ev('data.records[0].photo')==original and ev('!data.records[0].sourcePhoto')
    ev("go('home',true)")
    ev("act('journal')");p.wait_for_selector('.leaf-card.front[data-ready=yes]')
    sd('copySample');sd('sample');p.wait_for_selector('#artboard[data-ready=yes]')
    sd('quick.layers')
    photo=ev("data.books[0].elements.find(e=>e.type==='photo')")
    sd('select.'+photo['id']);sd('crop');ready()
    frame('shape2');frame('mode1');frame('rim1');complete()
    p.wait_for_selector('#artboard[data-ready=yes]')
    new=ev("data.books[0].elements.find(e=>e.type==='photo')")
    assert new['w']<=photo['w']+.001 and new['h']<=photo['h']+.001
    assert abs(new['x']+new['w']/2-photo['x']-photo['w']/2)<.01
    assert new['w']==new['h'] and new['src']!=photo['src'] and new['src'].startswith('local/')
    sd('undo')
    assert ev("data.books[0].elements.find(e=>e.type==='photo').src")==photo['src']
    sd('redo')
    assert ev("data.books[0].elements.find(e=>e.type==='photo').src")==new['src']
    sd('panel.page');sd('paper');sd('bgcrop');ready();p.locator('#mag').fill('1.4');complete()
    assert ev("data.books[0].backgroundImage.zoom===1.4")
    print('Passed journal undo/redo and paper crop',flush=True)
    browser.close()
