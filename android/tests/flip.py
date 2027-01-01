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
        # Follow each actual transform, unwrapping 360° across the seam.
        ev("""()=>{
         window.trace=(b,bursts)=>{
          const pivot=b.querySelector('.pivot'),bounds=b.getBoundingClientRect();
          const angle=()=>{
           const m=new DOMMatrixReadOnly(getComputedStyle(pivot).transform);
           return Math.atan2(m.m31,m.m11)*180/Math.PI;
          };
          let before=angle(),overflow=0,total=0;
          const sample=()=>{
           const next=angle(),delta=(next-before+540)%360-180;
           const r=pivot.getBoundingClientRect();
           overflow=Math.max(overflow,bounds.top-r.top,r.bottom-bounds.bottom,bounds.left-r.left,r.right-bounds.right);
           before=next;total+=delta;
           return delta;
          };
          for(const portion of bursts){
           b.click();
           const a=pivot.flight;
           a.pause();a.currentTime=0;
           if(Math.abs(sample())>.02)throw Error('angle jumped at tap');
           for(let j=1;j<=60;j++){
            a.currentTime=a.effect.getTiming().duration*portion*j/60;
            if(sample()<-.01)throw Error('turn reversed');
           }
          }
          pivot.flight.finish();
          return [total,overflow,b.getAttribute('aria-pressed')];
         };
         window.b=document.querySelector('.flip-target');
         window.pivot=b.querySelector('.pivot');
        }""")
        def check(parts,degrees,back):
            total,overflow,state=ev('parts=>trace(b,parts)',parts)
            assert abs(total-degrees)<.02 and overflow<=.51,(w,total,overflow)
            assert state==('true' if back else 'false')
            page.wait_for_function("()=>!pivot.flight&&!b.closest('.plate').classList.contains('turning')")
            assert ev("b.querySelector('.spec-back').getAttribute('aria-hidden')")!=state
        check([1],180,True)
        check([1],180,False)
        check([.27,1],360,False)
        check([.1,.08,1],180,True)
        check([.36,1],360,True)
        check([1],180,False)
        ev("b.click();pivot.flight.pause()")
        for ms in [0,104,193,430]:
            ev('t=>{pivot.flight.currentTime=t}',ms)
            page.screenshot(path=out/f'{w}-{ms}.png')
        ev("pivot.flight.play()")
        page.wait_for_timeout(90)
        ev("b.click()")
        page.wait_for_timeout(130)
        ev("b.click()")
        page.wait_for_function("()=>!pivot.flight")
        assert ev("b.getAttribute('aria-pressed')==='true'")
        ev("data.quiet=true;b.click()")
        assert ev("!pivot.flight&&b.getAttribute('aria-pressed')==='false'")
        ev("""()=>{
          data.quiet=false;example.gallery=example.gallery.slice(0,1);
          netPage='posts';network.posts={items:[example]};go('chat',true);
        }""")
        page.wait_for_selector('.feed-entry .flip-target')
        ev("window.b=document.querySelector('.feed-entry .flip-target');window.pivot=b.querySelector('.pivot')")
        check([1],180,True)
        check([1],180,False)
        check([.15,1],360,False)
        assert not errors,errors
        print(w,'feed, post, forward turns, burst taps, bounds, mixed media and reduced motion passed')
        page.close()
    browser.close()
