"""Authenticated bridge simulations using only synthetic accounts and packaged pictures."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets
from field_samples import seed, account
from writing_fixture import bridge

out=Path(os.getenv('SWIFT_OUT',str(assets.parent/'swift')))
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
    ev("""()=>{
      const call=Field.social;
      Field.social=(op,q,t)=>{
       if(op!=='writingCaps')return call(op,q,t);
       window.configuration=JSON.parse(q);
       setTimeout(()=>receive('account'+t,JSON.stringify({result:{version:1,configured:true,textModel:'qwen-plus',imageModel:'qwen3-vl-plus'}})),10);
      };
      const r=[[166,178],[567,28]];
      draft({targets:[{x:.18,y:.23,w:.37,h:.5,ranks:r},{x:.59,y:.25,w:.36,h:.45,ranks:r}],ranks:r});render();
    }""")
    tap('rec:board')
    p.select_option('.scope-row:first-child select','166')
    p.select_option('.scope-row:last-child select','567')
    shot('targets')
    tap('close');assert not ev('data.draft.confirmedTargets')
    tap('rec:board')
    p.select_option('.scope-row:first-child select','166')
    p.select_option('.scope-row:last-child select','567')
    tap('rec:collect')
    assert ev("page==='edit'&&Object.keys(data.draft.confirmedTargets).length===2&&data.draft.name==='鸳鸯、苍鹭'")
    tap('rec:review');tap('fa:open');p.wait_for_selector('.fa-preview img')
    tap('fa:models');p.wait_for_function("()=>$('.fa-config small').textContent.includes('qwen-plus')")
    assert ev("Object.keys(configuration).join(',')==='owner'&&sent.length===0")
    p.select_option('#fa-pair','1');p.wait_for_selector('.fa-preview img:nth-of-type(1)')
    p.wait_for_function("()=>document.querySelectorAll('.fa-preview img').length===2")
    shot('two');tap('fa:send');p.wait_for_selector('.fa-answer textarea')
    assert ev("""sent.length===1&&sent[0].images.length===2&&sent[0].images[0].dataUrl!==sent[0].images[1].dataUrl&&
     !/PRIVATE|鸳鸯|苍鹭|kingfisher/.test(JSON.stringify(sent))""")
    tap('fa:append')
    assert ev("data.draft.note.includes('目标 1 与 2')&&data.draft.name==='鸳鸯、苍鹭'")
    ev("""draft({onlinePhoto:{state:'candidate',candidates:[{name:'苍鹭',score:.75}]}});render()""")
    tap('rec:cloudPick,0');shot('match');tap('close')
    assert ev("data.draft.name==='鸳鸯、苍鹭'")
    tap('rec:cloudPick,0');tap('rec:match,0')
    assert ev("data.draft.name==='苍鹭'&&page==='edit'")
    tap('rec:review');tap('fa:open');p.wait_for_selector('.fa-preview img')
    p.click('.fa-question summary');p.fill('.fa-question input','翼斑明显吗？');tap('fa:send');p.wait_for_selector('.fa-answer textarea')
    assert ev("sent[1].images.length===1&&sent[1].prompt.includes('翼斑明显吗')&&!sent[1].prompt.includes('PRIVATE')")
    tap('close')
    ev("""()=>{
       go('journal',true);Studio.act('new');
       const build=StoryBook.page;
       window.computed=0;
       StoryBook.page=(...args)=>{computed++;return build(...args)};
    }""")
    for i in range(6):tap('sd:check.'+str(i))
    tap('sd:proof');ready();assert ev('computed===6')
    tap('edition:page,1');ready();tap('edition:align,side');ready()
    assert ev("computed===7&&$('#edition-layout [aria-pressed=true]').dataset.act==='edition:align,side'")
    shot('layouts');tap('edition:align,stack');ready()
    assert ev("computed===8")
    tap('edition:lead,3');ready();assert ev("computed===8")
    tap('edition:jump');p.click('#edition-thread summary')
    tap('edition:collect')
    assert '第 6 页' in p.input_value('#edition-source') and 'PRIVATE' not in p.input_value('#edition-source')
    p.fill('#edition-source','清晨的水面，一只鸟停在岸边。');shot('thread')
    p.select_option('#edition-voice',index=1)
    tap('edition:summary');p.wait_for_selector('.ea-review')
    assert ev("!sent[2].images.length&&sent[2].prompt.includes('清晨的水面')&&sent[2].prompt.includes('轻快')&&!sent[2].prompt.includes('PRIVATE')")
    if os.getenv('CHECK_GATEWAY') and w==393:
        from bird_business.writing import Brief, safe_image, journal_contract
        from bird_business.config import BusinessSettings
        from bird_business import writing
        from unittest.mock import patch
        import json
        settings=BusinessSettings(_env_file=None,environment='test')
        assert settings.trip_model=='qwen-plus'
        for payload in ev('sent'):
            payload.pop('owner')
            message=Brief.model_validate(payload)
            assert journal_contract(message)
            for photo in message.images:assert safe_image(photo)
            with patch.object(writing,'build_opener') as opener:
                transport=opener.return_value.open
                transport.return_value.__enter__.return_value.read.return_value=b'{"choices":[{"finish_reason":"stop","message":{"content":"{}"}}]}'
                writing.generate(settings,message,[safe_image(p) for p in message.images])
                outbound=json.loads(transport.call_args.args[0].data)
                assert outbound['model']==('qwen3-vl-plus' if message.images else 'qwen-plus')
                assert len(outbound['messages'][1]['content'])==1+len(message.images)
    tap('edition:words');ready()
    assert ev("$('#edition-title').value==='枝头一瞥'&&computed===8")
    tap('edition:undo');ready()
    assert ev("$('#edition-title').value!=='枝头一瞥'")
    tap('edition:back')
    for i in [4,5]:tap('sd:check.'+str(i))
    tap('sd:proof');ready()
    p.select_option('#edition-format','sheet');ready()
    assert p.locator('.edition-nav button:visible').count()==1
    shot('collage');tap('edition:save')
    assert ev("JSON.stringify(data.books)")==before
    tap('edition:undo');ready()
    assert p.locator('.edition-nav button:visible').count()==5
    p.select_option('#edition-format','sheet');ready()
    p.check('#edition-photos');tap('edition:ask');p.wait_for_selector('.ea-review')
    assert ev("sent[3].images.length===4&&JSON.parse(sent[3].prompt).layoutPlan.detailPages===false")
    tap('edition:apply');ready()
    p.check('#edition-confirm');tap('edition:save');p.wait_for_selector('#viewport')
    assert ev("""()=>{const d=data.books[0];return PaperKit.validJournal(d)&&d.pages.length===1&&
       new Set(d.elements.filter(e=>e.type==='photo').map(e=>e.src)).size===4}""")
    assert not errors,errors
    p.close()
    print(w,'multi-target, crop pair, model discovery, summary, cached pages, layout and collage passed',flush=True)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
    for dims in [(393,852,False),(320,568,True),(812,375,False)]:
        run(b,*dims)
    b.close()
