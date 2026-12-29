"""Keep the same photo visible across target switches, online review, cancellation and guide navigation."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

out=assets.parent/'review-identify'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False)]:
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True)
        p.set_default_timeout(5500)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',handler)
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        def tap(a):
            p.locator('[data-act="'+a+'"]:visible').first.tap()
        def shot(name):
            p.wait_for_timeout(320)
            assert ev("document.documentElement.scrollWidth<=innerWidth+1")
            p.screenshot(path=out/f'{name}-{w}.png')
        ev('patch({dark:'+str(dark).lower()+'});go("focus")')
        shot('start')
        ev("""()=>{
          const ranks=[[166,228],[567,36]];
          receive('photo',JSON.stringify({photo:'mandarin-water.jpg',ranks,targets:[
           {x:.13,y:.27,w:.53,h:.55,ranks},{x:.8,y:.2,w:.11,h:.1,ranks:[[567,31]]}]}));
          window.stage=$('.rec-stage img');window.requests=[];
          online=true;SocialUI.own=()=>true;
          Field.recognizeOnline=(type,body,id)=>requests.push(id);
        }""")
        shot('review')
        ev("for(let i=0;i<20;i++)Recognition.target((i+1)%2)")
        assert ev("stage===$('.rec-stage img')&&data.draft.target===0")
        tap('rec:cloud');tap('rec:cloudGo');tap('rec:stop')
        ev("busy=true;receive('onlineRec'+requests[0],JSON.stringify({result:{state:'candidate'}}))")
        assert ev("busy&&!data.draft.onlinePhoto")
        ev('busy=false')
        tap('rec:cloud');tap('rec:cloudGo')
        ev("""receive('onlineRec'+requests[1],JSON.stringify({result:{state:'unknown',candidates:[{name:'鸳鸯'}]}}))""")
        assert ev("stage===$('.rec-stage img') && !$('.rec-cloud details').open")
        assert not p.locator('[data-act="rec:cloudPick,0"]').is_visible()
        tap('bird:166')
        assert ev("page==='bird'&&!data.draft.name")
        tap('back');tap('pick:166');tap('commit')
        assert ev("data.records[0].identification.groups[0].results[0].score===228&&!data.records[0].onlinePhoto")
        p.locator('.rec-saved summary').tap()
        assert '苍鹭' in p.inner_text('.rec-saved')
        shot('record')
        assert not errors,errors
        print(w,'unchanged stage, late replies, weak results, field guide and saved evidence passed')
        p.close()
    browser.close()
