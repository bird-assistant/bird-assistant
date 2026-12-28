"""Touch refresh, error retention, reduced motion and duplicate requests."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixtures import mock, assets, handler

out=assets.parent/'swans'
out.mkdir(exist_ok=True)
seed=(Path(__file__).parent/'visual.py').read_text().split('seed = """')[1].split('"""')[0]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for width,height,dark in [(393,852,False),(320,568,True),(812,375,True)]:
        p=browser.new_page(viewport=dict(width=width,height=height),has_touch=True,is_mobile=True,locale='zh-CN')
        p.set_default_timeout(8000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.add_init_script(mock)
        p.route('**/*',handler)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(seed)
        ev("dark=>{patch({dark});act('chat');act('connect')}",dark)
        p.wait_for_selector('.feed-list')
        ev("""window.n=0; Field.query=(k,o,t)=>{window.n++;window.reply=ok=>receive('net'+t,ok?JSON.stringify({...network.posts,items:network.posts.items.slice(0,2)}):'')};true""")
        c=p.context.new_cdp_session(p)
        def touch(cmd,y=0):
            c.send('Input.dispatchTouchEvent',dict(type='touch'+cmd,touchPoints=[] if not y else [dict(x=90,y=y)]))
        def shot(name):
            p.screenshot(path=out/(str(width)+'-'+name+'.png'))
        def order():
            assert ev("""() => {
              const shore=$('.forum-shore'),tabs=$('.elastic');
              return document.querySelectorAll('.forum-shore').length===1&&
                shore.nextElementSibling===tabs&&shore.getBoundingClientRect().bottom<=tabs.getBoundingClientRect().top+1&&
                (!$('.swim')||shore.contains($('.swim')));
            }""")
        order()
        shot('idle')
        touch('Start',175);touch('Move',222);touch('End')
        assert ev('!pending&&!window.n'), ev('[pending,window.n,page,netPage,scrollY]')
        touch('Start',175);touch('Move',235);touch('Move',306);touch('End')
        assert ev('!!$(".swim")'), errors
        p.wait_for_selector('.swim')
        assert ev('n===1&&pending')
        assert ('ivory' if dark else 'black') in p.locator('.bird-0 span:first-child img').get_attribute('src')
        def phase():return p.locator('.bird-0 span:first-child img').evaluate('img=>getComputedStyle(img).transform')
        # Sample both properties on the same animation frame. A busy
        # screenshot call can take longer than an entire paddle cycle.
        assert ev("""async () => {
          const family=$('.family'),lead=$('.bird-0'),image=lead.querySelector('img');
          const flight=family.getAnimations().find(a=>a.animationName==='crossLake');
          const read=()=>[flight.currentTime,lead.getBoundingClientRect().left,getComputedStyle(image).transform];
          const start=performance.now(),period=flight.effect.getTiming().duration;
          let prev=read();
          while(performance.now()-start<period*2){
            await new Promise(requestAnimationFrame);
            const now=read();
            if (Math.floor(now[0]/period)!==Math.floor(prev[0]/period)||prev[0]%period>period*.72){
              prev=now;
            }else if(now[0]>prev[0]&&now[1]>prev[1]&&now[2]!==prev[2])return true;
          }
          return false;
        }""")
        # Pin the screenshot and boundary check to the visible part of the pass.
        ev("""t => {
          for(const a of $('.family').getAnimations({subtree:true})){
            a.pause();a.currentTime=t;
          }
        }""",220)
        assert ev('''()=>{
            const f=$('.bird-0').getBoundingClientRect(),s=$('.forum-shore').getBoundingClientRect()
            return f.left>s.left+s.width*.46&&f.right<s.right&&f.top>s.top&&f.bottom<=$('.swim small').getBoundingClientRect().top+4&&
                document.querySelectorAll('.swan-lane .echo').length===3
        }''')
        order()
        shot('pull')
        # Capture a repeatable frame after measuring real forward motion.
        ev('''async () => {
            await Promise.all([...document.querySelectorAll('.family img')].map(img=>img.decode()));
            for (const a of document.querySelector('.family').getAnimations({subtree:true})) {
                a.pause(); a.currentTime=940;
            }
        }''')
        shot('swim')
        # Long network waits can span a full loop. The family must not be
        # visible during the reset, nor move back in front of the reeds.
        path=ev("""() => {
          const family=$('.family'), lane=$('.swan-lane').getBoundingClientRect();
          const flight=family.getAnimations().find(a=>a.animationName==='crossLake');
          const duration=flight.effect.getTiming().duration;
          return Array.from({length:201},(_,i)=>{
            flight.currentTime=duration*i/200;
            const lead=$('.bird-0').getBoundingClientRect();
            return [(lead.right-lane.left)/lane.width, Number(getComputedStyle(family).opacity)];
          });
        }""")
        assert .65<path[0][0]<.69 and path[0][1]>.99
        assert max(x for x,a in path if a>.99)>.91
        assert min(x for x,a in path if a>.01)>.59
        resets=[(a,b) for (x,a),(y,b) in zip(path,path[1:]) if y<x-.01]
        assert resets and all(a<.01 and b<.01 for a,b in resets),resets
        ev("act('reload');reply(false)")
        p.wait_for_selector('.swim',state='detached')
        order()
        assert ev('network.posts.items.length===3&&!failed&&n===1')
        ev("patch({quiet:true});act('reload')")
        assert phase()=='none'
        assert ev("getComputedStyle($('.bird-0'),'::before').animationName==='none'")
        ev("reply(true)")
        p.wait_for_selector('.swim',state='detached')
        assert ev('network.posts.items.length===2&&n===2')
        ev("patch({quiet:false});act('reload');go('home');reply(true)")
        assert ev("page==='home'&&!document.querySelector('.swim')")
        assert not errors,errors
        print('Passed refresh',width,flush=True)
        p.close()
    browser.close()
