"""Exercise one-page expansion and blank starter pages with a controlled AI reply."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

out=assets.parent/'storybook'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,split in [(393,852,False),(320,568,True),(812,375,False)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.set_default_timeout(5500)
        p.route('**/*',handler)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        def tap(a):
            p.locator('[data-act="sd:'+a+'"]:visible').first.click()
            assert not errors,errors
        def shot(name):
            p.wait_for_timeout(300)
            assert ev("document.documentElement.scrollWidth<=innerWidth+1")
            p.screenshot(path=out/f'{name}-{w}.png')
        def ready():
            try:p.wait_for_selector('[data-act="sd:plan.apply"]:enabled')
            except Exception:
                print(ev("[$('#planNote')&&$('#planNote').textContent,$('#toast').textContent]"),errors)
                raise
        ev("""()=>{
         patch({dark:innerWidth===320,records:['mandarin-water','common-kingfisher'].map((name,i)=>({
          id:'bird'+i,photo:name+'.jpg',name:'私人标题'+i,note:'私人笔记',place:'私人地点',width:1200,height:i?800:675
         }))});
         online=true;SocialUI.own=()=>true;SocialUI.memberId=()=>'owner';
         window.calls=[];
         SocialUI.call=async(op,v)=>{
          calls.push({op,v});
          return {version:1,requestId:v.requestId,title:'水岸',body:'翠鸟停在岸边。鸳鸯的倒影落进水里。',
           design:{style:'nature',variant:2,lead:'p1',layout:'stack',tilt:2},
           imageReceipt:v.images.map(a=>a.id),
           captions:[{id:'p1',text:'停歇',note:'翠鸟停在了枝头。'},{id:'p0',text:'倒影',note:'水里映出了一圈波纹。'}]};
         };
         go('journal')
        }""")
        tap('new');tap('check.0');tap('check.1')
        if split:p.check('#bookSeparate')
        p.fill('#bookTitle','未公开的名字')
        shot('setup')
        tap('composeAI')
        p.wait_for_selector('#proof[data-ready]')
        assert ev('!calls.length')
        before=ev('data.books[0]')
        assert before['version']==(2 if split else 1)
        if split:
            assert ev('''()=>{
              const P=PaperKit, d=data.books[0], leaf=P.journalPageDocument(d);
              return ['zoom','cropX','x','rotation','opacity'].every(k=>{
                const copy=P.copy(d), photo=copy.pages[1].elements.find(e=>e.type==='photo');
                photo[k]=(photo[k]||0)+1;
                return !StoryBook.canExpand(copy,leaf);
              });
            }''')
        else:p.check('#expandStory')
        if w==393:
            ev('''()=>{
               const send=SocialUI.call;
               window.realSend=send;
               SocialUI.call=async(op,v)=>{const result=await send(op,v);delete result.imageReceipt;return result;};
            }''')
            tap('plan.ask')
            p.wait_for_function("()=>$('#planNote').textContent.includes('没有确认')")
            assert ev("!$('#planAnswer b')&&data.books[0].version===1")
            ev('''()=>{
               SocialUI.call=async(op,v)=>new Promise(resolve=>{
                 window.delayed=()=>realSend(op,v).then(resolve);
               });
            }''')
            tap('plan.ask')
            p.wait_for_function("()=>!!window.delayed")
            shot('waiting')
            tap('plan.ask')
            assert ev("$('#planNote').textContent.includes('已停止')&&!$('#planWords').disabled")
            ev("delayed()")
            p.wait_for_timeout(120)
            assert ev("!$('#planAnswer b')&&data.books[0].version===1")
            ev("()=>{calls.length=0;SocialUI.call=realSend;}")
        tap('plan.ask');ready()
        assert ev("""calls.length===1&&calls[0].op==='journalAI'&&calls[0].v.owner==='owner'&&calls[0].v.images.length===2&&
          JSON.parse(calls[0].v.prompt).layoutPlan.detailPages&&
          !/私人|未公开|jpg|latitude|src/.test(calls[0].v.prompt)""")
        assert ev('data.books[0]')==before
        shot('cover')
        tap('plan.jump1');ready();shot('inner')
        p.click('#editStory')
        p.fill('[data-note="0"]','波纹绕着鸳鸯散开。')
        assert p.locator('[data-act="sd:plan.apply"]').is_disabled()
        tap('plan.r1')
        assert p.locator('[data-act="sd:plan.apply"]').is_disabled()
        tap('plan.proof');ready()
        tap('plan.apply');p.wait_for_selector('#artboard[data-ready]')
        assert ev("""()=>{
         const d=data.books[0];
         return PaperKit.validJournal(d)&&d.pages.length===3&&d.title==='未公开的名字'&&
         d.pages[1].elements.some(x=>x.text==='波纹绕着鸳鸯散开。')&&
         d.pages[2].elements.some(x=>x.text==='翠鸟停在了枝头。')&&
         !StoryBook.canExpand(d,PaperKit.journalPageDocument(d));
        }"""),ev('data.books[0].pages.length')
        tap('undo')
        assert ev('PaperKit.journalFingerprint(data.books[0])')==p.evaluate('d=>PaperKit.journalFingerprint(d)',before)
        assert not errors,errors
        print(w,'split',split,'budget',ev('calls[0].v.maxChars'),'preview, edits, detached pages, one-step undo passed',flush=True)
        p.close()
    b.close()
