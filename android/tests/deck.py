"""Pointer and touch coverage of actual packaged UI with an isolated transfer bridge."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

legacy = os.environ.get('YUJI_LEGACY') == '1'
options = {'user_agent':'Mozilla/5.0 (Linux; Android 9; wv) AppleWebKit/537.36 Chrome/66.0.3359.158 Mobile Safari/537.36'} if legacy else {}
out = assets.parent / ('legacy' if legacy else 'deck')
out.mkdir(exist_ok=True)
sizes = [(320,568),(360,720),(393,852),(432,960),(540,720),
         (720,600),(812,375),(640,320),(1024,768)]
with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    p=browser.new_page(viewport=dict(width=393,height=852),is_mobile=True,has_touch=True,locale='zh-CN',**options)
    p.set_default_timeout(12000)
    p.route('**/*',handler)
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.on('requestfailed',lambda req:errors.append(req.url))
    p.add_init_script(mock+"""
    window.batch=[];
    Field.stagePage=(i,s)=>{
      if(i!==batch.length || !s.startsWith('/9j/') || window.rejectAt===i)return false;
      batch.push(s.length);return true;
    };
    Field.cancelBook=()=>window.batch=[];
    Field.sendBook=n=>{window.countSent=n;receive('cancel','')};
    Field.send=(s,share)=>{window.sent=[s.length,share];receive('cancel','')};
    """)
    ev=p.evaluate
    cdp=p.context.new_cdp_session(p)
    def touch(kind,*points):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+kind,
            touchPoints=[dict(x=x,y=y,id=n) for n,(x,y) in enumerate(points)]))
    def click(action):
        p.locator('[data-act="'+action+'"]').first.click()
        assert not errors,errors
    def sd(key):click('sd:'+key)
    def wait(selector):p.wait_for_selector(selector)
    def until(expression,arg=None):
        for _ in range(160):
            if ev(expression,arg):return
            p.wait_for_timeout(80)
        raise AssertionError((expression,errors))
    def ready():wait('#artboard[data-ready=yes]')
    def covers():
        until("document.querySelectorAll('.leaf-card[data-ready=yes]').length===document.querySelectorAll('.leaf-card').length && !!document.querySelector('.front')")
    def assert_painted(selector):
        # The placeholder disappearing alone cannot prove a picture was drawn.
        p.wait_for_function("""selector => {
          const face=document.querySelector(selector);
          if(!face||face.tagName==='IMG'&&!face.naturalWidth)return false;
          const tile=document.createElement('canvas');
          tile.width=tile.height=32;
          const ctx=tile.getContext('2d');
          ctx.drawImage(face,0,0,32,32);
          const pixels=ctx.getImageData(0,0,32,32).data;
          return pixels.filter((v,i)=>i%4===3&&v>240).length>=1000 &&
                 new Set(pixels.filter((v,i)=>i%4===1)).size>25;
        }""",arg=selector)
        assert p.locator(selector).evaluate('e=>e.tagName')==('IMG' if legacy else 'CANVAS')
    def shot(name):
        p.wait_for_timeout(285)
        assert not errors,errors
        assert ev('document.documentElement.scrollWidth<=innerWidth'),name
        p.screenshot(path=out/(name+'.png'))
    def center(selector):
        r=p.locator(selector).bounding_box()
        return r['x']+r['width']/2,r['y']+r['height']/2
    def hold():
        x,y=center('.front')
        touch('Start',(x,y))
        wait('#folio.lift')
        return x,y
    def bounds(name):
        bad=ev("""() => {
          const fail=[],nav=document.querySelector('nav');
          for(const b of document.querySelectorAll('#folio-actions button,.folio-head button,.folio-tip button,.tabs button,.kit-bar button,.page-line button,.studio-bar button,.kit-tools button')){
            const r=b.getBoundingClientRect();
            if(!r.width)continue;
            const x=r.x+r.width/2,y=r.y+r.height/2;
            if(r.left<-.1||r.right>innerWidth+.1||r.height<43.5||r.width<43.5||
               (y<innerHeight&&!b.contains(document.elementFromPoint(x,y)))||
               (!nav.hidden && r.bottom>nav.getBoundingClientRect().top+.5))
               fail.push([b.dataset.act||b.id,r.left,r.top,r.width,r.height,document.elementFromPoint(x,y)?.nodeName]);
          }return fail
        }""")
        assert not bad,(name,bad)
    p.goto('https://appassets.androidplatform.net/index.html')
    wait('.hero')
    click('journal')
    covers()
    assert_painted('.front > :first-child')
    # A decoded but blank side cover was missed by checking the front only.
    def side_cover(index):
        card=f'.leaf-card[data-index="{index}"]'
        assert_painted(card+' > :first-child')
        info=p.locator(card).evaluate('''n=>{
          const img=n.firstChild,r=n.getBoundingClientRect();
          return [n.style.transform,n.style.webkitClipPath,
                  r.right>0&&r.left<innerWidth&&r.width>8];
        }''')
        assert info[2] and ('rotateY' in info[0])!=legacy,info
        # Sample both vertical edge endpoints in screen space. A plain scale()
        # can put the sides at the right X but loses the inner/outer height.
        ratio=p.locator(card).evaluate("""n=>{
          const left=n.getBoundingClientRect().left<document.querySelector('.front').getBoundingClientRect().left;
          if(n.style.webkitClipPath){
            const pts=n.style.webkitClipPath.match(/[.0-9]+/g).map(Number);
            const h=n.getBoundingClientRect().height/n.offsetHeight;
            const a=h*pts[7]/100,b=h*pts[25]/100,c=h*pts[9]/100,d=h*pts[23]/100;
            return [left?d-c:b-a,left?b-a:d-c,Math.abs(a+b-c-d)];
          }
          const marks=[[0,0],[0,100],[100,0],[100,100]].map(([x,y])=>{
            const t=document.createElement('i');
            t.style.cssText='position:absolute;left:'+x+'%;top:'+y+'%;width:0;height:0';
            n.appendChild(t);return t;
          });
          const [a,b,c,d]=marks.map(t=>t.getBoundingClientRect().y);
          marks.forEach(t=>t.remove());
          return [(left?d-c:b-a)/n.offsetHeight,(left?b-a:d-c)/n.offsetHeight,Math.abs(a+b-c-d)];
        }""")
        assert abs(ratio[0]-.90)<.006 and abs(ratio[1]-.7965)<.006 and ratio[2]<.2,ratio
    side_cover(1)
    shot('examples')
    sd('copySample');click('close')
    assert ev('!data.books')
    for j in range(3):
        if j:sd('samples')
        sd('at.'+str(j))
        until('i=>Number(document.querySelector(".front").dataset.index)===i',arg=j)
        sd('copySample');sd('sample');ready()
        assert_painted('#artboard')
        if j==1:
            sd('pages');sd('duplicate');ready()
            sd('paper');sd('preset.0');ready()
        click('back')
        covers()
    assert ev('data.books.length===3')
    assert p.locator('.front .inner-page').count()==0
    assert p.locator('.leaf-card[data-index="1"] .inner-page').count()==1
    previous=ev('localStorage.data')
    x,y=center('.front')
    touch('Start',(x,y));touch('Move',(x+125,y));touch('End')
    p.wait_for_timeout(400)
    assert ev("Deck.current().id===data.books[0].id")
    touch('Start',(x,y));touch('Move',(x-95,y));shot('swipe')
    touch('Move',(x-140,y));touch('End')
    wait('.front[data-index="1"]')
    covers()
    side_cover(0);side_cover(2)
    shot('deck')
    assert ev("Deck.current().id===data.books[1].id")
    print('Passed first-use examples, edge resistance and horizontal touch swipe')
    x,y=hold();shot('held')
    touch('Move',(x,y-112));shot('cloud')
    touch('Move',(x,y-4));touch('End')
    assert not p.locator('[role=dialog]').count()
    x,y=hold();touch('Move',(x,y-82));touch('Cancel')
    assert not p.locator('#folio.lift').count()
    x,y=hold();touch('Move',(x+64,y));touch('End')
    assert not p.locator('[role=dialog]').count()
    x,y=hold();touch('Move',(x,y+68));shot('peek')
    assert ev("!!$('#folio.down')&&!$('#folio.bin-ready')")
    touch('Move',(x,y+210));shot('down')
    assert ev("!!$('#folio.bin-ready')&&$('.catcher').dataset.frame==='6'")
    # CDP acknowledges a dispatched touch before the next pointermove may run.
    # Verify both the retracted pose and the new intent before lifting.
    touch('Move',(x,y+40))
    p.wait_for_function("()=>!$('#folio.bin-ready')&&$('.catcher').dataset.frame==='0'",timeout=800)
    touch('Move',(x,y+210))
    p.wait_for_function("()=>!!$('#folio.bin-ready')&&$('.catcher').dataset.frame==='6'",timeout=800)
    touch('End')
    wait('[data-act="sd:dropBook"]');shot('delete')
    assert ev("!!$('.catch-review .perched')&&!$('.gulp')")
    assert ev("document.body.classList.contains('deck-away')")
    click('close');until("!document.body.classList.contains('deck-away')")
    assert ev('localStorage.data')==previous
    x,y=hold();touch('Move',(x,y-105));touch('End')
    wait('#send-preview[data-ready=yes]');assert_painted('#send-preview');shot('share')
    assert ev("!window.sent&&!batch.length && document.body.classList.contains('deck-cloud')")
    sd('offer.1');wait('#send-preview[data-ready=yes]')
    assert ev("getComputedStyle(document.querySelector('.folio-gallery')).opacity==='0'")
    sd('deliver.page');until('window.sent && !busy')
    until("!document.body.classList.contains('deck-away')")
    assert ev("sent[0]>10000&&sent[1]")
    sd('offer');sd('deliver.save');until('!busy')
    assert ev('!sent[1]&&sent[0]>10000')
    ev('window.rejectAt=1')
    sd('offer');sd('deliver.all');until('!busy')
    assert ev('!batch.length && !window.countSent')
    ev('window.rejectAt=-1')
    sd('offer');sd('deliver.all');until('!busy')
    assert ev('countSent===2&&batch.length===2&&batch[0]!==batch[1]')
    assert ev('localStorage.data')==previous
    print('Passed lift, reverse, pointer cancellation, sideways cancellation, delete confirmation, single/save, partial failure and ordered sharing')
    sd('library');p.fill('#lookup','枝头');shot('find')
    assert p.locator('#matches button').count()==1
    sd('choose.1');covers()
    p.touchscreen.tap(*center('.front'));ready()
    x,y=center('#artboard')
    touch('Start',(x,y));touch('Move',(x-110,y));touch('End')
    ready()
    assert '2 / 2' in p.locator('.kit-pagination').inner_text()
    click('back');covers()
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h))
        ev('dark=>{patch({dark});render()}',w in [360,432,1024])
        covers();shot('deck-'+str(w));bounds('deck-'+str(w))
    p.set_viewport_size(dict(width=393,height=852))
    ev('patch({dark:false});render()')
    covers()
    sd('revise.1');ready()
    shot('editor')
    paper=p.locator('#artboard').bounding_box()
    aspect=ev('data.books[0].width/data.books[0].height')
    assert abs(paper['width']/paper['height']-aspect)<.002,paper
    old=ev('localStorage.data')
    sd('zoom')
    p.touchscreen.tap(*center('#stick'))
    assert ev("document.querySelector('#stick').getAttribute('aria-pressed')==='true'")
    x,y=center('#viewport')
    start=ev("document.querySelector('.kit-paper').style.transform")
    touch('Start',(x,y));touch('Move',(x+56,y-80));touch('End')
    assert start!=ev("document.querySelector('.kit-paper').style.transform")
    shot('pan')
    x,y=center('#stick')
    touch('Start',(x,y));touch('Move',(x-19,y+22));touch('End')
    assert ev("document.querySelector('#stick').getAttribute('aria-pressed')==='true'")
    click('back');ready()
    assert ev('localStorage.data')==old
    p.touchscreen.tap(*center('#artboard'))
    wait('#grip');shot('element')
    x,y=center('#grip')
    touch('Start',(x,y));touch('Move',(x-54,y+10));touch('End')
    ready()
    assert ev('localStorage.data')!=old
    sd('undo');ready()
    sd('ink');p.locator('#soft').fill('70');sd('brush.pen');p.click('#ink-save')
    x,y=center('#artboard')
    touch('Start',(x-90,y))
    for j in range(-80,91,10):touch('Move',(x+j,y))
    touch('End');ready()
    assert ev('data.books[0].strokes[0].softness===.7')
    sd('ink');sd('brush.rub');p.click('#ink-save')
    touch('Start',(x,y-25));touch('Move',(x,y+25));touch('End');ready()
    assert ev('data.books[0].strokes.length===2')
    sd('undo');ready()
    assert ev('data.books[0].strokes.length===1')
    sd('stop');sd('panel.page')
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h))
        ev('dark=>{patch({dark});render()}',w in [360,432,1024])
        ready();shot('studio-'+str(w));bounds('studio-'+str(w))
    p.set_viewport_size(dict(width=393,height=852))
    click('back');covers()
    sd('discard');ev('window.fail=true');sd('dropBook')
    assert ev('data.books.length===3')
    ev('window.fail=false')
    sd('discard');sd('dropBook');covers()
    assert ev('data.books.length===2')
    assert not errors,errors
    print('Passed reader swipe, find, zoom, pan, grip, pen, partial eraser, undo, storage failure and 9 deck/editor window pairs')
    # A second finger or Android Back must disarm even after crossing the cloud threshold.
    old=ev('localStorage.data')
    x,y=hold()
    touch('Move',(x,y-78))
    touch('Start',(x,y-78),(x+22,y+26))
    touch('End')
    p.wait_for_timeout(460)
    assert ev('!overlay.firstChild && !document.querySelector("#folio.lift")')
    x,y=hold()
    touch('Move',(x,y-85))
    assert ev('back()')
    touch('End')
    p.wait_for_timeout(460)
    assert ev('page==="journal" && !overlay.firstChild && !document.querySelector("#folio.lift")')
    assert ev('localStorage.data')==old
    ev("""()=>{
      window.deckOriginal=data.books
      let d=PaperKit.copy(data.books[0]);
      for(let i=PaperKit.journalPages(d).length;i<5;i++)d=PaperKit.addJournalPage(d,true);
      patch({books:[d,...data.books.slice(1)]});Deck.select(d.id);render()
    }""")
    covers();shot('five-pages')
    assert p.locator('.front .inner-page').count()==2
    for w,h in [(393,852),(320,568),(812,375),(673,791)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(270)
        x,y=hold()
        for direction,target in [('up',max(5,y-157)),('down',min(h-5,y+198))]:
            touch('Move',(x,target))
            shot(f'{direction}-{w}')
            perspective=ev('''() => {
              const n=$('.front'),m=new DOMMatrix(getComputedStyle(n).transform);
              const edge=y=>{const p=new DOMPoint(0,y).matrixTransform(m);return n.offsetWidth/p.w};
              const r=n.getBoundingClientRect(),b=$('.catcher').getBoundingClientRect()
              return [edge(-n.offsetHeight*.5)/edge(n.offsetHeight*.5),b.top-r.bottom,
                m.m12,n.style.transform,getComputedStyle(n).transformOrigin]
            }''')
            # Projection precedes scaling. Both edges keep the same sign of
            # foreshortening even for a small paper or a landscape window.
            if direction=='down':
                bird=ev("""() => {
                  const c=$('#folio .catcher'),b=c.getBoundingClientRect()
                  return [b.bottom,innerHeight,innerWidth,document.documentElement.scrollWidth]
                }""")
                assert abs(bird[0]-h)<1 and bird[1:]==[h,w,w],(w,h,bird)
            ratio,clearance,roll,transform,pivot=perspective
            assert 'perspective(' in transform and 'rotate(' in transform,perspective
            assert (.68<ratio<.92 and roll<0 if direction=='up' else 1<ratio<1.25 and roll==0 and clearance>0),(w,direction,perspective)
            metrics=ev("""()=>{
                const limit=innerHeight
                return Array.from(document.querySelectorAll('.front .inner-page,.front>:first-child')).map(n=>{
                    const r=n.getBoundingClientRect()
                    return [getComputedStyle(n).opacity,r.left,r.right,r.top,limit-r.bottom]
                })
            }""")
            assert len(metrics)==3 and all(o=='1' and l>=-1 and r<=w+1 and a>=-1 and b>=-1 for o,l,r,a,b in metrics),(direction,w,metrics)
        if w==393:
            # Step through the contact phase even on busy CI runners.
            ev('''() => {
              window.fitFrames=[]; window.jobs=[];window.clock=performance.now();
              window.oldFrame=requestAnimationFrame;window.oldNow=performance.now;
              window.requestAnimationFrame=f=>jobs.push(f);performance.now=()=>clock;
            }''')
            touch('End')
            ev('''() => {
              for(let step=0;step<59;step++){
                window.clock+=10;const pending=jobs.splice(0);pending.forEach(f=>f(clock));
                const b=$('.catcher').getBoundingClientRect(),u=b.width/352;
                if(!$('#carousel').style.webkitClipPath)throw Error('missing pouch mask');
                const cover=$('.front').getBoundingClientRect();
                if(Math.abs((cover.left+cover.right)/2-(b.left+146*u))>.1)throw Error('catch left axis');
                if(step && cover.bottom<window.lastBottom-.05)throw Error('catch reversed');
                window.lastBottom=cover.bottom;
                const faces=Array.from(document.querySelectorAll('.front .inner-page,.front>:first-child')).map(n=>n.getBoundingClientRect());
                if(faces.some(r=>r.bottom>b.top+8*u)&&Number(getComputedStyle($('.front')).opacity)>.01){
                  for(const r of faces)fitFrames.push([(r.left-b.left)/u,(r.right-b.left)/u,(r.bottom-b.top)/u]);
                }
              }
              window.requestAnimationFrame=oldFrame;performance.now=oldNow;
            }''')
            wait('[data-act="sd:dropBook"]')
            assert ev("!$('#carousel').style.webkitClipPath")
            coords=ev('fitFrames')
            assert coords and all(left>98 and right<199 and bottom<212 for left,right,bottom in coords),coords
            assert any(bottom>180 and right-left>64 for left,right,bottom in coords),coords
            click('close');until("!document.body.classList.contains('deck-away')")
        elif w==320:
            touch('End')
            wait('[data-act="sd:dropBook"]')
            shot('catch-small')
            assert ev("$('.catch-review .sheet').scrollHeight<=$('.catch-review .sheet').clientHeight+1")
            copy=ev('data.books');count=len(copy)
            # A busy device can finish the 600 ms exit before click() returns.
            # Record the order of the actual changes inside the page.
            ev("""()=>{
                window.catchEvents=[];
                window.catchObserver=new MutationObserver(()=>{
                    const gulp=!!$('.gulp'),undo=!!$('.undo-book');
                    if(gulp||undo)catchEvents.push([gulp,undo,data.books.length]);
                });
                catchObserver.observe(document.body,{subtree:true,childList:true});
            }""")
            sd('dropBook')
            until("!document.body.classList.contains('deck-away')&&!$('.gulp')")
            wait('.undo-book')
            events=ev("()=>{catchObserver.disconnect();return catchEvents}")
            assert events and events[0]==[True,False,count-1] and events[-1]==[False,True,count-1],events
            assert all(a!=b and c==count-1 for a,b,c in events),events
            p.locator('.undo-book').click()
            until("data.books.length==="+str(count))
            ev('books=>{patch({books});Deck.select(books[0].id);render()}',copy)
            covers()
        else:touch('Cancel')
        p.wait_for_timeout(400)
    p.set_viewport_size(dict(width=393,height=852))
    ev("patch({books:window.deckOriginal});render()");covers()
    # Seed many books in the isolated mock store. Compare mounted canvases to
    # the current five-slot window, even at both ends and after a long jump.
    ev("""() => {
        const items=Array.from({length:24},(_,i)=>Object.assign(PaperKit.copy(data.books[i%2]),
          {id:PaperKit.uid(),title:'湖边第'+(i+1)+'册'}))
        patch({books:items});Deck.select(items[0].id);render()
    }""")
    covers()
    assert ev('data.books.length===24')
    old=ev('localStorage.data')
    for i in [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,10,0]:
        ev('i=>Deck.step(i)',i)
        until('i=>Number(document.querySelector(".front").dataset.index)===i',arg=i)
        covers()
        assert ev("""i=>{
            const cards=Array.from(document.querySelectorAll('.leaf-card'))
            return cards.length===1+Math.min(2,i)+Math.min(2,23-i)
              && cards.every(c=>Math.abs(Number(c.dataset.index)-i)<=2)
              && Deck.current().id===data.books[i].id
        }""",i)
    assert ev('localStorage.data')==old
    assert not errors,errors
    print('Passed second-finger and Android Back interruption and 24-book cover window')
    browser.close()
