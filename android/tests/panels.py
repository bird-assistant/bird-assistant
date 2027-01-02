"""Exercise native scroll chaining, stacking and the live preview exception in the packed UI."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def run(browser,w,h,dark):
    ui=FieldUI(browser,'panels',w,h,dark)
    p,ev,tap=ui.page,ui.ev,ui.tap
    p.set_default_timeout(12000)
    touch=p.context.new_cdp_session(p)
    def swipe(x,first,last):
        for i in range(11):
            touch.send('Input.dispatchTouchEvent',dict(type='touchMove' if i else 'touchStart',
                touchPoints=[dict(x=x,y=round(first+(last-first)*i/10))]))
            p.wait_for_timeout(19)
        touch.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        p.wait_for_timeout(325)
    def wheel(y,d):
        p.mouse.move(w//2,y)
        p.mouse.wheel(0,d)
        p.wait_for_timeout(145)
    def height(selector,limit=.75):
        bounds=p.locator(selector).bounding_box()
        assert bounds and bounds['height']<=h*limit+1 and bounds['y']>=0,(w,selector,bounds)
        return bounds['height']
    def check():
        assert ev("scrollY===window.originY"),(w,ev('[scrollY,originY]'))
    ev("""()=>{go('user',true);root.style.minHeight='260vh';scrollTo(0,145)}""")
    p.wait_for_timeout(300)
    assert ev("window.originY=scrollY")>0
    sizes=[]
    for n in (0,1,3,30):
        ev("""n=>sheet('查看记录','',btn('close','返回','secondary top').repeat(n))""",n)
        p.wait_for_timeout(110)
        sizes.append(height('.sheet'))
        if n!=30:ev("closeSheet()")
    assert (100 if h<=440 else 112)<=sizes[0]<sizes[1]<=sizes[2]<=sizes[3] and sizes[1]<sizes[3],sizes
    swipe(w//2,h-65,round(h*.43))
    assert ev("$('.sheet').scrollTop>0"),'scrolling the panel should work'
    ev("$('.sheet').scrollTop=99999")
    wheel(h-80,520)
    swipe(w//2,h-72,h//2)
    assert ev("$('.sheet-dismiss').getBoundingClientRect().bottom<=innerHeight")
    ev("$('.sheet').scrollTop=0")
    swipe(w//2,round(h*.43),h-56)
    wheel(h-60,-660)
    swipe(w//2,round(h*.23),12)
    wheel(15,760)
    assert ev("$('.sheet').scrollTop===0")
    check()
    ev("""()=>{
      const parent=$('.sheet');parent.scrollTop=64;
      window.underY=parent.scrollTop;
      const field=document.createElement('textarea');parent.appendChild(field);
      Writing.pane(field,'写作建议','<p>观察记录</p>'.repeat(36));
    }""")
    p.wait_for_timeout(150)
    height('.writing')
    swipe(w//2,h-50,round(h*.51))
    assert ev("$('.writing-content').scrollTop>0")
    ev("$('.writing-content').scrollTop=999999")
    wheel(h-50,500)
    wheel(24,-400)
    assert ev("$('.sheet').scrollTop===underY")
    check()
    p.keyboard.press('Escape')
    assert ev("!$('.writing') && $('.sheet').scrollTop===underY")
    ev("closeSheet()")
    assert ev("!document.documentElement.classList.contains('panel-open')")
    check()
    wheel(h//2,90)
    assert ev("scrollY>originY"),'background stayed locked after dismiss'
    ev("scrollTo(0,0);root.style.minHeight=''")
    tap('look:open')
    ui.shot('preview')
    assert height('#look',.93)>.75*h
    ev("back()")
    tap('so:account')
    tap('so:auth,register')
    tap('so:auth,adopt')
    ui.shot('register')
    height('.account-panel.sheet')
    ev("$('.sheet').scrollTop=9999")
    ui.shot('register-end')
    assert ev("""()=>{const b=$('.sheet-dismiss').getBoundingClientRect();
        return b.bottom<=innerHeight+1 && $('.sheet-dismiss').contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));}""")
    tap('close')
    ev("go('focus',true)")
    tap('rec:range')
    ui.shot('range')
    height('.sheet')
    ev("closeSheet()")
    touch.detach()
    ui.close()
    print(w,h,'heights',sizes,'touch, wheel, nesting, restoration and live preview passed')


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for w,h,dark in [(320,568,False),(393,852,False),(412,850,True),(812,375,True),(673,791,False)]:
            run(b,w,h,dark)
        b.close()
