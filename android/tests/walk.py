"""Tour guard rails: no implicit consent, accurate spotlight, accessible exit and return."""
import os
from fixtures import mock, assets,handler
from playwright.sync_api import sync_playwright
out=assets.parent/'walk'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(812,375,False),(673,791,True),(393,852,False),(320,568,True)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.route('**/*',handler)
        p.set_default_timeout(5000)
        p.add_init_script(mock+"""
        window.actions=[];
        for(const k of ['photo','permission','mapRequest','fix','social','query']){
            Field[k]=()=>actions.push(k);
        }
        """)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
        ev=p.evaluate
        if dark:ev('patch({dark:true});render()')
        p.click('[data-act="user"]');p.click('[data-act="lib:help"]')
        ev("actions=[];window.historyBefore=JSON.stringify(historyStack)")
        for i,n in enumerate([7,4,6,5,7,7,5,5,8]):
            p.click('[data-act="tour:'+str(i)+'"]')
            for j in range(n):
                p.wait_for_timeout(530 if (i,j)==(2,4) else 100)
                assert not errors,errors
                rect=ev("""()=>{
                  const bounds=e=>{let {x,y,width,height}=e.getBoundingClientRect();return [x,y,x+width,y+height]};
                  return [bounds($('.walk-spot')),bounds($('.walk-shade section')),root.hasAttribute('inert')];
                }""")
                (x,y,r,d),(l,t,right,bottom),lock=rect
                p.screenshot(path=out/f'{w}-{i}{j}.png')
                assert x>=0 and r>x+16 and d>y+15 and lock,(w,i,j,rect)
                assert l>=0 and t>=0 and bottom<=h+1 and right<=w+1,(w,i,j,rect)
                assert d<=t or bottom<=y or r<=l or right<=x,(w,i,j,rect)
                p.keyboard.press('Shift+Tab')
                assert ev("document.activeElement.matches('.walk-next')")
                p.click('.walk-next')
            assert ev("page==='help'&&!root.hasAttribute('inert')&&historyBefore===JSON.stringify(historyStack)")
        p.click('[data-act="tour:0"]');p.click('.walk-next');p.click('.walk-prev');ev('back()')
        assert ev("page==='help'&&!document.querySelector('.walk-shade')&&!online&&actions.length===0"),ev('actions')
        ev('back()');assert ev("page==='user'&&!nav.hidden")
        print(w,'all 54 steps passed, navigation restored, no permissions or requests',flush=True)
        p.close()
    b.close()
