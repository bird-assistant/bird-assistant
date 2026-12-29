"""Exercise explicit reminder opt-in. No system notification is actually posted."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets,mock,handler
from field_samples import account,seed
from observations import bridge
out=assets.parent/'reminders'
out.mkdir(exist_ok=True)
setup="""()=>{
 const old=Field.social;
 window.mode='off';window.attempts=0;window.support=false;window.granted=false;window.remember=true;
 Field.savedLogin=()=>remember;
 Field.reminderState=()=>mode;
 Field.social=(op,q,t)=>{
  if(op!=='unreadStamp')return old(op,q,t);
  setTimeout(()=>receive('account'+t,JSON.stringify(support?{result:{latest:'2026-12-28T09:30:41.000000+00:00'}}:{error:404})),60);
 };
 Field.setReminder=(owner,on,latest)=>{
  if(on&&(!latest||!owner))throw Error('incomplete request');
  attempts++;mode=on&&granted?'on':'off';
  setTimeout(()=>receive('reminders',on&&!granted?'blocked':mode),50);
 };
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.set_default_timeout(8000)
        errors=[]
        p.on('pageerror',lambda x:errors.append(x))
        p.add_init_script(mock);p.route('**/*',handler)
        p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(seed);ev(account);ev(bridge);ev(setup)
        if dark:ev('patch({dark:true});render()')
        def tap(k):p.locator('[data-act="'+k+'"]:visible').last.tap()
        def shot(name):
            p.wait_for_timeout(330)
            assert ev("""[...document.querySelectorAll('.sheet')].every(e=>e.scrollWidth<=e.clientWidth+1)""")
            p.screenshot(path=out/f'{w}-{name}.png')
        def enable():p.locator('#message-alerts [data-save]').tap()
        tap('user');tap('so:account');p.fill('#loginID','bird@example.org');p.fill('#loginPass','Synthetic123');tap('so:pair')
        p.wait_for_selector('.linked-profile')
        tap('so:account');tap('ac:alerts');shot('entry')
        assert ev('attempts===0')
        enable();p.wait_for_selector('text=当前服务尚未开放');assert ev('attempts===0')
        ev('support=true');enable();p.wait_for_selector('text=系统未允许通知');shot('denied')
        ev('granted=true');enable();p.wait_for_selector('#message-alerts',state='detached')
        assert ev("mode==='on'&&attempts===2")
        tap('so:account');tap('ac:alerts');p.wait_for_selector('text=关闭提醒')
        enable();p.wait_for_selector('#message-alerts',state='detached')
        assert ev("mode==='off'&&attempts===3")
        ev('remember=false');tap('so:account');tap('ac:alerts')
        assert not p.locator('#message-alerts [data-save]').count()
        assert not errors,errors
        print(w,'consent, older service, denied, enable, disable, no remembered account passed',flush=True)
        p.close()
    b.close()
