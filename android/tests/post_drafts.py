"""Session drafts must isolate attribution, settings, files, previews and confirmed disposal."""
import os
from playwright.sync_api import sync_playwright
from media_geometry import sample, assets, mock, handler

out=assets.parent/'post-drafts'
out.mkdir(exist_ok=True)
def serve(route):
    if '/staged/' in route.request.url or '/publications/' in route.request.url:
        route.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
    else:handler(route)
def review(browser,w,h,dark):
    p=browser.new_page(viewport={'width':w,'height':h},locale='zh-CN',has_touch=True,is_mobile=True)
    errors=[]
    p.on('pageerror',lambda ex:errors.append(str(ex)))
    p.route('**/*',serve)
    p.add_init_script(mock)
    p.set_default_timeout(6500)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=20000)
    wait=p.wait_for_selector
    wait('.hero')
    ev=p.evaluate
    ev(sample.replace("reply:{status:", "publish:{status:'pending'},reply:{status:"))
    if dark:ev("patch({dark:true})")
    ev("""()=>{Field.draftInventory=()=>JSON.stringify(Object.fromEntries(Object.keys(files).filter(id=>!dropped.includes(id)).map(id=>[id,124]))); go('chat',true)}""")
    def tap(key):
        p.locator('[data-act="'+key+'"]:visible').last.tap()
    def shot(name):
        p.wait_for_timeout(300)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert ev("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors,errors
    def login():
        tap('so:inbox');tap('so:auth,pair')
        p.fill('#pairCode','A3B4C5D6E7F8');tap('so:pair')
        wait('.avatar-entry')
    def picker():
        tap('so:drafts')
        wait('.draft-picker')
    def write(title,body):
        p.fill('#discussionTitle',title)
        p.fill('#discussionText',body)
    def match(title,body):
        assert p.input_value('#discussionTitle')==title
        assert p.input_value('#discussionText')==body
    tap('connect');wait('.feed-entry');login()
    tap('so:compose');wait('#discussionText')
    picker();assert p.locator('.post-draft-row').count()==0
    tap('close')
    first=('湖边的新朋友','傍晚在芦苇边看到一对鸳鸯。')
    write(*first)
    tap('so:attach');tap('so:pick,photo');wait('.film img')
    tap('so:byline');tap('so:specs,0')
    p.fill('#spec-device','X-T5');tap('so:saveSpecs,0')
    picker();tap('so:newDraft');match('','')
    write('听见了谁？','靠近湖边的芦苇丛时，听到了两种叫声。')
    tap('so:attach');tap('so:pick,audio');wait('.film .play-clip')
    picker();tap('so:newDraft')
    third=('今天的清华园','在近春园的湖边看到了一只苍鹭。')
    write(*third)
    picker();tap('so:resumeDraft,2')
    match(*first)
    assert ev("$('.post-mode').getAttribute('aria-checked')==='true'")
    assert ev("SocialUI.inspectDrafts().rows.filter(r=>r.label==='发帖').length===2")
    assert p.inner_text('#postDraftCount')=='3'
    shot('compose')
    assert ev("Math.abs($('.bar h2').getBoundingClientRect().left+$('.bar h2').offsetWidth/2-innerWidth/2)<1.5")
    picker();shot('list')
    assert p.locator('.post-draft-row').count()==3
    assert ev("""Array.from(document.querySelectorAll('.post-draft-row')).every(row=>{
      const [a,b]=[...row.children].map(el=>el.getBoundingClientRect());
      return a.right<=b.left+1&&b.width>=44&&b.right<=innerWidth&&a.left>=8;
    })""")
    assert ev("!ops.some(a=>a[0]==='upload')&&dropped.length===0")
    tap('so:dropDraft,1');wait('.draft-confirm');tap('close')
    picker();assert p.locator('.post-draft-row').count()==3
    tap('so:resumeDraft,2')
    assert p.input_value('#discussionTitle')=='听见了谁？'
    assert ev("$('.post-mode').getAttribute('aria-checked')==='false'")
    wait('.film .play-clip')
    picker();tap('so:dropDraft,0');tap('so:discardDraft')
    assert p.locator('.post-draft-row').count()==2
    assert ev("dropped.length===1&&dropped[0]==='2'.repeat(36)")
    tap('so:resumeDraft,0');match(*first)
    tap('so:preview');wait('.preview-post')
    assert 'X-T5' in p.inner_text('.preview-post')
    # Close a pending publish, then simulate a server failure. An editor
    # recreated in the meantime may not send, change or lose the draft.
    if w==360:
        ev('''()=>{
          const social=Field.social;
          Field.social=(op,body,t)=>{
            if(op!=='publish')return social(op,body,t);
            window.rejectPost=()=>{Field.social=social;receive('account'+t,'{"error":503}')};
          };
        }''')
        tap('so:publish')
        tap('close')
        assert ev("$('#discussionText').disabled")
        tap('back');tap('so:compose')
        assert ev("$('#discussionText').disabled")
        ev('rejectPost()')
        wait('#discussionText:enabled')
        match(*first)
        tap('so:preview');wait('.preview-post')
    tap('so:publish');wait('[data-act="so:mine"][aria-pressed=true]')
    tap('so:compose');wait('.draft-picker')
    assert p.locator('.post-draft-row').count()==1
    tap('so:resumeDraft,0');match(*third)
    assert ev("dropped.includes('1'.repeat(36))&&!JSON.stringify(localStorage).includes('今天的清华园')")
    tap('back');tap('so:latest')
    ev("SocialUI.act('logout')")
    wait('.feed-entry')
    login();tap('so:compose');match('','')
    picker()
    assert p.locator('.post-draft-row').count()==0 and not errors,errors
    if w==360:
        tap('close')
        write(*first)
        for n in range(1,10):
            tap('so:attach')
            if n>3:
                assert not p.locator('[data-act="so:pick,audio"]').count()
            tap('so:pick,photo')
            wait('[data-act="so:specs,'+str(n-1)+'"]')
        assert p.locator('.compose-film .staged-photo').count()==9
        assert p.locator('.compose-film .attach-post').count()==0
        ev("$('.compose-film').scrollIntoView({block:'center'})")
        shot('nine')
        assert ev('''Array.from(document.querySelectorAll('.compose-film .staged-photo')).every(b=>{
         const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
         return b.contains(document.elementFromPoint(x,y))
        })''')
        ev("SocialUI.fromNote('post','西湖','一只白鹭。')")
        match(*first)
        picker();assert p.locator('.post-draft-row').count()==2
        tap('so:resumeDraft,1');match('西湖','一只白鹭。')
        assert not p.locator('.compose-film').count()
        assert ev("SocialUI.inspectDrafts().rows[0].count===9")
        ev("delete files['3'.repeat(36)]")
        assert ev("SocialUI.inspectDrafts(true).removed===1")
        assert ev("SocialUI.inspectDrafts().rows[0].count===8")
    print(w,'switch, byline, media, repair, confirmation, scoped publication and logout passed',flush=True)
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for spec in [(360,644,False),(320,568,True),(812,375,False),(393,852,True)]:
        review(b,*spec)
    b.close()
