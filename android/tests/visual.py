"""Reproducible layout captures. Network and Android bridge are fixture-only."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import fixtures

baseline = os.environ.get('YUJI_BASELINE')
if baseline:
    fixtures.assets = Path(baseline).resolve()
out = Path(os.getenv('YUJI_CAPTURES', '.build/visual'))
out.mkdir(exist_ok=True, parents=True)
dims = [(360,696),(320,568),(393,852),(412,850),(673,791),(640,320),(812,375),(1024,768)]
sizes = []
errors = []

def serve(route):
    if '/publications/post_cc' in route.request.url:
        route.fulfill(path=fixtures.assets/'common-kingfisher.jpg', content_type='image/jpeg')
    else:
        fixtures.handler(route)

seed = """
() => {
 const pub = (key,title,body,publicName,count) => {
   const id='post_'+key.repeat(32);
   return {id,title,body,publicName,replyCount:count,date:'2026-12-22',
     image:'/api/v1/community/publications/'+id+'/photo'};
 };
 const post=pub('b','傍晚，在湖边遇见鸳鸯','日落前的最后一点光，落在了它的羽毛上。','湖畔观鸟人',2);
 post.camera={model:'Pura 70 Pro+',iso:160,aperture:'f/2.1',exposure:'1/640 s',privateField:'hide-secret'};
 post.replies=[{publicName:'林间',body:'水面的倒影真漂亮。',status:'approved'},
   {publicName:'南枝',replyToName:'林间',body:'今天从桥上经过，也看见了这一对。',status:'approved'},
   {body:'not-public',status:'pending'}];
 const second=pub('c','枝头的一抹蓝','等了好久，它终于停下来了。','南枝',5);
 const third=pub('d','今天北岸有点风','大家都是几点到湖边的？','听风',0);
 delete third.image;
 Field.query=(k,o,i)=>setTimeout(()=>receive('net'+i,JSON.stringify(k==='posts'?
   {items:[post,second,third]}:k===second.id?second:post)),10);
}
"""
check = """() => {
 const rect = a => {
   const e=document.querySelector(a);
   if(!e)return null;
   const r=e.getBoundingClientRect();
   return [r.x,r.y,r.width,r.height].map(x=>Math.round(x*10)/10);
 };
 const issues=[];
 for(const b of document.querySelectorAll('button:not([hidden])')){
   const r=b.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2;
   if(!r.width || b.disabled)continue;
   if(r.left<-.5||r.right>innerWidth+.5||r.width<43.5||r.height<43.5||
      (!overlay.firstChild&&y>1&&y<innerHeight-1&&!b.contains(document.elementFromPoint(x,y))
       &&!b.closest('.card')&&!b.closest('main[data-page=chat]')))
      issues.push([b.dataset.act,r.x,r.y,r.width,r.height]);
 }
 const selectors=['.kit-bar','.studio-bar','[data-act="sd:save"] span','#viewport','#artboard','#caption',
 '.tabs','.item-line','.kit-tools','.kit-dock','.card','.story','.reply','.feedTools'];
 const m={width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,
  bottom:document.documentElement.scrollHeight-innerHeight,issues};
 selectors.forEach(s=>m[s]=rect(s));
 return m;
}"""
with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    for w,h in dims:
        p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,
            locale='zh-CN',device_scale_factor=2 if w in (360,393) else 1)
        p.set_default_timeout(7000)
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.route('**/*',serve)
        p.add_init_script(fixtures.mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        p.evaluate(seed)
        if w in (412,812): p.evaluate('patch({dark:true});render()')
        ev=p.evaluate
        def press(a):p.locator('[data-act="'+a+'"]').first.click()
        def sd(a):press('sd:'+a)
        def shot(name,strict=True):
            p.evaluate('document.fonts.ready')
            p.wait_for_timeout(280 if not strict else 100)
            m=ev(check)
            m['screen']=name
            sizes.append(m)
            p.screenshot(path=out/f'{w}-{name}.png')
            if not baseline and strict:
                if m['issues'] or m['overflow']>0:errors.append((w,name,m['issues'],m['overflow']))
                if name in ('page','photo') and m['bottom']>1:
                    errors.append((w,name,'bottom',m['bottom']))
        press('journal')
        p.wait_for_selector('.front[data-ready=yes]')
        sd('at.2')
        p.wait_for_selector('.front[data-index="2"][data-ready=yes]')
        sd('copySample');sd('sample')
        p.wait_for_selector('#artboard[data-ready=yes]')
        shot('page')
        a=p.locator('#artboard').bounding_box()
        p.touchscreen.tap(a['x']+a['width']/2,a['y']+a['height']*.56)
        p.wait_for_selector('#grip')
        shot('photo')
        if not baseline:
            assert p.locator('#artboard').bounding_box()==a
            if w==360:
                target={'.kit-bar':[0,0,360,52], '.studio-bar':[0,52,360,52],
                        '#artboard':[66,116,228,304], '.kit-dock':[0,464,360,232],
                        '[data-act="sd:save"] span':[286,61,58,34]}
                for key,goal in target.items():
                    actual=sizes[-1][key]
                    assert max(abs(a-b) for a,b in zip(goal,actual))<=1,(key,goal,actual)
                assert ev('getComputedStyle(document.querySelector(".save-paper span")).backgroundColor')=='rgb(7, 89, 67)'
                assert ev('getComputedStyle(document.querySelector(".kit-dock")).backgroundColor')=='rgb(255, 255, 255)'
        if w==360:
            ev("""() => {const a=document.getElementById('artboard');
            window.paperImage=a.toDataURL('image/png');}""")
            import base64
            (out/'paper.png').write_bytes(base64.b64decode(ev("paperImage.split(',')[1]")))
        if w in (360,412,640):
            sd('adjust');shot('adjust',False);press('close')
            sd('crop');p.wait_for_selector('[data-frame=ok]:enabled');shot('crop',False);p.locator('[data-frame=cancel]').click()
            sd('zoom');shot('zoom');press('back')
        if not baseline and w in (360,412,640):
            def photo():return ev("data.books[0].elements.find(e=>e.type==='photo')")
            orig=photo()
            sd('lock.free')
            sd('dimensions.w')
            p.fill('#edgeSize','0')
            sd('resized.w')
            assert p.is_visible('#edgeSize') and photo()['w']==orig['w']
            p.fill('#edgeSize','520')
            shot('width',False)
            sd('resized.w')
            assert photo()['w']==520 and photo()['h']==orig['h'] and photo()['photoFit']=='stretch'
            sd('fit.cover')
            assert photo()['photoFit']=='cover'
            sd('lock.original')
            assert abs(photo()['w']/photo()['h']-orig['iw']/orig['ih'])<.001
            sd('dimensions.h')
            p.fill('#edgeSize','270')
            sd('resized.h')
            assert abs(photo()['h']-270)<.1
            sd('lock.current')
            sd('undo');sd('redo')
            assert photo()['ratioLock']=='current'
            sd('panel.page');sd('text')
            p.fill('#kitBody','一阵风吹过，荷叶翻了个面。')
            sd('write')
            p.wait_for_selector('#artboard[data-ready=yes]')
            layer="data.books[0].elements.slice(-1)[0]"
            size=ev(layer+".fontSize")
            sd('format.bold');sd('font.larger')
            assert ev(layer+".bodyStyle.bold") and ev(layer+".fontSize")==size+2
            sd('undo')
            assert ev(layer+".fontSize")==size
            sd('redo')
            p.wait_for_selector('#artboard[data-ready=yes]')
            shot('type')
            sd('panel.page');sd('quick.duplicate')
            assert ev("data.books[0].pages.length===2")
            sd('pages');sd('cover')
            assert ev("data.books[0].activePageId===data.books[0].coverPageId")
            sd('page.0')
            p.wait_for_selector('#artboard[data-ready=yes]')
            shot('multi')
        press('back')
        press('chat')
        shot('permission')
        press('connect')
        p.wait_for_selector('[data-act="post:0"]')
        shot('feed')
        if not baseline:
            press('feed:photos')
            assert p.locator('.card').count()==2
            shot('grid')
            press('post:1')
            p.wait_for_selector('.story')
            assert '枝头的一抹蓝' in p.locator('.story').inner_text()
            assert p.locator('.photo-info').count()==1 and '这张照片没有公开拍摄参数' in p.locator('.photo-info').text_content()
            press('back')
            p.wait_for_selector('.photos')
            press('feed:list')
        press('post:0')
        p.wait_for_selector('.reply')
        assert p.locator('.reply').count()==2 and not p.locator('text=not-public').count()
        shot('post')
        if not baseline:
            assert '回复 林间' in p.locator('.reply').last.inner_text()
            p.locator('.flip-target').click()
            assert 'Pura 70' in p.locator('.photo-info').inner_text()
            assert not p.locator('text=hide-secret').count()
            p.locator('.flip-target').scroll_into_view_if_needed();p.wait_for_timeout(500)
            shot('camera')
            assert not p.locator('.card').count()
        p.close()
    browser.close()
(out/'geometry.json').write_text(json.dumps(sizes,ensure_ascii=False,indent=1))
assert not errors,errors
print('Visual geometry and public reply filtering passed at',len(dims),'window sizes')
