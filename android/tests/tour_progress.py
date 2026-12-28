"""Restart, resume, finish, replay, full walkthrough, safeguards and dismissal."""
from fixtures import mock, assets, handler
from playwright.sync_api import sync_playwright
import os

out=assets.parent/'walk'
out.mkdir(exist_ok=True)
init=mock+"""
let hits=[];
for (let k of ['photo','permission','mapRequest','fix','social','query','streets','play','save'])Field[k]=()=>hits.push(k);
Field.walkState=()=>localStorage.walk||'';
Field.saveWalk=value=>localStorage.walk=value;
"""
def review(browser,width,height,dark):
    p=browser.new_page(viewport={'width':width,'height':height},has_touch=True,is_mobile=True,locale='zh-CN')
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.route('**/*',handler)
    p.add_init_script(init)
    p.set_default_timeout(4600)
    ev=p.evaluate
    p.goto('https://appassets.androidplatform.net/index.html')
    def setup():
        p.wait_for_selector('.hero')
        ev('data.dark='+str(dark).lower()+';render();hits=[]')
    def take(label):
        p.wait_for_timeout(300);p.screenshot(path=out/f'{width}-{label}.png')
    tap=lambda key:p.locator('[data-act="'+key+'"]').first.tap()
    setup()
    take('invite')
    tap('tour:quick');p.tap('.walk-spot')
    assert ev("$('#walk-title').innerText.includes('相机')")
    p.reload();setup()
    tap('tour:quick')
    assert ev("$('#walk-title').innerText.includes('相机')")
    p.keyboard.press('Escape')
    assert ev("page==='home'&&!Walk.preview()")
    take('resume')
    tap('tour:quick')
    for i in range(4):p.tap('.walk-next')
    assert ev("!Walk.preview()&&!$('.walk-invite')&&!hits.length"),ev('hits')
    tap('user');tap('lib:help')
    take('chapters')
    tap('tour:all')
    ev("for(let i=0;i<7;i++)$('.walk-next').click();back()")
    assert ev("page==='help'&&JSON.parse(localStorage.walk).steps.all===7")
    tap('tour:all')
    assert ev("$('.walk-shade small').textContent.includes('8 / 54')")
    assert ev("""()=>{
      for(let i=7;i<54;i++){
        if(!$('.walk-spot')||$('.walk-spot').hidden)return i;
        $('.walk-next').click();
      }
      return !Walk.preview()&&page==='help'&&hits.length===0;
    }""") is True,ev('hits')
    assert ev("$('.walk-heading small').innerText.includes('9 / 9')")
    tap('tour:all')
    assert ev("$('.walk-shade small').innerText.includes('1 / 54')")
    ev('back()')
    tap('tour:quick');p.keyboard.press('ArrowRight');p.keyboard.press('ArrowLeft')
    assert ev("$('.walk-shade small').innerText.includes('1 / 5')")
    ev("back();localStorage.walk='invalid'")
    p.reload();setup()
    tap('tour:hide');p.reload();setup()
    assert ev("!$('.walk-invite')&&!Walk.preview()")
    assert not errors,errors
    p.close()
    print(width,'saved & resumed quick and complete tours, replay, dismiss, back, no external actions',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for s in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:review(b,*s)
        b.close()
