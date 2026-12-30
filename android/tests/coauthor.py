"""Drive the real editor with a controlled provider. Never call a deployed AI service."""
import os
from writing_cases import capture
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
from field_samples import seed, account

out = assets.parent / "coauthor"
out.mkdir(exist_ok=True)
setup = """()=>{
 const base=Field.social;
 let serial=0;
 window.aiCalls=[];
 Field.pickMedia=()=>setTimeout(()=>receive('attachment',String(++serial).repeat(36)),3);
 Field.social=(op,args,id)=>{
  const {owner,brief}=JSON.parse(args);
  const send=result=>setTimeout(()=>receive('account'+id,JSON.stringify({result})),10);
  if(op==='writingCaps')return send({version:1,configured:!window.off,editorAssistanceVersion:1,editorContextVersion:1,editorGoalVersion:1});
  if(op==='forumWriting'||op==='pageAssist'){
   if(owner!==SocialUI.memberId())throw Error("wrong account");
   aiCalls.push(brief);
   const response=op==='pageAssist'?window.proposal(brief):{
    version:1,requestId:brief.requestId,title:'荷塘初见',body:'清晨，一只白鹭在荷塘边停留。',
    design:{style:'minimal',variant:1},imageReceipt:brief.images.map(m=>m.id)};
   if(window.tamper)response.requestId='wrong';
   if(window.later){window.complete=()=>send(response);return;}
   return send(response);
  }
  base(op,args,id);
 };
}"""


def serve(route):
    if '/staged/' in route.request.url:
        name = 'mandarin-water.jpg' if '/1' in route.request.url else 'common-kingfisher.jpg'
        route.fulfill(path=assets/name, content_type='image/jpeg')
    else:
        handler(route)


def run(b,w,h,dark):
    p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    p.route('**/*',serve)
    p.set_default_timeout(6500)
    p.add_init_script(mock)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed);ev(account);ev(setup)
    if dark:ev('patch({dark:true});render()')
    def tap(key):
        assert not errors,errors
        p.locator('[data-act="'+key+'"]:visible').last.click()
    def action(label):
        p.locator('.quill-actions').get_by_text(label, exact=True).click()
    def shot(name):
        p.wait_for_timeout(280)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert ev("""Array.from(document.querySelectorAll('.quill,.writing-content,.quill-actions,.post-form, .quill-stage'))
            .every(el=>el.scrollWidth<=el.clientWidth+1)"""),(name,ev("Array.from(document.querySelectorAll('.quill,.writing-content,.quill-actions,.post-form')).map(el=>[el.className,el.scrollWidth,el.clientWidth])"))
        assert ev("""Array.from(document.querySelectorAll('.quill-actions button,.quill .writing-top button')).every(b=>{
           const r=b.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        })"""),(name,w)
        assert not errors,errors
    tap('chat');tap('connect');tap('so:account');tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM')
    def keyboard(selector):
        if w not in (393,320): return
        original=p.input_value(selector)
        p.focus(selector)
        p.set_viewport_size({"width":w,"height":354 if w==393 else 288})
        p.fill(selector, '观察时先记录鸟的行为和数量，再核对时间地点。'*8)
        p.wait_for_timeout(350)
        bounds=ev("""()=>{
          const field=document.activeElement;
          const host=field.closest('.writing-content');
          const rect=field.getBoundingClientRect(),area=host.getBoundingClientRect();
          return [field.id,rect.top-area.top,area.bottom-rect.bottom,innerHeight-document.querySelector('.quill-actions').getBoundingClientRect().bottom];
        }""")
        shot(selector[1:]+'-ime')
        assert bounds[0]==selector[1:] and min(bounds[1:])>=-1,bounds
        p.fill(selector,original)
        p.set_viewport_size({"width":w,"height":h})
        ev('document.activeElement.blur()')
        p.wait_for_timeout(200)
    tap('so:pair');p.wait_for_selector('.avatar-entry')
    ev("go('journal',true)")
    tap('sd:new');p.fill('#bookTitle','第一页的可见标题');tap('sd:create');p.wait_for_selector('#artboard[data-ready=yes]')
    tap('sd:text');p.fill('#kitBody','清晨先见到两只白鹭。');tap('sd:write')
    tap('sd:pages');tap('sd:add');p.wait_for_selector('#artboard[data-ready=yes]')
    tap('sd:text');p.fill('#kitBody','午后，疑似两只白鹭。');tap('sd:write')
    p.wait_for_selector('#artboard[data-ready=yes]')
    ev("data.books[0].title='未授权的手帐名'")
    before=ev('data.books[0]')
    ev("""()=>{
      window.proposal=brief=>{
        const id=brief.elements.find(e=>e.type==='text').id;
        const edits=[{kind:'text',id,body:'午后，一只白鹭。'},{kind:'page',background:'#fff6db'}];
        if(window.unknown)edits[0].id='unselected';
        return {version:brief.version,requestId:brief.requestId,summary:'压缩第二段，调整本页底色。',warnings:[],
           changes:edits,explanations:[{index:0,reason:'按观察顺序叙述。',sources:['goal','page-1','element:'+id]},
           {index:1,reason:'采用浅色纸张。',sources:['instructions']}]};
      };
    }""")
    tap('sd:layout');p.wait_for_selector('#proof[data-ready=yes]');shot('plan')
    tap('sd:plan.assist');p.wait_for_selector('.quill-stage[data-ready=base]')
    p.select_option('#editGoal','story');p.fill('#editRequest','只改本页，参考前一页语气。')
    p.check('[name=layout]')
    keyboard('#editRequest')
    ev("document.querySelector('.writing-content').scrollTop=0")
    shot('assistant')
    p.click('.quill-context summary');p.click('.quill-context details summary')
    p.check('[name=ref]')
    if w==393:
        p.click('.quill-manifest summary')
        p.locator('.quill-manifest b').first.wait_for()
        p.locator('.quill-manifest b').last.scroll_into_view_if_needed()
        shot('sources')
        ev("window.unknown=true")
        action('生成页面建议')
        p.wait_for_function("()=>aiCalls.length===1&&!document.querySelector('.quill[aria-busy]')")
        assert not p.locator('.quill-delta').count() and ev('data.books[0]')==before
        ev("window.unknown=false")
    action('生成页面建议')
    p.wait_for_selector('.quill-stage[data-ready=new]')
    assert ev("""aiCalls.every(b=>b.version===3&&b.elements.length===1&&b.elements[0].id==='el0'&&
        !JSON.stringify(b).includes('未授权的手帐名')&&!JSON.stringify(b).includes('local/')&&
        b.context.pages.length===1&&b.context.pages[0].text.includes('清晨')&&b.goal.keepTypography&&b.goal.maxBodyChars===400)""")
    assert p.locator('.quill-delta').count()==2
    assert ev("data.books[0]")==before
    if w == 393: capture("page", ev("aiCalls[aiCalls.length-1]"))
    shot('review')
    action('看原稿');p.wait_for_selector('.quill-stage[data-ready=base]')
    assert p.locator('.quill-actions button').last.is_disabled()
    action('看建议');p.wait_for_selector('.quill-stage[data-ready=new]')
    p.locator('[name=delta]').first.uncheck()
    action('采用 1 项')
    p.wait_for_selector('.page-help',state='detached')
    now=ev("data.books[0]")
    assert now['pages'][0]==before['pages'][0] and now['background']=='#fff6db'
    assert now['elements']==before['elements']
    tap('sd:undo')
    assert ev("data.books[0].pages")==before['pages']
    if w==393:
        tap('sd:layout');tap('sd:plan.assist')
        p.select_option('#editGoal','polish')
        p.uncheck('[name=words]')
        size=ev('aiCalls.length')
        action('生成页面建议')
        assert ev('aiCalls.length')==size
        p.select_option('#editGoal','custom');p.fill('#editRequest','文字加粗')
        ev("""()=>{window.proposal=b=>({version:1,requestId:b.requestId,summary:'使用粗体。',warnings:[],
            changes:[{kind:'textStyle',id:'el0',part:'body',style:{bold:true}}]})}""")
        action('生成页面建议');p.wait_for_selector('.quill-stage[data-ready=new]')
        assert ev("""!aiCalls[aiCalls.length-1].includeText&&!JSON.stringify(aiCalls[aiCalls.length-1]).includes('白鹭')""")
        action('修改要求')
        p.wait_for_selector('#editGoal')
        ev('back()');ev('back()')
        assert ev("data.books[0].pages")==before['pages']
    ev("window.aiCalls=[]")
    print(w,'page scope, first-page reference, review, apply one change, undo passed')

    ev("go('chat',true)");tap('so:compose')
    p.fill('#discussionTitle','荷塘');p.fill('#discussionText','疑似两只白鹭。隐去此处')
    for n in range(2):
        tap('so:attach');tap('so:pick,photo')
        p.wait_for_selector(f'.film img[alt="已选图片 {n+1}"]')
    shot('composer')
    tap('so:writePost')
    p.fill('#writeSource','疑似两只白鹭。位置 39.99007 联系 test@example.org')
    p.click('.post-privacy summary');p.click('#quill-hide')
    assert p.input_value('#writeSource')=='疑似两只白鹭。位置 … 联系 …'
    assert p.input_value('#discussionText')=='疑似两只白鹭。隐去此处'
    p.click('.post-privacy summary');p.fill('#writeSource','疑似两只白鹭。')
    p.click('[data-mode="2"]');p.click('[data-photo="0"]')
    keyboard('#writeMore')
    ev("document.querySelector('.writing-content').scrollTop=0")
    shot('forum')
    if w==393:
        p.click('.quill-book summary')
        p.click('.quill-page button[aria-pressed]')
        shot('book')
        ev('window.off=true')
        action('生成草稿');p.wait_for_selector('.writing-status:not(:empty)')
        p.wait_for_function("()=>document.querySelector('.writing-status').textContent.includes('尚未开启')")
        assert ev('aiCalls.length===0')
        ev('window.off=false;window.tamper=true')
        action('生成草稿')
        p.wait_for_function("()=>aiCalls.length===1&&!document.querySelector('.quill[aria-busy]')")
        assert not p.locator('#suggestBody').count()
        ev('window.tamper=false;window.later=true')
        action('生成草稿');p.wait_for_function('()=>!!window.complete')
        action('停止等待');ev('window.later=false;window.complete()');p.wait_for_timeout(80)
        assert not p.locator('#suggestBody').count()
    action('生成草稿')
    p.wait_for_selector('#suggestBody')
    assert ev("""aiCalls.every(v=>v.purpose==='论坛：整理鉴定求助'&&v.images.every(m=>m.dataUrl.startsWith('data:image/jpeg;'))&&
      v.images.length===(innerWidth===393?2:1)&&!JSON.stringify(v).includes('隐去此处')&&!JSON.stringify(v).includes('未授权的手帐名')&&
      !JSON.stringify(v).includes('staged/'))""")
    assert p.input_value('#discussionText').endswith('隐去此处')
    assert all(token in p.inner_text('#postChecks') for token in ['一只','两只','不确定性'])
    if w == 393: capture("forum", ev("aiCalls[aiCalls.length-1]"))
    shot('proposal')
    p.fill('#suggestBody','疑似两只白鹭，能帮忙辨认吗？')
    assert not ev('data.savedWriting')
    p.click('.post-help .keep-answer')
    assert ev("data.savedWriting.length===1&&data.savedWriting[0].body.startsWith('疑似两只')&&!/隐去此处|[.]jpg|data:image|staged/.test(JSON.stringify(data.savedWriting))")
    action('放入草稿')
    assert p.input_value('#discussionText')=='疑似两只白鹭，能帮忙辨认吗？'
    assert p.locator('.film img').count()==2
    tap('so:writePost')
    p.locator('.quill details').last.locator('summary').click()
    p.click('#postHistory button');p.wait_for_selector('#suggestBody')
    ev("back()")
    assert p.input_value('#discussionText').startswith('疑似两只') and ev("!logOps.some(([op])=>['upload','publish','preview'].includes(op))")
    assert not errors,errors
    print(w,'forum, selected media, privacy, history, edit and no publication passed')
    p.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for size in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:
            run(browser,*size)
        browser.close()
