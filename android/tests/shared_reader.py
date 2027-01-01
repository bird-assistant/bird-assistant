"""Full-page fit, intentional zoom, horizontal turns and cancellation on touch."""
from playwright.sync_api import sync_playwright
from fixtures import mock,handler,assets
import os

out=assets.parent/'shared-reader'
out.mkdir(exist_ok=True)
def serve(route):
    if '/photos/' in route.request.url:
        # Wide and tall intrinsic aspect ratios backed by real packaged assets.
        name='mandarin-water.jpg' if route.request.url.endswith('/1') else 'art-ginkgo-vellum-portrait.jpg'
        route.fulfill(path=assets/name,content_type='image/jpeg')
    else:handler(route)

def run(p,w,h):
    errors=[]
    p.route('**/*',serve);p.add_init_script(mock)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate
    ev("""()=>{
     const id='post_'+'a'.repeat(32);netPage=id;
     network[id]={title:'湖畔手记',id,gallery:[0,1,2].map(i=>({kind:'journal',image:'/api/v1/community/publications/'+id+'/photos/'+i}))};
     SharedPages.act('view');
    }""")
    def tap(k):p.locator('[data-act="leaf:'+k+'"]').tap()
    def swipe(dx,dy=0,cancel=False):
        ev("""([dx,dy,cancel])=>{
            const b=document.querySelector('.leaf-preview'),r=b.getBoundingClientRect();
            const x=r.left+r.width/2,y=r.top+r.height/2;
            function fire(type,a,c){
              const e=new Touch({identifier:1,target:b,clientX:x+a,clientY:y+c});
              b.dispatchEvent(new TouchEvent(type,{bubbles:true,touches:type==='touchend'?[]:[e],changedTouches:[e]}));
            }
            fire('touchstart',0,0);fire('touchmove',dx,dy);
            if(cancel)fire('touchcancel',dx,dy);
            fire('touchend',dx,dy);
        }""",[dx,dy,cancel])
    def check(i):
        p.wait_for_selector(".leaving-paper",state="detached")
        p.wait_for_timeout(100)
        assert not errors,errors
        assert ev("""()=>{const el=document.querySelector('.leaf-preview'),r=el.getBoundingClientRect();
            return el.querySelector('img').naturalWidth && el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1&&
            r.top>=0&&r.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth+1}"""),(w,h)
        assert p.locator('.page-turn span').inner_text()==f'{i} / 3'
        return ev("()=>{const b=document.querySelector('.page-turn span').getBoundingClientRect();return b.left+b.width/2}")
    x=check(1);swipe(-100,3,True);swipe(-85,75);check(1)
    tap('zoom');swipe(-100);assert p.locator('.page-turn span').inner_text()=='1 / 3'
    assert ev("$('.leaf-preview').scrollLeft>0")
    tap('zoom');swipe(-100)
    assert abs(check(2)-x)<1
    p.screenshot(path=out/f'{w}-two.png')
    tap('next');assert abs(check(3)-x)<1
    swipe(110);check(2);tap('prev');check(1)
    print(w,h,'fit, aligned counter, zoom, cancel and turns passed')

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(320,568),(393,852),(673,791),(812,375),(640,320)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        run(p,w,h);p.close()
    b.close()
