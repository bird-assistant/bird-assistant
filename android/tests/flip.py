"""Render the real forum gallery, including mid-turn poses and mixed-media posts."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out=assets.parent/'turn'
out.mkdir(exist_ok=True)
sample=Path(__file__).with_name('discussion.py').read_text().split('sample=r"""')[1].split('"""')[0]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(393,852),(320,568),(812,375),(720,980)]:
        page=browser.new_page(viewport={'width':w,'height':h},locale='zh-CN',has_touch=True,is_mobile=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',handler)
        page.add_init_script(mock)
        page.set_default_timeout(5000)
        page.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
        page.wait_for_selector('.hero')
        ev=page.evaluate
        ev(sample)
        ev("""()=>{
          online=true;netPage=example.id;
          example.gallery=[
           {kind:'photo',image:example.image,camera:example.camera},
           {kind:'journal',image:example.image,camera:{resolution:'2480 × 1754',model:'not-a-camera'}},
           {kind:'photo',image:example.image,camera:{}},
           {kind:'photo',image:example.image,camera:{resolution:'320 × 568'}},
           {kind:'photo',image:example.image,manualCamera:{iso:'640'}}];
          network[netPage]=example;go('post');
        }""")
        page.wait_for_timeout(320)
        assert ev("""()=>{
         const cards=[...document.querySelectorAll('.plate')];
         return cards.length===5&&cards.every(c=>c.querySelector('.round[data-act="pc:zoom"]'))&&
          cards[1].querySelector('.spec-back,.turn-label')===null&&
          cards[2].querySelector('.turn-label').textContent==='照片信息'&&
          !cards[2].textContent.includes('Sony')&&
          cards[3].querySelector('.turn-label').textContent==='照片信息'&&
          cards[4].querySelector('.spec-back').textContent.includes('640')&&
          !cards[4].textContent.includes('Sony');
        }"""),errors
        ev("""()=>{
         window.b=document.querySelector('.flip-target');
         window.pivot=b.querySelector('.pivot');b.click();pivot.flight.pause();
        }""")
        frames=ev("""()=>{
         const result=[],bounds=b.getBoundingClientRect();
         for(let i=0;i<=60;i++){
          pivot.flight.currentTime=430*i/60;
          const rect=pivot.getBoundingClientRect();
          result.push(Math.max(bounds.top-rect.top,rect.bottom-bounds.bottom,bounds.left-rect.left,rect.right-bounds.right));
         }
         return result;
        }""")
        assert max(frames)<=.51,(w,max(frames))
        for ms in [0,104,193,430]:
            ev('t=>{pivot.flight.currentTime=t}',ms)
            page.screenshot(path=out/f'{w}-{ms}.png')
        ev("pivot.flight.play()")
        page.wait_for_timeout(90)
        ev("b.click()")
        page.wait_for_timeout(130)
        ev("b.click()")
        page.wait_for_timeout(520)
        assert ev("b.getAttribute('aria-pressed')==='true'&&!pivot.flight")
        ev("data.quiet=true;b.click()")
        assert ev("!pivot.flight&&b.getAttribute('aria-pressed')==='false'")
        assert not errors,errors
        print(w,'61 poses; worst edge overflow',max(frames),'px. Metadata ownership, reversal and reduced motion passed')
        page.close()
    browser.close()
