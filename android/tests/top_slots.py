"""Visual states the normal signed-in feed may skip. All transports are synthetic."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
from fixtures import mock,handler,assets
from field_samples import seed,account

out=assets.parent/'top-slots'
out.mkdir(exist_ok=True)
states={}
def run(p,w,h,dark):
    errors=[]
    p.add_init_script(mock);p.route('**/*',handler)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(5300)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed)
    ev(account.replace('mine:{items:[publicSample]},bookmarks:{items:[{...publicSample,bookmarked:true}]}','mine:{items:[]},bookmarks:{items:[]}'))
    if dark:ev('patch({dark:true});render()')
    label=f"{w}x{h}-"+('dark' if dark else 'light')
    coords={}
    def press(key):
        assert not errors,errors
        p.locator(f'[data-act="{key}"]:visible').first.tap()
    def empty_action(key):
        # Use the CTA inside the empty state, not the duplicate in the toolbar.
        p.locator(f'main>.empty [data-act="so:{key}"]').tap()
        assert not errors,errors
    def shot(name):
        p.wait_for_timeout(295)
        if name=='journal':p.wait_for_selector('.front[data-ready=yes]')
        info=ev("""()=>{
         const logo=document.querySelector('main>header .brand img'),el=logo.parentNode;
         const title=el.querySelector('span')||el;
         const center=b=>b.getBoundingClientRect().y+b.offsetHeight/2;
         const rect=logo.getBoundingClientRect(),tx=title.getBoundingClientRect();
         const controls=[...document.querySelectorAll('main>header button')],last=controls[controls.length-1];
         const gap=document.querySelector('main>.empty');
         const tip=document.querySelector('.folio-tip');
         return {x:rect.left,y:rect.top,height:rect.height,width:rect.width,
          textX:tx.left,textCenter:center(title),font:parseFloat(getComputedStyle(title).fontSize),
          logoCenter:center(logo),tools:controls.map(center),end:last.getBoundingClientRect().right,
          room:controls[0].getBoundingClientRect().left-tx.right,
          aligned:gap?Math.max(0,...[...gap.children].filter(e=>e.matches("button")).map(e=>Math.abs(e.getBoundingClientRect().left+e.offsetWidth/2-innerWidth/2))):0,
          gap:gap&&gap.previousElementSibling?gap.getBoundingClientRect().top-gap.previousElementSibling.getBoundingClientRect().bottom:100,
          edge:document.documentElement.scrollWidth-innerWidth,
          free:tip&&tip.offsetHeight?document.querySelector('nav').getBoundingClientRect().top-tip.getBoundingClientRect().bottom:100};
        }""")
        coords[name]=info
        p.screenshot(path=out/f'{label}-{name}.png')
        assert not errors,errors
    ev("go('home',true)");shot('home')
    press('journal');shot('journal')
    press('focus');shot('focus')
    press('user');shot('user')
    press('chat');shot('consent');press('connect');p.wait_for_selector('.feed-entry');shot('latest')
    # Scroll the wide artwork underneath the sticky brand. Both side gutters
    # should be covered even though the tools stay on the normal page inset.
    ev('window.scrollTo(0,42)')
    p.wait_for_timeout(120)
    assert ev('''()=>{
      const h=document.querySelector('main>header'),box=h.getBoundingClientRect(),m=root.getBoundingClientRect();
      const bank=document.querySelector('.forum-shore').getBoundingClientRect();
      const inset=parseFloat(getComputedStyle(root).paddingLeft);
      return Math.abs(h.querySelector('.brand').getBoundingClientRect().left-box.left-inset)<1&&
       Math.abs(box.right-h.querySelector('.brand-tools').getBoundingClientRect().right-inset)<1&&
       Math.abs(box.left-m.left)<1&&Math.abs(box.right-m.right)<1&&
       Math.abs(box.width-bank.width)<1&&Math.abs(box.top)<1;
    }''')
    p.screenshot(path=out/f'{w}x{h}-{"dark" if dark else "light"}-scrolled.png')
    ev('window.scrollTo(0,0)')
    press('so:mine');shot('guest-mine')
    empty_action('account');p.wait_for_selector('#loginID')
    press('close');p.wait_for_selector('#loginID',state='detached')
    press('so:bookmarks');shot('guest-bookmarks')
    empty_action('latest');p.wait_for_selector('.feed-entry')
    press('so:inbox');press('so:auth,pair');p.fill('#pairCode','A3B4C5D6E7F8');press('so:pair')
    p.wait_for_selector('#pairCode',state='detached')
    ev("go('chat',true)");press('so:mine');p.wait_for_selector('main>.empty');shot('mine')
    empty_action('compose');p.wait_for_selector('#discussionTitle')
    press('back');p.wait_for_selector('[data-track=forum]')
    press('so:bookmarks');p.wait_for_selector('main>.empty');shot('bookmarks')
    empty_action('local');shot('local')
    empty_action('bookmarks')
    p.wait_for_selector('main>.empty [data-act="so:local"]')
    empty_action('latest');p.wait_for_selector('.feed-entry');shot('member')
    states[label]=coords
    (out/'positions.json').write_text(json.dumps(states,ensure_ascii=False))
    print(label,len(coords),flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(361,644),(320,568),(393,852),(360,696),(673,791),(812,375)]:
        for dark in (False,True):
            p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
            run(p,w,h,dark);p.close()
    # Compare painted Chinese glyphs too. DOM centres alone can be deceptive
    # when the system CJK typeface is substituted at a fractional density.
    measure=(Path(__file__).parent/'alignment.js').read_text()
    for dpr in (1,1.25,1.5,1.75,2,2.5,3):
        p=b.new_page(viewport={'width':360,'height':696},is_mobile=True,
                     device_scale_factor=dpr,locale='zh-CN')
        p.add_init_script(mock);p.route('**/*',handler)
        p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
        for h in (696,644,370):
            p.set_viewport_size({'width':360,'height':h})
            for label in ('羽迹','鸟友讨论'):
                p.evaluate("v=>document.querySelector('.brand span').textContent=v",label)
                metrics=p.evaluate(measure)
                assert metrics['paired'] and not metrics['issues'],(label,dpr,h,metrics)
        p.close()
    b.close()

for label,coords in states.items():
    for name,v in coords.items():
        for key in ('x','y','height','width','textX','textCenter','font','end'):
            assert abs(coords['home'][key]-v[key])<=.5,(label,name,key,v)
        assert v['aligned']<=1 and v['room']>=3 and v['gap']>=10 and v['edge']<=1 and v['free']>=4,(label,name,v)
        assert max(abs(v['logoCenter']-t) for t in v['tools']+[v['textCenter']])<=.75,(label,name,v)
print('Verified logo, heading and action centres, clear space and no overflow')
