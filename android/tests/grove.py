"""Authenticated bridge simulations using only synthetic accounts and packaged pictures."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets
from field_samples import seed, account
from writing_fixture import bridge

out=Path(os.getenv('GROVE_OUT',str(assets.parent/'grove')))
out.mkdir(exist_ok=True)
def run(browser,w,h,dark):
    errors=[]
    p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,locale='zh-CN',reduced_motion='reduce')
    p.set_default_timeout(5000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(mock)
    p.route('**/*',handler)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def shot(name):
        p.wait_for_timeout(120)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert not errors,errors
        assert ev("document.documentElement.scrollWidth<=innerWidth+1&&(!$('.sheet')||$('.sheet').scrollWidth<=$('.sheet').clientWidth+1)"),(w,name)
    def tap(a):
        assert not errors,errors
        p.locator('[data-act="'+a+'"]:visible').last.click()
    def ready():
        try:p.wait_for_selector('#edition-save:enabled')
        except Exception:
            shot('error')
            raise AssertionError(ev("$('.edition-status').textContent"))
    ev(seed);ev(account);ev("go('user',true)");tap('so:account')
    tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM');tap('so:pair')
    p.wait_for_function('()=>SocialUI.own()')
    ev(bridge)
    ev("""dark=>{
        const records=['common-kingfisher','mandarin-water','honghu-lotus','guide-0557b8e5','guide-0c120038','guide-1192205b']
         .map((path,i)=>({...fresh(),id:'r'+i,photo:path+'.jpg',width:i%2?800:1200,height:i%2?1200:800,
         name:'待辨认',place:'PRIVATE PLACE',note:'PRIVATE NOTE'}));
        patch({dark,quiet:true,records,draft:{...records[0],ranks:[[166,220]],targets:[{x:.2,y:.15,w:.57,h:.6,ranks:[[166,220]]}]}});go('identify',true);
    }""",dark)
    before=ev('JSON.stringify(data.books)')
    tap('fa:open');p.wait_for_selector('.fa-preview img');shot('crop')
    assert ev('sent.length===0')
    # Simulate replacement of the underlying photo while the sheet remains visible.
    ev("window.wait=350");tap('fa:send')
    ev("draft({target:0,note:'PRIVATE NOTE'})")
    p.wait_for_timeout(520)
    assert ev("!$('.fa-answer textarea')&&data.draft.note==='PRIVATE NOTE'")
    tap('close');ev("window.sent=[];window.wait=0")
    tap('fa:open');p.wait_for_selector('.fa-preview img')
    tap('fa:task,1');tap('fa:send');p.wait_for_selector('.fa-answer textarea');shot('review')
    assert ev("sent.length===1&&data.draft.note==='PRIVATE NOTE'&&!JSON.stringify(sent).includes('PRIVATE')&&!JSON.stringify(sent).includes('kingfisher')")
    tap('fa:append')
    assert ev("data.draft.note.startsWith('PRIVATE NOTE\\n')&&data.draft.name==='待辨认'")
    ev("go('journal',true);Studio.act('new')")
    for i in range(6):tap('sd:check.'+str(i))
    tap('sd:proof');ready();shot('cover')
    tap('edition:lead,3');ready()
    tap('edition:page,6');ready();shot('inside')
    assert ev("sent.length===1&&JSON.stringify(data.books)") == before
    p.fill('#edition-prompt','写一句关于枝头的小鸟的观察。')
    tap('edition:ask');p.wait_for_selector('.ea-review')
    assert ev("!sent[1].images.length&&sent[1].prompt.includes('小鸟')&&!sent[1].prompt.includes('PRIVATE')")
    ev("window.identity=SocialUI.memberId;SocialUI.memberId=()=>''")
    tap('edition:apply')
    assert ev("!$('.ea-review')&&$('#edition-title').value!=='枝头一瞥'&&JSON.stringify(data.books)")==before
    ev("SocialUI.memberId=identity")
    p.check('#edition-photos')
    ev('window.wait=300');tap('edition:ask');tap('edition:stop');p.wait_for_timeout(450)
    assert ev("!$('.ea-review')&&JSON.stringify(data.books)")==before
    ev('window.bad=true;window.wait=0');tap('edition:ask');p.wait_for_selector('#edition-ask:enabled')
    assert ev("!$('.ea-review')&&JSON.stringify(data.books)")==before
    ev('window.bad=false');tap('edition:ask');p.wait_for_selector('.ea-review');shot('suggest')
    assert ev("sent.slice(-2).map(r=>r.images.length).join(',')==='3,4'&&sent.slice(-2).every(r=>r.images.every((m,i)=>m.id==='p'+i&&m.dataUrl.startsWith('data:image/jpeg;'))&&!r.prompt.includes('PRIVATE'))&&sent[sent.length-1].images[3].dataUrl===sent[sent.length-2].images[1].dataUrl")
    if os.getenv('CHECK_GATEWAY') and w==393:
        from bird_business.writing import Brief, safe_image, detailed_pages
        requests=ev('sent')
        for payload in requests:
            assert payload.pop('owner')
            message=Brief.model_validate(payload)
            for photo in message.images:
                assert safe_image(photo)
        assert detailed_pages(message)
        print('All outgoing field and edition requests passed the server schema and media decoder',flush=True)
    tap('edition:apply');ready();shot('apply')
    assert p.locator('[data-act="edition:lead,4"]').get_attribute('aria-pressed')=='true'
    assert ev("""()=>Array.from(document.querySelectorAll('.edition-nav,.edition-strip')).every(n=>{
       const r=n.querySelector('button[aria-pressed=true]').getBoundingClientRect(),c=n.getBoundingClientRect();
       return r.left>=c.left-1&&r.right<=c.right+1;
    })""")
    tap('edition:undo');ready()
    assert ev("$('#edition-title').value!=='枝头一瞥'&&JSON.stringify(data.books)")==before
    if w==393:
        initial=ev("Array.from(document.querySelectorAll('#edition-lines textarea'),t=>t.value)")
        p.select_option('#edition-one','4')
        tap('edition:one');p.wait_for_selector('[data-act="edition:takePage"]')
        assert ev("sent.at(-1).images.length===1&&!JSON.stringify(sent.at(-1)).includes('PRIVATE')")
        tap('edition:takePage');ready()
        modified=ev("Array.from(document.querySelectorAll('#edition-lines textarea'),t=>t.value)")
        assert [j for j in range(6) if initial[j]!=modified[j]]==[4]
        assert ev('JSON.stringify(data.books)')==before
        tap('edition:undo');ready()
        assert ev("Array.from(document.querySelectorAll('#edition-lines textarea'),t=>t.value)")==initial
        for option in ['words','design']:
            tap('edition:ask');p.wait_for_selector('.ea-review');tap('edition:'+option);ready()
            assert (ev("$('#edition-title').value")=='枝头一瞥')==(option=='words')
            assert (p.locator('[data-act="edition:lead,4"]').get_attribute('aria-pressed')=='true')==(option=='design')
            tap('edition:undo');ready()
            assert ev('JSON.stringify(data.books)')==before
    tap('edition:ask');p.wait_for_selector('.ea-review');tap('edition:apply');ready()
    p.fill('#edition-title','枝头一瞥 · 冬日')
    assert ev("$('#edition-save').disabled&&JSON.stringify(data.books)")==before
    tap('edition:compose');ready();tap('edition:save')
    shot('saved')
    assert ev("data.books.some(d=>d.pages&&d.pages.length===7&&PaperKit.validJournal(d))")
    if w==393:
        ev('''()=>{
            window.stages=[];window.exportsDone=0;
            Field.stagePage=(i,jpeg)=>{if(i!==stages.length||!jpeg.startsWith('/9j/'))return false;stages.push(jpeg);return true;};
            Field.saveBookPdf=n=>{window.exportsDone=n;receive('saved','')};
            go('journal',true);Studio.act('read.0');
        }''')
        tap('sd:pdf');tap('sd:deliver.pdf')
        p.wait_for_function("()=>window.exportsDone===7&&!busy",timeout=16000)
        assert ev("stages.length===7&&new Set(stages).size===7")
        import base64
        for i,jpeg in enumerate(ev('stages')):
            (out/f'page-{i}.jpg').write_bytes(base64.b64decode(jpeg,validate=True))
    ev("""()=>{
        const r=data.records[0],rows=Array.from({length:800},(_,i)=>({...r,id:'test'+i,name:'鸟'+i}));
        patch({records:rows});go('user',true);
    }""")
    tap('fs:album,2');assert not p.locator('.grove-album button').count()
    tap('fs:album,0');assert p.locator('.grove-album button').count()==9
    tap('ai:open');tap('ai:edition')
    assert p.locator('#grove-selection button').count()==16
    p.fill('#grove-filter','鸟799');p.wait_for_timeout(300);tap('sd:check.799')
    assert p.get_attribute('[data-act="sd:check.799"]','data-order')=='1'
    p.fill('#grove-filter','');p.wait_for_timeout(300);tap('sd:proof');ready()
    tap('edition:back');tap('close')
    print(w,'cropped evidence, append, 6 photos, text-only, cancelled + mismatched + complete groups, 7 saved pages OK',flush=True)
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
    for dims in [(393,852,False),(320,568,True),(812,375,False)]:
        run(b,*dims)
    b.close()
