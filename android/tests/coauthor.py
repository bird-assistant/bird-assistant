"""Drive the real editor with a controlled provider. Never call a deployed AI service."""
import os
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
    tap('so:pair');p.wait_for_selector('.avatar-entry')
    ev("go('journal',true)")
    tap('sd:new');p.fill('#bookTitle','未授权的手帐名');tap('sd:create');p.wait_for_selector('#artboard[data-ready=yes]')
    tap('sd:text');p.fill('#kitBody','清晨先见到两只白鹭。');tap('sd:write')
    tap('sd:pages');tap('sd:add');p.wait_for_selector('#artboard[data-ready=yes]')
    tap('sd:text');p.fill('#kitBody','午后，疑似两只白鹭。');tap('sd:write')
    p.wait_for_selector('#artboard[data-ready=yes]')
    # journal-test
    ev("go('chat',true)");tap('so:compose')
    p.fill('#discussionTitle','荷塘');p.fill('#discussionText','疑似两只白鹭。隐去此处')
    for n in range(2):
        tap('so:attach');tap('so:pick,photo')
        p.wait_for_selector(f'.film img[alt="已选图片 {n+1}"]')
    shot('composer')
    tap('so:writePost');p.fill('#writeSource','疑似两只白鹭。')
    p.click('[data-mode="2"]');p.click('[data-photo="0"]')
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
    assert p.locator('.quill-warning').count()>=2
    shot('proposal')
    p.fill('#suggestBody','疑似两只白鹭，能帮忙辨认吗？')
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
