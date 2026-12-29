"""Touch the photo itself, keep the decoded frame through network updates and test every installed bird cover."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

out=assets.parent/'cover-library'
out.mkdir(exist_ok=True)
setup=mock+"""
const schedule=window.setTimeout;
window.setTimeout=(fn,ms,...args)=>{
 if(ms===90000){window.tick=fn;return -1;}
 return schedule(fn,ms,...args);
};
window.reqs=[];
Field.fieldRead=(op,args,key)=>{
 const {id}=JSON.parse(args);
 reqs.push([op,id]);
 if(op==='bird')window.finish=()=>receive('mapReq'+key,JSON.stringify({result:{id,name:BirdIndex.find(id).name,
   guide:{photos:[{id:'one',credit:'示例摄者'},{id:'two',credit:'样本资料'}]}}}));
};
"""
def serve(route):
    url=route.request.url
    if '/photos/' in url:
        route.fulfill(path=assets/('guide-943e36ca.jpg' if url.endswith('one') else 'common-kingfisher.jpg'),content_type='image/jpeg')
    else: handler(route)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
    for w,h in [(320,568),(393,852),(673,791),(812,375)]:
        errors=[]
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.set_default_timeout(14000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',serve)
        p.add_init_script(setup)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        def shot(k):
            p.wait_for_timeout(300)
            p.screenshot(path=out/(str(w)+'-'+k+'.png'))
        def tap(sel):
            p.locator(sel).first.tap()
        def act(k):
            tap('[data-act="'+k+'"]')
        shot('home')
        tap('.hero .cover')
        p.wait_for_selector('.guide-film')
        assert ev("reqs.length===0&&FieldPages.current().b.i===166")
        assert p.locator('.guide-film img').count()==2
        assert 'Didgeman' in p.locator('.photo-by:visible').inner_text()
        shot('local')
        ev('window.before=document.querySelector(".guide-film img");tick()')
        assert ev('HomeCover.current().name==="鸳鸯"')
        act('fp:connect')
        act('fp:online')
        p.wait_for_function('()=>window.finish')
        assert ev("reqs[0][1]===birds[166][4].id")
        ev("finish()")
        p.wait_for_function("()=>document.querySelectorAll('.guide-film img').length===4")
        assert ev('document.querySelector(".guide-film img")===before')
        shot('guide')
        ev("PhotoLayout.goTo(document.querySelector('.guide-film'),2,true)")
        assert '示例摄者' in p.locator('.photo-by:visible').inner_text()
        shot('extra')
        ev('FieldPages.pop(true,true)')
        tap('.hero .cover')
        assert p.locator('.guide-film img').count()==4 and ev('reqs.length===1')
        ev('FieldPages.pop(true,true);FieldPages.forgetGuides()')
        tap('.hero .cover')
        assert ev('reqs.length===2')
        ev('FieldPages.pop(true,true)')
        tap('.hero .cover')
        assert ev('reqs.length===2'), 'reopening an in-flight guide made a second request'
        ev('finish()')
        p.wait_for_function('()=>document.querySelectorAll(".guide-film img").length===4')
        ev('FieldPages.pop(true,true);tick()')
        p.wait_for_function("()=>HomeCover.current().name==='普通翠鸟'")
        act('switch')
        p.wait_for_selector('.cover-search input')
        assert p.locator('.cover-search input').bounding_box()['width']>116
        assert p.locator('.cover-grid button').count()==101
        shot('picker')
        p.fill('.cover-search input','鹭')
        assert p.locator('.cover-grid button:visible').count()>1
        shot('search')
        tap('.cover-grid button:visible')
        assert ev("data.coverMode==='fixed'&&HomeCover.current().name.includes('鹭')")
        assert not errors,errors
        if w in (320,812):
            bad=ev("""async()=>{
             const seen=new Set(),bad=[];
             data.quiet=true;
             for(let id=0;id<101;id++){
              data.cover=id;
              const c=HomeCover.current();
              if(seen.has(c.latin)||!birds[c.index][4].id)bad.push(c.name);
              seen.add(c.latin);
              const hero=document.querySelector('.hero');
              hero.outerHTML=HomeCover.html(true);
              const item=document.querySelector('.hero');
              await item.querySelector('img').decode();
              const r=s=>item.querySelector(s).getBoundingClientRect();
              if(r('h1').top<r('.eyebrow').bottom-2||r('.latin').right>r('.round').left+1||r('h1').right>r('.round').left+1||item.scrollWidth>item.clientWidth+1)bad.push([id,c.name]);
             }
             return bad;
            }""")
            assert not bad,bad
        print(w,'home gallery, remote enrichment, cover search, pin and rotation passed')
        p.close()
    browser.close()
