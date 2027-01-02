"""Actual packaged web screens, offline synthetic native transport. No production accounts."""
import json
import base64
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright
import fixtures
from field_samples import seed, account

out = Path(os.getenv('FIELD_OUT', '.build/field'))
out.mkdir(parents=True, exist_ok=True)
here = Path(__file__).parent
local = """
() => {
 chosen=birds.findIndex(x=>x[1]==='Aix galericulata');
 if(chosen<0)chosen=166;
 const ranks=[[chosen,236],[chosen+1,14]];
 const item={...fresh(),id:'r1',name:birds[chosen][0],latin:birds[chosen][1],date:dateNow(),place:'荷塘西岸',
 note:'芦苇丛里传来细碎的水声，一对鸳鸯慢慢游了出来。',photo:'mandarin-water.jpg',width:1200,height:800,
 ranks,targets:[{x:.11,y:.10,w:.76,h:.79,ranks}]};
 current=item.id;
 patch({records:[item],draft:{...item},stars:[chosen,chosen+1]});
 network.map={items:['鸳鸯','绿头鸭','苍鹭','黑天鹅'].map((speciesName,i)=>({speciesName,placeName:'圆明园',date:'2026-12-23',displayLocation:{longitude:116.3+[0,.01,.02,.02][i],latitude:40+[0,.03,.02,.02][i]}}))};
}
"""
dimensions = [(320,568),(812,375),(673,791),(360,696),(412,850)]
alignment=(here/'alignment.js').read_text()
reach=(here/'reach.js').read_text()
errors = []
rows = []
# Bundling renames local variables and joins scripts. Enumerate the source
# registry, then require each entry to render and report its name in the APK.
entry = here.parent / "web" / "app.js"
expected = set(re.findall(r'(?:^|,)\s*(\w+)(?=[:,])', entry.read_text(encoding='utf8').split('const screens={')[1].split('};')[0]))
check = """() => {
 const issues=[];
 const center=r=>r.left+r.width/2;
 const oneRow=(selector,expected)=>{
   const boxes=[...document.querySelectorAll(selector)].map(e=>e.getBoundingClientRect());
   if(boxes.length!==expected||boxes.some(b=>Math.abs(b.top-boxes[0].top)>1||
       Math.abs(b.bottom-boxes[0].bottom)>1))issues.push([selector,'inconsistent row']);
 };
 const title=document.querySelector('main>.bar>h2');
 if(title&&title.offsetWidth&&Math.abs(center(title.getBoundingClientRect())-innerWidth/2)>1)
   issues.push([page,'title off centre']);
 if(page==='focus')oneRow('.rec-inputs button',4);
 if(page==='received')oneRow('.reed-chips button',5);
 if(page==='composePost')oneRow('.field-prompt button',2);
 if(page==='notes'){
   const note=document.querySelector('#memoResults .memo-entry'),tool=document.querySelector('.memo-manage');
   if(note&&tool&&note.getBoundingClientRect().top-tool.getBoundingClientRect().bottom<4)
     issues.push([page,'folder action touches first note']);
 }
 for(const b of document.querySelectorAll('button')){
  const r=b.getBoundingClientRect();
  if(!r.width||b.disabled||b.closest('[hidden],#folio,.leaf-card,.targets,.target-frame'))continue;
  if(!b.closest('details:not([open])')&&!b.getAttribute('aria-label')&&!b.getAttribute('aria-labelledby')&&
      !b.innerText.trim()&&!b.title&&!b.querySelector('img[alt]:not([alt=""])'))
   issues.push([b.dataset.act||b.id,'missing button label']);
  if(b.closest('.stream') && b.offsetWidth>=44 && b.offsetHeight>=44)continue;
  // The gallery's second and later full-size photos live on a horizontal
  // track. Only that track may extend, never the visible image or the page.
  const film=b.closest('.guide-film');
  const parked=film&&b.closest('[aria-hidden=true]')&&b.tabIndex===-1&&
   film.scrollWidth>film.clientWidth&&getComputedStyle(film).overflowX==='auto'&&
   film.getBoundingClientRect().left>=-1&&film.getBoundingClientRect().right<=innerWidth+1;
  if((r.left < -1 || r.right>innerWidth+1) && !parked && !b.closest('.scroller') || b.offsetWidth<44||b.offsetHeight<44)
   issues.push([b.dataset.act||b.textContent.slice(0,8),Math.round(r.x),b.offsetWidth,b.offsetHeight]);
 }
 return {page,width:innerWidth,height:innerHeight,dark:data.dark,overflow:document.documentElement.scrollWidth-innerWidth,issues};
}"""
def serve(route):
    if '/local/' in route.request.url:
        route.fulfill(path=fixtures.assets/('common-kingfisher.jpg' if 'cccccc' in route.request.url else 'mandarin-water.jpg'),content_type='image/jpeg')
    elif '/reader/' in route.request.url:
        route.fulfill(path=fixtures.assets/'common-kingfisher.jpg',content_type='image/jpeg')
    elif '/chat-media/msg_aa' in route.request.url:
        route.fulfill(body=shared_jpeg,content_type='image/jpeg')
    elif '/publications/post_cc' in route.request.url:
        route.fulfill(path=fixtures.assets/'common-kingfisher.jpg', content_type='image/jpeg')
    else:
        fixtures.handler(route)

with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    for w,h in dimensions:
        for dark in [False,True]:
            label = str(w)+('-dark' if dark else '-light')
            print(label,flush=True)
            p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,
                    locale='zh-CN',device_scale_factor=1.5 if w==360 else 1)
            p.set_default_navigation_timeout(18000)
            p.set_default_timeout(16000)
            p.on('pageerror',lambda err:errors.append((label,str(err))))
            p.route('**/*',serve)
            p.add_init_script(fixtures.mock+";Field.walkState=()=>'';Field.saveWalk=()=>{};")
            # The poll is triggered explicitly below so the real timer cannot pre-empt the fixture.
            p.add_init_script("const origTimer=window.setInterval;window.setInterval=(fn,ms,...rest)=>ms===12000?0:origTimer(fn,ms,...rest)")
            p.goto('https://appassets.androidplatform.net/index.html')
            p.wait_for_selector('.hero')
            ev=p.evaluate
            # Track browser main-thread stalls between the last two sampled states.
            # A window can include navigation and intermediates. Never infer phone FPS.
            ev("""()=>{
             window.stalls=[];
             window.guard=new PerformanceObserver(list=>{
              for(const e of list.getEntries())window.stalls.push(Math.round(e.duration));
             });
             guard.observe({entryTypes:['longtask']});
            }""")
            ev(seed);ev(account)
            if dark:ev('patch({dark:true});render()')
            def press(a):p.locator('[data-act="'+a+'"]').first.click()
            def so(a):press('so:'+a)
            def wait(selector):p.wait_for_selector(selector)
            def shot(name,extra=False):
                ev('document.fonts.ready')
                p.wait_for_timeout(370 if w==360 else 190)
                m=ev(check)
                m['screen']=name
                m['long_tasks_ms']=ev('window.stalls.splice(0)')
                m['alignment']=ev(alignment)
                m['reach']=ev(reach)
                if m['reach']['blocked']:
                    print('hit',label,name,m['reach']['blocked'][:4],flush=True)
                rows.append(m)
                if m['issues'] or m['width']!=w or m['dark']!=dark:print('check',label,m,flush=True)
                if m['width']!=w: errors.append((label,name,'resized layout',m['width']))
                if m['overflow']>1: errors.append((label,name,'overflow',m['overflow']))
                if not extra: assert m['page']==name,(name,m)
                p.screenshot(path=out/f'{label}-{name}.png')
            press('journal');wait('.front[data-ready=yes]');press('sd:at.2')
            wait('.front[data-index="2"][data-ready=yes]');shot('journal')
            press('sd:copySample');press('sd:sample');wait('#artboard[data-ready=yes]')
            shot('studio');press('sd:done');wait('#artboard[data-ready=yes]');shot('readBook')
            shared_jpeg=base64.b64decode(ev("paperJpeg(document.querySelector('#artboard'),.9).split(',')[1]"))
            press('back')
            ev("""()=>{
             const P=PaperKit,d=P.makeJournal([{src:'common-kingfisher.jpg',label:'普通翠鸟',width:1200,height:800,persisted:true}],'荷塘手记');
             P.composePage(d,{},true);
             const book={id:'f'.repeat(36),manifest:Reading.pack(d,'林间拾羽').manifest};
             Field.book=(op,key)=>{if(op==='commit')receive('bookStored',key);if(op==='open')receive('bookOpened',JSON.stringify(book));};
             receive('bookImport',JSON.stringify(book));
            }""")
            shot('received');press('bk:open,'+'f'*36);wait('#reading-paper[data-ready=yes]');shot('receivedRead');press('back')
            ev("SharedPages.message({id:'msg_'+'a'.repeat(32)})");shot('sharedRead');press('back')
            ev("PrivateBooks.act('open')");shot('vault')
            ev(local)
            for name in ['home','focus','identify','edit','record','export','seen','guide','bird','stars','user','plan','privacy','credits']:
                ev("go('"+name+"',true)");shot(name)
            ev("go('user',true)")
            press('quiet');assert ev('Motion.less()&&document.body.classList.contains("quiet")')
            press('quiet');assert ev('!data.quiet')
            ev('window.previousMemos=data.memos||[]')
            ev((here/'media_samples.js').read_text())
            press('asset:open');shot('media');press('back')
            ev('patch({memos:previousMemos})')
            press('lib:calendar');shot('calendar');press('lib:date,'+ev('dateNow()'))
            assert p.locator('[data-act="open:r1"]').count()==1
            press('lib:prev');press('lib:next');press('back')
            press('lib:notes');shot('notes');press('lib:fav');press('lib:all');press('back')
            press('lib:help');shot('help');p.locator('.faq summary').first.click();press('back')
            press('lib:storage');shot('storage');press('lib:tidy');press('close');press('lib:tidy');press('lib:confirmed')
            assert ev("data.records.length===1&&data.books.length===1&&!JSON.parse(Field.storageSummary()).exports")
            press('back');ev("go('bird')");press('lib:compare');p.fill('#compareFind','普通翠鸟')
            p.locator('#compareResults .cell').first.click();shot('compare')
            p.locator('.compare-card .round').last.click();assert p.locator('.compare-card').count()==1
            ev("go('home',true)");press('chat');shot('consent',True);press('connect');wait('.feed-entry')
            ev("go('map')");shot('map');press('back')
            ev("go('chat',true)")
            if w==360:
                r=p.locator('[data-act="so:inbox"]').bounding_box()
                p.mouse.move(r['x']+20,r['y']+20);p.mouse.down();p.wait_for_timeout(540);p.mouse.up()
                wait('#hint');assert not p.locator('#overlay > *').count()
            so('bookmark,0');assert ev("data.savedPosts.length===1")
            if w==360:
                p.wait_for_timeout(3050)
            shot('chat');so('bookmarks');assert ev("document.querySelectorAll('.feed-entry').length===1")
            wait('.elastic[data-track=forum] .rail[data-index="2"]')
            assert not p.locator('[data-act="feed:photos"]').count()
            shot('saved',True);so('bookmark,0');assert ev('!data.savedPosts.length')
            so('mine');wait('[data-act="so:account"]');so('latest')
            so('inbox');p.click('[data-act="so:auth,pair"]');wait('#pairCode');shot('pair',True)
            p.fill('#pairCode','A3B4C5D6E7F8');so('pair');p.wait_for_selector('#pairCode',state='detached');wait('.feed-entry')
            assert ev('SocialUI.own()')
            so('compose');p.fill('#discussionTitle','今天的湖面')
            p.fill('#discussionText','第一次在芦苇旁看见一对鸳鸯。你们常在几点遇到它们？')
            shot('composePost');press('back');so('compose');assert p.input_value('#discussionTitle')=='今天的湖面'
            so('preview');wait('.preview-post');so('publish');wait('.feed-entry')
            assert ev('SocialUI.view()==="mine"')
            so('bookmarks');wait('.feed-entry');so('latest')
            so('like,0');wait('[data-act="so:like,0"][aria-pressed=true]')
            press('post:0');wait('.story');shot('post')
            so('replyLike,0');wait('[data-act="so:replyLike,0"][aria-pressed=true]')
            so('reply,0');p.fill('#replyText','我也看到了！');so('submit,0');p.wait_for_selector('.responding',state='detached');assert not p.input_value('#replyText')
            assert ev("logOps.some(([o,v])=>o==='reply'&&v.parentId===publicSample.replies[0].id)")
            press('back');so('inbox');wait('.room-row');shot('inbox')
            press('fl:contacts');wait('#fl-find');shot('flock');press('back');wait('.room-row')
            so('direct');assert p.locator('.room-row').count()==2
            so('groups');assert p.locator('.room-row').count()==1
            so('all');p.fill('#roomFind','南');assert p.locator('.room-row').count()==1
            p.fill('#roomFind','');so('room,0');wait('#compose')
            shot('thread')
            p.fill('#compose','先别发')
            ev("window.incoming=true;window.boxBefore=document.querySelector('#compose');boxBefore.setSelectionRange(1,1);document.querySelector('.stream').scrollTop=99999")
            ev("SocialUI.receiveNew()")
            wait('#line-4')
            assert ev("boxBefore===document.querySelector('#compose')&&boxBefore.value==='先别发'&&boxBefore.selectionStart===1&&boxBefore.selectionEnd===1")
            ev("SocialUI.receiveNew()")
            assert p.locator('.message-line').count()==5
            ev("window.incoming=false")
            so('retry');wait('#compose');assert p.input_value('#compose')=='先别发'
            p.fill('#compose','')
            if w==360:
                r=p.locator('#line-2 .bubble').bounding_box()
                p.mouse.move(r['x']+10,r['y']+10);p.mouse.down();p.wait_for_timeout(545);p.mouse.up()
            else:so('menu,2')
            wait('.reaction-picker');shot('actions',True)
            so('react,2,bird');wait('#line-2 .emoji-chips')
            so('react,2,bird');p.wait_for_selector('#line-2 .emoji-chips',state='detached')
            so('menu,2');so('report,2');p.fill('#reason','测试举报');so('flag,2')
            p.wait_for_selector('#reason',state='detached')
            so('menu,2');so('quote,2');p.fill('#compose','好呀，九点见！');so('emoji');so('insert,1')
            shot('quote',True)
            assert '🦆' in p.input_value('#compose')
            so('send');wait('#line-4')
            assert ev("logOps.some(([op,a])=>op==='send'&&a.replyTo==='msg_'+'3'.repeat(32))")
            so('menu,0');so('forward,0');so('confirm,0,1')
            assert ev("logOps.filter(x=>x[0]==='send').length===1")
            so('transmit,0,1');p.wait_for_selector('.sheet',state='detached')
            assert ev("logOps.some(([op,a])=>op==='send'&&a.id.indexOf('group_')===0&&!a.replyTo)")
            p.fill('#compose','还没发');press('back');so('room,1');wait('#compose')
            assert not p.input_value('#compose')
            press('back');ev('window.delay=250');so('room,0');press('back');wait('.room-row')
            ev('window.delay=10');so('room,0');wait('#compose');assert p.input_value('#compose')=='还没发'
            assert ev("!localStorage.data.includes('还没发')&&!localStorage.data.includes('A3B4C5D6E7F8')")
            ev('window.deny=true');so('retry')
            wait('.social-head');assert ev('window.disconnected && !SocialUI.own()')
            assert ev('!historyStack.length && !document.body.innerText.includes("还没发")')
            ev("act('enc:open')")
            wait('[data-act="enc:repair"]');shot('encounter')
            press('enc:repair');wait('.enc-kv');shot('encounterRepair')
            assert len(expected)==36,expected
            assert expected.issubset({m['page'] for m in rows if m['dark']==dark and m['width']==w}),expected
            p.close()
    browser.close()
(out/'results.json').write_text(json.dumps(rows,ensure_ascii=False,indent=1))
print(len(rows),'captures',len(expected),'routes')
assert not errors,errors
assert not any(r['issues'] for r in rows),[(r['screen'],r['width'],r['issues'][:3]) for r in rows if r['issues']][:12]

# Pre-0.5.8 fixtures had valid box heights but zero glyph runs. Ensure the
# icon checks cannot silently pass by measuring no paired labels at all.
assert sum(r['alignment']['paired'] for r in rows) >= 30
assert not any(r['alignment']['flat'] or r['alignment']['issues'] for r in rows), [
    (r['screen'],r['width'],r['alignment']) for r in rows if r['alignment']['flat'] or r['alignment']['issues']
][:10]

sampled=sum(r['reach']['sampled'] for r in rows)
print(sampled,'control centers tested,',sum(len(r['reach']['occluded']) for r in rows),'reachable after scrolling')
assert sampled>1000
assert not any(r['reach']['blocked'] for r in rows),[
    (r['screen'],r['width'],r['reach']['blocked']) for r in rows if r['reach']['blocked']
][:10]
