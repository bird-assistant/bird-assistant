"""Check packaged CSS and JS with landscape, portrait, panoramic and mixed publications."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

sample=Path('tests/discussion.py').read_text().split('sample=r"""')[1].split('"""')[0]
out=assets.parent/'geometry'
out.mkdir(exist_ok=True)
baseline=os.getenv('RECORD_BASELINE')=='1'
sources=['mandarin-water.jpg','guide-943e36ca.jpg','common-kingfisher.jpg','summer-palace.jpg',
         'reeds.jpg','guide-f2858f9f.jpg','guide-6429024d.jpg','guide-215fea89.jpg','guide-bb5650eb.jpg']

def serve(route):
    url=route.request.url
    if '/photos/' in url:
        n=int(url.rsplit('/',1)[-1])
        route.fulfill(path=assets/sources[n%len(sources)],content_type='image/jpeg')
    else:handler(route)

setup="""()=>{
 online=true;Field.fieldRead=null;
 window.showFeed=n=>{
   example.gallery=Array.from({length:n},(_,i)=>({
     image:example.image+'s/'+i,kind:i===3?'journal':'photo',
     camera:i===1?{model:'X-T5',aperture:'2.8'}:{}
   }));
   example.clips=n===4?[{kind:'audio',duration:8,path:'/api/v1/community/media-studio/posts/'+example.id+'/items/0/media'}]:[];
   netPage='posts';network.posts={items:[example]};go('chat',true);render();
 };
 window.guideView=()=>{
   const bird=BirdIndex.find('黄腰柳莺');
   const source=birds[bird.i][4].image;
   FieldPages.bird({...bird,guide:{photos:[{...source,id:'1'},{...source,id:'4',credit:'羽迹'}]}});
 };
 window.strip=()=>document.querySelector('.guide-film')||document.querySelector('.album-strip');
 window.delta=()=> {
   const s=strip(),i=s.index,slide=s.children[i],box=slide.firstElementChild;
   const img=box.querySelector('img'),x=box.getBoundingClientRect(),b=s.getBoundingClientRect();
   const guide=s.classList.contains('guide-film');
   const cap=guide?Math.min(485,s.closest('.field-scroll').clientHeight*.43):Math.min(630,innerHeight*.61);
   const expected=Math.min(b.width*img.naturalHeight/img.naturalWidth,cap);
   return [Math.abs(x.height-expected),Math.abs(b.height-expected),Math.abs(x.width*img.naturalHeight/img.naturalWidth-x.height),
    Math.abs(x.left+x.width/2-b.left-b.width/2),parseFloat(getComputedStyle(box).borderRadius),Math.abs(img.height-x.height),Math.abs(img.width-x.width)];
 };
 showFeed(1);
}"""
def inspect(b,w,h,dark):
    errors=[]
    p=b.new_page(viewport={'width':w,'height':h},locale='zh-CN',is_mobile=True,has_touch=True)
    p.add_init_script(mock)
    p.route('**/*',serve)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(8000)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(sample)
    if dark:ev('patch({dark:true})')
    ev(setup)
    def tap(key):
        p.locator('[data-act="'+key+'"]:visible').last.tap()
    def shot(name):
        p.wait_for_timeout(320)
        assert not errors,errors
        assert ev('document.documentElement.scrollWidth<=innerWidth+1'),name
        p.screenshot(path=out/(str(w)+'-'+name+'.png'))
    def check(i):
        p.wait_for_function("""i=>strip()&&strip().index===i&&strip().children[i].querySelector('img').naturalWidth>0""",arg=i)
        p.wait_for_timeout(340)
        values=ev("delta()")
        assert max(values)<1.5,(w,i,values)
    def drag():
        session=p.context.new_cdp_session(p)
        for tick in range(9):
            session.send('Input.dispatchTouchEvent',dict(type='touchStart' if not tick else 'touchMove',
              touchPoints=[dict(x=w*(.8-.073*tick),y=h*.48)]))
            p.wait_for_timeout(17)
        session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        session.detach()
        p.wait_for_timeout(270)
    def grid(n):
        ev('showFeed('+str(n)+')')
        p.wait_for_timeout(100)
        if baseline:return
        tiles=p.locator('.preview-grid button')
        assert tiles.count()==min(n,9)
        r=tiles.first.bounding_box()
        columns=2 if n in (2,4) else 3
        assert abs(r['width']-r['height'])<1 and abs(r['width']*columns+5*(columns-1)-p.locator('.preview-grid').bounding_box()['width'])<1
    shot('feed')
    r=p.locator('.feed-entry .plate').bounding_box()
    if not baseline:assert abs(r['height']*1.5-r['width'])<1
    if not baseline:
        for n in [2,3,6,10]:grid(n)
        assert '+1' in p.locator('.preview-grid button').last.inner_text()
    grid(4)
    shot('grid')
    if baseline:tap('post:0')
    else:
        assert p.locator('.feed-entry .play-clip').count()==1
        tap('feed:photos')
        assert p.locator('.photos .card').count()==4
        assert ev('Array.from(document.querySelectorAll(".photos .card")).every(el=>Math.abs(el.offsetHeight-el.offsetWidth)<2)')
        shot('collection')
        tap('attachment:0,1')
    p.wait_for_selector('.album-strip')
    if baseline:ev("strip().scrollLeft=strip().clientWidth+10")
    else:check(1)
    shot('detail')
    if not baseline:
        assert 'X-T5' in p.locator('.album-page').nth(1).inner_text()
        p.locator('.album-page').nth(1).locator('.flip-target').tap()
        p.wait_for_timeout(500)
        shot('turn')
        check(1)
        p.locator('.album-page').nth(1).locator('.round').tap()
        shot('zoom')
        assert '2 / 4' in p.locator('.photo-view').inner_text()
        tap('pc:scale');drag()
        assert '2 / 4' in p.locator('.photo-view').inner_text()
        tap('pc:scale');drag()
        assert '3 / 4' in p.locator('.photo-view').inner_text()
        tap('close');p.wait_for_selector('.photo-view',state='detached');check(2)
        shot('landscape')
        tap('pc:next');check(3)
        assert not p.locator('.album-page').nth(3).locator('.spec-back').count()
        tap('pc:next');check(0)
        tap('pc:prev');check(3)
        p.set_viewport_size({'width':h,'height':w})
        check(3)
        p.set_viewport_size({'width':w,'height':h})
        check(3)
        # Exercise very different formats without relying on a remote server.
        for a,b in [(1750,250),(160,1250)]:
            ev("""([a,b])=>{
             const canvas=document.createElement('canvas');
             canvas.width=a;canvas.height=b;
             const img=strip().children[0].querySelector('img');
             canvas.getContext('2d').drawImage(img,0,0,a,b);
             img.src=canvas.toDataURL();
             PhotoLayout.goTo(strip(),0,true);
            }""",[a,b])
            p.wait_for_function("x=>strip().children[0].querySelector('img').naturalWidth===x",arg=a)
            p.wait_for_timeout(130)
            plate=p.locator('.album-page .plate').first
            assert plate.evaluate("""el=>{
             const r=q=>el.querySelector(q).getBoundingClientRect(),img=el.querySelector('img');
             return Math.abs(r('img').width*img.naturalHeight/img.naturalWidth-r('img').height)<2&&
              r('img').bottom<=Math.min(r('.turn-label').top,r('.round').top)+1&&r('.turn-label').right<r('.round').left;
            }"""),(a,b,w)
            plate.locator('.flip-target').tap()
            p.wait_for_timeout(490)
            assert plate.locator('.spec-scroll').evaluate('el=>el.clientHeight>56&&el.clientWidth>180')
            plate.locator('.flip-target').tap()
            p.wait_for_timeout(490)
    ev("guideView()")
    if not baseline:check(0)
    shot('guide')
    if not baseline:
        assert ev("getComputedStyle(strip().querySelector('button')).backgroundColor==='rgba(0, 0, 0, 0)'")
        p.locator('.guide-film .reply-pic').first.tap()
        tap('pc:next');tap('close');p.wait_for_selector('.photo-view',state='detached');check(1)
        shot('wide')
        assert '羽迹' in p.locator('.photo-by:visible').inner_text()
        tap('fp:tab,1')
        assert not p.locator('.guide-film:visible,.species-heading .picture-step:visible').count()
        assert ev("document.querySelector('.tiny-bird img').src.endsWith('/photos/4')")
        tap('fp:tab,0')
        check(1)
        tap('pc:prev');check(0)
        assert 'rashidchan' in p.locator('.photo-by:visible').inner_text()
    assert not errors,errors
    print(w,'baseline' if baseline else 'feed, grid, index, native ratio, flip, wrap, resize, compact tab and active source passed',flush=True)
    p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for spec in [(360,644,False),(393,852,False),(320,568,True),(812,375,True),(720,980,False)]:
            inspect(browser,*spec)
        browser.close()
