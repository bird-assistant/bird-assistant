"""Record a synthetic observation. Check the phone interactions and the edge cases in 0.5.43."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI

def check(browser,w,h,dark):
    ui=FieldUI(browser,'observation-margins',w,h,dark)
    ev,p,tap,shot=ui.ev,ui.page,ui.tap,ui.shot
    ev("""() => {
      Field.photo=action=>{window.pick=action};
      Field.walkState=()=>'';Field.saveWalk=()=>{};
      go('user',true)
    }""")
    shot('album-empty')
    tap('photo:album')
    assert ev("pick==='album'&&busy")
    ev("""() => {
     const ranks=[[892,210],[567,27],[107,2]];
     receive('photo', JSON.stringify({photo:'common-kingfisher.jpg',width:950,height:1300,ranks,
       targets:[{x:.22,y:.25,w:.54,h:.53,ranks,manual:true},{x:.93,y:0,w:.07,h:.11,ranks}]}))
    }""")
    p.wait_for_function("()=>$('.rec-stage img')?.naturalWidth>0")
    p.wait_for_timeout(230)
    shot('confirm')
    checks="""()=>{
     const f=$('.target-frame').getBoundingClientRect();
     return Array.from(document.querySelectorAll('.rec-stage .target-frame button')).every(b=>{
       const r=b.getBoundingClientRect(),n=b.querySelector('span').getBoundingClientRect();
       return n.width>0&&n.left>=f.left&&n.right<=f.right&&n.top>=f.top&&n.bottom<=f.bottom&&
         (n.bottom<=r.top||n.top>=r.bottom||n.right<=r.left||n.left>=r.right)&&
          parseFloat(getComputedStyle(b).borderTopWidth)<=1.5;
     });
    }"""
    assert ev(checks),(w,'box or number')
    size=ev("$('.rec-stage').clientHeight")
    box=p.locator('[data-act="rec:results"]').bounding_box()
    x,y=box['x']+box['width']/2,box['y']+10
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x,y+18,steps=3);p.mouse.up()
    for amount in (360,-360):
        r=p.locator('.rec-scroll').bounding_box()
        p.mouse.move(r['x']+r['width']/2,r['y']+20)
        p.mouse.wheel(0,amount)
        p.wait_for_timeout(160)
        assert ev("!$('.rec-more')&&$('.rec-stage').clientHeight")==size
    tap('rec:results')
    shot('expanded')
    assert ev("$('.rec-more') && $('[data-act=\"rec:results\"]').textContent==='收起列表'")
    assert ev(checks),(w,'expanded frame')
    if h>w:
        assert 92<=ev("$('.rec-stage').clientHeight")<size,(w,'photo collapse')
    assert ev("""()=>Array.from(document.querySelectorAll('.rec-tools button')).every(n=>{
     const r=n.getBoundingClientRect(),t=$('.rec-tools').getBoundingClientRect();
     return r.left>=t.left-1 && r.right<=t.right+1 && r.height<=49 &&
       n.scrollWidth<=n.clientWidth+1 && n.getAttribute('aria-label');
    })"""),(w,'wrapped toolbar')
    tap('target:1')
    assert ev("$('.rec-more') && $('[data-act=\"rec:results\"]').getAttribute('aria-pressed')==='true'")
    tap('target:0');tap('rec:results')
    tap('pick:892')
    p.wait_for_selector('#day')
    ev("""()=>{$('#day').value='2026-12-22';$('#sighting-time').value='10:12';
       $('#place').value='荷塘西岸'; $('#note').value='停在岸边的树枝上。';saveForm();
       $('#day').scrollIntoView({block:'center'})}""")
    shot('dates')
    assert ev("""()=>['#day','#sighting-time'].every(sel=>{
        const n=$(sel),style=getComputedStyle(n);
        return parseFloat(style.paddingRight)>=28&&style.backgroundImage.includes('svg')&&
           n.getBoundingClientRect().right<=innerWidth&&style.appearance==='none';
    })""")
    ev("window.scrollTo(0,document.body.scrollHeight)")
    shot('save')
    tap('commit')
    p.wait_for_selector('.record-photo')
    p.wait_for_timeout(280)
    assert ev("""()=>page==='record' && records().length===1 && records()[0].name==='普通翠鸟' && !data.books?.length &&
     records()[0].observedTime==='10:12' && records()[0].date==='2026-12-22' &&
     $('.record-photo').getAttribute('src')==='common-kingfisher.jpg' &&
     $('.record-photo').getBoundingClientRect().bottom<$('.log-paper').getBoundingClientRect().top""")
    shot('record')
    tap('pc:zoom')
    assert ev("$('.photo-view img').src===$('.record-photo').src")
    tap('close')
    tap('back')
    assert ev("page==='user' && !!$('.grove-album')")
    ev("$('.grove-album').scrollIntoView({block:'center'})")
    shot('album')
    tap('lib:recordsHere')
    p.wait_for_selector('#logbook')
    ev("$('#logbook').scrollIntoView({block:'center'})")
    shot('log')
    ev("pick=null");tap('photo:album')
    assert ev("pick==='album' && busy")
    ev("receive('cancel','')")
    assert ev("records().length===1 && !busy && !data.draft")
    print(w,h,'passed')
    ui.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for w,h,dark in [(390,881,False),(320,568,False),(360,696,True),(412,915,False),(673,791,False),(812,375,True),(640,320,False)]:
        check(browser,w,h,dark)
    browser.close()
