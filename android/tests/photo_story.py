"""Real Android assets in Chromium. A deterministic vision response in reversed photo order."""
import os
from writing_cases import capture
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets
from field_samples import account, seed

out = assets.parent / 'story'
out.mkdir(exist_ok=True)
reply = """()=>{
 const base=Field.social;
 window.jobs23=[];
 Field.social=(op,args,id)=>{
  if(op==='writingCaps')return setTimeout(()=>receive('account'+id,JSON.stringify({result:{version:1,configured:true}})),12);
  if(op!=='journalAI')return base(op,args,id);
  const data=JSON.parse(args);
  if(data.purpose==='照片说明'){
   window.single=data;
   return setTimeout(()=>receive('account'+id,JSON.stringify({result:{version:1,requestId:data.requestId,
     title:'',body:'翠鸟停在细枝上',imageReceipt:['p0'],design:{style:'nature',variant:1}}})),30);
  }
  jobs23.push(data);
  const response={version:1,requestId:data.requestId,imageReceipt:data.images.map(m=>m.id),title:'水岸两瞥',body:'鸳鸯游过水面，翠鸟停在枝头。',
   design:{style:'nature',variant:1,layout:'columns',font:'hand',ink:'#19473e'},
   captions:[{id:'p1',text:'枝头停歇',note:'翠鸟收好双翅，停在一截细枝上。'},
             {id:'p0',text:'水面倒影',note:'水纹将倒影拉开，鸳鸯的羽色映在水面。'}]};
  if(window.mismatch)response.captions[0].id='bad';
  const finish=()=>receive('account'+id,JSON.stringify({result:response}));
  if(window.delayStory)window.lateStory=finish;else setTimeout(finish,30);
 };
}"""


def run(browser,legacy):
    options = {'user_agent': 'Mozilla/5.0 (Linux; Android 9; wv) AppleWebKit/537.36 Chrome/66.0.3359.158 Mobile Safari/537.36'} if legacy else {}
    p=browser.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN',**options)
    p.set_default_timeout(7500)
    p.route('**/*',handler)
    p.add_init_script(mock)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed);ev(account);ev(reply)
    def tap(a):
        assert not errors,errors
        p.locator('[data-act="'+a+'"]:visible').last.click()
    def plan(a):
        tap('sd:plan.'+a)
    def ready():
        try:p.wait_for_selector('[data-act="sd:plan.apply"]:enabled')
        except Exception:
            print(ev("$('#planNote').textContent"),errors)
            raise
    def shot(name):
        p.wait_for_timeout(300)
        p.screenshot(path=out/(('legacy-' if legacy else '')+name+'.png'))
        assert ev("""Array.from(document.querySelectorAll('#plan,.plan-options,.plan-actions,#storyTabs')).every(el=>el.scrollWidth<=el.clientWidth+1)""")
        assert ev("""Array.from(document.querySelectorAll('.plan-actions button,#storyTabs button')).filter(el=>el.offsetWidth).every(el=>{
         const r=el.getBoundingClientRect();
         return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})"""),name
        assert not errors,errors
    tap('chat');tap('connect');tap('so:account');tap('so:auth,pair')
    p.fill('#pairCode','A3CD EFGH JKLM');tap('so:pair');p.wait_for_selector('.avatar-entry')
    ev("""patch({records:['mandarin-water.jpg','common-kingfisher.jpg'].map((photo,i)=>({
      photo,id:'d'+i,name:'照片原名'+i,date:'2026-09-27',notes:'私人记录',width:900,height:600}))});go('journal',true)""")
    tap('sd:new');tap('sd:check.0');tap('sd:check.1');p.fill('#bookTitle','不外发的书名')
    tap('sd:create');p.wait_for_selector('#artboard[data-ready=yes]')
    old=ev('data.books[0]')
    tap('sd:text');p.fill('#kitBody','图注原文不发送')
    p.click('#captionHelp')
    p.locator('.caption-strip button').last.click()
    p.fill('#captionRequest','只写姿态。')
    shot('caption')
    p.click('.caption-help .quill-actions button')
    p.wait_for_selector('#captionReply')
    assert ev("single.images.length===1&&single.images[0].id==='p0'&&JSON.parse(single.prompt).captionLimit<=20&&!/照片原名|图注原文|[.]jpg|不外发/.test(single.prompt)")
    assert p.input_value('#kitBody')=='图注原文不发送'
    p.fill('#captionReply','水岸'*15)
    use=p.locator('.caption-help .quill-actions button').last
    assert use.is_disabled()
    p.fill('#captionReply','鸟停在枝头')
    capture("caption", ev("single"))
    shot('caption-review');use.click()
    assert p.input_value('#kitBody')=='鸟停在枝头' and ev('data.books[0]')==old
    tap('close')
    tap('sd:layout');p.wait_for_selector('#proof[data-ready]')
    plan('compare')
    p.wait_for_selector('.local-proof:nth-child(2):enabled')
    p.wait_for_function("()=>!document.querySelector('#planLocal button:disabled')")
    shot('compare')
    assert ev("!jobs23.length&&data.books[0].title==='不外发的书名'")
    p.locator('.local-proof').nth(1).click()
    ready();shot('local')
    assert ev('data.books[0]')==old
    plan('apply');p.wait_for_selector('#artboard[data-ready=yes]')
    assert ev("data.books[0].title") == old['title']
    tap('sd:undo');p.wait_for_selector('#artboard[data-ready=yes]')
    assert ev('data.books[0].elements')==old['elements']
    tap('sd:layout');p.wait_for_selector('#proof[data-ready]')
    plan('compare');plan('compare')
    old=ev("data.books[0]")  # Undo updated the local modification timestamp.
    assert not p.locator('.local-proof').count() and not ev('jobs23.length')
    p.check('#expandStory')
    plan('p0')
    assert not p.is_checked('#expandStory')
    p.check('#expandStory');p.fill('#planWords','保留不确定性，照片不要旋转。')
    p.locator('#planWords').blur()
    shot('request')
    ev('window.delayStory=true')
    plan('ask');p.wait_for_function("()=>window.lateStory")
    plan('ask');ev('lateStory()');p.wait_for_timeout(200)
    assert not p.locator('#storyExcerpt').count()
    ev('window.delayStory=false;window.mismatch=true')
    plan('ask');p.wait_for_function("()=>jobs23.length===2&&!$('#plan').classList.contains('thinking')")
    assert not p.locator('#storyExcerpt').count() and ev('data.books[0]')==old
    ev("window.mismatch=false")
    plan('ask');ready()
    assert ev("""jobs23.every(j=>JSON.parse(j.prompt).layoutPlan.detailPages&&j.owner===SocialUI.memberId()&&
      j.images.every((im,i)=>im.id==='p'+i&&im.dataUrl.startsWith('data:image/jpeg;')&&!im.path)&&
      j.images.length===2&&!/不外发|照片原名|私人记录|[.]jpg/.test(j.prompt))""")
    assert ev('data.books[0]')==old
    capture("story", ev("jobs23[jobs23.length-1]"))
    shot('cover')
    plan('jump1');ready();shot('inside')
    assert "倒影" in p.inner_text("#storyExcerpt")
    p.click(".plan-preview");shot("full");p.click(".plan-preview")
    p.click('#editStory')
    p.fill('[data-note="0"]','鸳鸯游过，水面留下细碎的波纹。')
    assert p.locator('[data-act="sd:plan.apply"]').is_disabled()
    shot('edit')
    plan('proof');ready();shot('revised')
    p.click('.story-tools .keep-answer')
    assert ev("data.savedWriting[0].body.includes('细碎')&&!/不外发|[.]jpg|照片原名/.test(JSON.stringify(data.savedWriting))")
    for w,h in [(320,568),(812,375),(664,766)]:
        p.set_viewport_size({'width':w,'height':h})
        plan('jump2');ready();shot(str(w))
    p.set_viewport_size({'width':393,'height':852})
    plan('words');ready()
    assert p.locator('#storyTabs').is_hidden()
    plan('album');ready()
    assert ev('data.books[0]')==old
    plan('apply');p.wait_for_selector('#artboard[data-ready=yes]')
    now=ev('data.books[0]')
    assert now['title']==old['title'] and len(now['pages'])==3 and now['coverPageId']==now['activePageId']
    for page,src,txt in zip(now['pages'][1:],['mandarin-water.jpg','common-kingfisher.jpg'],['细碎','双翅']):
        assert [e['src'] for e in page['elements'] if e['type']=='photo']==[src]
        assert any(txt in e.get('text','') for e in page['elements'])
    assert ev("PaperKit.validJournal(data.books[0])")
    tap('sd:undo');p.wait_for_selector('#artboard[data-ready=yes]')
    assert ev('data.books[0].elements')==old['elements'] and ev('data.books[0].version')==old['version']
    tap('sd:redo');p.wait_for_selector('#artboard[data-ready=yes]')
    assert ev('data.books[0].pages')==now['pages']
    tap('sd:layout')
    assert p.locator('#expandStory').count()==0
    print('Photo story',legacy,'cancel, identity, privacy, reordered notes, edit, 4 sizes, atomic commit, undo and redo passed')
    p.close()


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for old in [False, True]:
        run(browser,old)
    browser.close()
