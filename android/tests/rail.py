"""0.5.32 UI and state regression. Synthetic records, images, account and native events."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock, assets
from field_samples import seed, account
out=assets.parent/'rail'
out.mkdir(exist_ok=True)
def check(b,w,h,dark):
    p=b.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,locale="zh-CN",reduced_motion="reduce")
    errors=[]
    p.on("pageerror",lambda e:errors.append(e.stack))
    p.set_default_timeout(4000)
    p.add_init_script(mock)
    p.route("**/*",handler)
    p.goto("https://appassets.androidplatform.net/index.html")
    p.wait_for_selector(".hero")
    ev=p.evaluate
    def tap(key):
        assert not errors,errors
        p.locator('[data-act="'+key+'"]:visible').last.click()
    def shot(name):
        p.wait_for_timeout(130)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert not errors,errors
        assert ev("document.documentElement.scrollWidth<=innerWidth+1&&(!$('.sheet')||$('.sheet').scrollWidth<=$('.sheet').clientWidth+1)"),(w,name)
    ev(seed);ev(account)
    ev("""d=>{patch({dark:d,records:[{...fresh(),name:'翠鸟',date:'2026-12-28',photo:'common-kingfisher.jpg',width:1200,height:800,id:'r1'},
           {...fresh(),name:'鸳鸯',date:'2026-11-12',photo:'mandarin-water.jpg',width:900,height:650,id:'r2'},
           {...fresh(),name:'白鹭',date:'2026-12-21',id:'r3'},{...fresh(),name:'待辨认',date:'',id:'r4'}]});go('user',true)}""",dark)
    shot('profile');tap('rail:ride');shot('trip')
    assert p.locator('.rail-stops button').count()==2
    p.select_option('.rail-month select','2026-11')
    assert p.locator('.rail-stops button').count()==1
    tap('rail:day,2026-11-12')
    assert ev("page==='calendar'")
    ev("go('user',true)")
    tap('rail:ride');tap('rail:print');p.wait_for_selector('.rail-print img');shot('stub')
    assert ev("$('.rail-print img').naturalWidth===1440")
    ev("window.sent=[];Field.send=(s,f)=>sent.push([s.length,f]);void 0")
    tap('rail:save');tap('rail:share')
    assert ev("sent.length===2&&sent[0][0]>2500&&!sent[0][1]&&sent[1][1]")
    tap('rail:ride');tap('rail:book,2026-12')
    assert ev("$('#bookTitle').value.includes('2026-12')")
    tap('close')
    ev("patch({records:[]});go('user',true)")
    tap('rail:ride');tap('rail:start')
    assert ev("page==='focus'")
    p.close()
    print(w,'observation ticket, stations, journal selection and souvenir passed',flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:check(b,*size)
    b.close()
