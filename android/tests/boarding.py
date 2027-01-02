"""End-to-end WebView controls using the packaged frontend and disposable observations."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark,reduced):
    ui=FieldUI(browser,'boarding',w,h,dark,'reduce' if reduced else 'no-preference')
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    p.set_default_timeout(8500)
    ev("""()=>{
        const r=(id,date,name,photo)=>({...fresh(),id,date,name,photo,fav:true,width:1200,height:800});
        patch({records:[r('a','2026-12-28','鸳鸯','mandarin-water.jpg'),
                        {...r('b','2026-12-21','普通翠鸟','common-kingfisher.jpg'),fav:false}]});
        go('user',true);
    }""")
    tap('rail:ride')
    ev("window.platform=$('.rail-window')")
    parked="""()=>platform.fleet.length===1&&platform.fleet[0].x===0"""
    p.wait_for_function(parked)
    shot('creek')
    tap('rail:line,1')
    if not reduced:
        p.wait_for_function("()=>platform.fleet.length===2&&platform.fleet[1].x>-188")
        ev("window.entering=platform.fleet[1];window.beforeSwitch=entering.x")
        p.screenshot(path=ui.prefix/f'{w}-handover.png')
        ev("act('rail:line,2')")
        assert ev("entering.node.isConnected && entering.x>=beforeSwitch&&entering.express&&entering.leaving")
        p.wait_for_function("()=>entering.x>0")
        assert ev("entering.v>620")
    ev("""async()=>{
        const top=$('.rail-lines').getBoundingClientRect().top;
        for(const n of [0,2,1,2,0,1,0,1,2]){
            act('rail:line,'+n);
            await new Promise(requestAnimationFrame);
            const cars=platform.fleet;
            if(Math.abs($('.rail-lines').getBoundingClientRect().top-top)>2)throw Error('station moved');
            if(cars.length>5||cars.some((x,i)=>i&&cars[i-1].x-x.x<173.99))throw Error('headway');
        }
    }""")
    p.wait_for_function(parked)
    assert ev("""platform===$('.rail-window')&&platform.querySelectorAll('.rail-engine').length===1&&
              platform.querySelector('.rail-engine').dataset.line==='2'&&platform.querySelector('radialGradient')&&
              platform.querySelectorAll('.rail-bird').length===3 && $('.rail-lines button[aria-pressed=true]').textContent.includes('星野')""")
    shot('stars')
    tap('rail:line,0')
    tap('rail:book,2026-12')
    shot('create')
    p.locator('.creek-filter summary').first.click()
    shot('typeface')
    p.locator('.creek-filter summary').first.click()
    ev("$('#book-sequence').scrollIntoView({block:'center'})")
    shot('sequence')
    tap('sd:create')

    def ready():
        p.wait_for_selector('#artboard[data-ready=yes]')
    ready()
    shot('pages')
    assert ev("""()=>Array.from(document.querySelectorAll('.kit-tools button')).every(b=>{
        const r=b.getBoundingClientRect(),a=b.firstChild.getBoundingClientRect(),t=b.lastChild.getBoundingClientRect();
        return Math.abs(a.top-r.top-(r.bottom-t.bottom))<1.5 && a.height>=20;
    })""")
    orig=ev("data.books[0].pages.map(p=>p.id)")
    assert len(orig)==3,orig
    tap('sd:page.1');ready();shot('interior')
    tap('sd:removePage.0');shot('remove')
    tap('close')
    assert ev("data.books[0].pages.length===3")
    tap('sd:removePage.2');tap('sd:erasePage');ready()
    assert ev("data.books[0].activePageId") == orig[1]
    assert ev("data.books[0].pages.map(p=>p.id)") == orig[:2]
    tap('sd:undo');ready()
    assert ev("data.books[0].pages.map(p=>p.id)") == orig
    tap('sd:removePage.0');tap('sd:erasePage');ready()
    assert ev("data.books[0].coverPageId")==orig[1]
    tap('sd:undo');ready()
    tap('sd:page.2');ready()
    for i in range(5):
        tap('sd:quickPage');ready()
        assert ev("""()=>{const s=$('.kit-pages').getBoundingClientRect(),e=$('.page-ticket[aria-current]').getBoundingClientRect();
                    return e.left>=s.left-1&&e.right<=s.right+1}""")
    assert not p.locator('.page-blank').count()
    assert ev("data.books[0].pages.length===8&&$('.kit-pages').scrollLeft>0")
    shot('eight')
    tap('sd:pages');shot('manage')
    assert not p.locator('[data-act="sd:add"]').count()
    tap('close')
    for i in range(5):
        tap('sd:undo');ready()
    tap('sd:page.0');ready()
    for tool in ('paper','layout','ornament','clips','ink'):
        tap('sd:'+tool)
        p.wait_for_timeout(320)
        if tool=='layout':
            assert ev("$('.plan-close').getBoundingClientRect().bottom<=$('.plan-preview').getBoundingClientRect().top+1")
        shot(tool)
        tap('close')
    tap('sd:done');ready()
    shot('reading')
    box=p.locator('#artboard').bounding_box()
    x,y=box['x']+box['width']*.76,box['y']+.4*box['height']
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x-50,y+90);p.mouse.up()
    assert ev("!document.querySelector('[data-act=\"sd:prev\"]')")
    p.mouse.move(x,y);p.mouse.down();p.mouse.move(x-box['width']*.55,y,steps=4);p.mouse.up()
    ready()
    p.wait_for_selector('[data-act="sd:prev"]')
    if not reduced:
        p.wait_for_function("()=>!!$('.leaving-paper')&&$('.leaving-paper').getAnimations().length>0")
        ev("document.querySelectorAll('.gliding-paper>*').forEach(el=>el.getAnimations().forEach(a=>{a.pause();a.currentTime=61}))")
        p.screenshot(path=ui.prefix/f'{w}-turn.png')
        ev("document.querySelectorAll('.gliding-paper>*').forEach(el=>el.getAnimations().forEach(a=>a.play()))")
    else:
        assert not p.locator('.leaving-paper').count()
    p.wait_for_selector('.leaving-paper',state='detached')
    tap('sd:next');tap('sd:prev');tap('sd:prev');ready()
    p.wait_for_selector('.leaving-paper',state='detached')
    assert not p.locator('[data-act="sd:prev"]').count()
    assert ev("PaperKit.validJournal(data.books[0])")
    ui.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
        for size in [(393,852,False,False),(320,568,False,True),(412,882,True,False),(812,375,False,True)]:
            check(b,*size)
            print('Pass',size,flush=True)
        b.close()
