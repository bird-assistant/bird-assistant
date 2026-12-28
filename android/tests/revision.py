"""Real packaged editor against the paired-account mock. Simulate a stale post and an IME resize."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import fixtures

from field_samples import seed, account

here=Path(__file__).parent
alignment=(here/'alignment.js').read_text()
out=fixtures.assets.parent/'revision'
out.mkdir(exist_ok=True)
setup="""()=>{
 Object.assign(publicSample,{status:'approved',canPinReplies:true,anonymous:true});
 const sample=publicSample;
 window.suffix='\\n\\n── 摄影参数（作者填写） ──\\nISO：160';
 window.editRecord={id:sample.id,version:'a'.repeat(64),status:'approved',anonymous:true,title:sample.title,
  body:sample.body+suffix,nickname:'听风',publishedName:'匿名鸟友',attributionLock:'',canEmptyBody:false};
 const server=Field.social;
 Field.social=(op,json,t)=>{
  const v=JSON.parse(json);
  if(!['editPost','revisePost','pinReply'].includes(op))return server(op,json,t);
  logOps.push([op,v]);
  const result=op==='editPost'?editRecord:op==='pinReply'?{pinnedReply:v.on?{...sample.replies[0],pinned:true}:null}:
   {changed:true,id:v.id,status:'pending'};
  const reply=()=>receive('account'+t,JSON.stringify(window.stale?{error:409}:{result}));
  if(window.holdEdit&&op==='editPost'){window.resumeEdit=reply;return;}
  setTimeout(reply,14);
 };
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False)]:
        p=browser.new_page(viewport=dict(width=w,height=h),locale='zh-CN',is_mobile=True,has_touch=True)
        p.set_default_timeout(7200)
        errors=[]
        p.on('pageerror',lambda exc:errors.append(str(exc)))
        p.route('**/*',fixtures.handler)
        p.add_init_script(fixtures.mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        wait=p.wait_for_selector
        wait('.hero')
        ev=p.evaluate
        ev(seed);ev(account);ev(setup)
        if dark:ev("patch({dark:true});render()")
        def press(a):p.locator('[data-act="'+a+'"]').first.click()
        def so(a):press('so:'+a)
        def shot(name):
            p.wait_for_timeout(210)
            assert ev('document.documentElement.scrollWidth<=innerWidth+1')
            assert not ev(alignment)['issues'],ev(alignment)
            p.screenshot(path=out/f'{w}-{name}.png')
        press('chat');press('connect');wait('.feed-entry')
        so('inbox');p.click('[data-act="so:auth,pair"]');wait('#pairCode')
        p.fill('#pairCode','A3B4C5D6E7F8');so('pair');wait('.feed-entry')
        so('compose');p.fill('#discussionText','另一篇尚未发布的讨论')
        press('back');so('mine');wait('[data-act="so:revise,0"]')
        shot('mine')
        ev('window.holdEdit=true');so('revise,0');so('latest');ev('resumeEdit()')
        assert ev("page==='chat'&&!Revision.active()")
        ev('window.holdEdit=false');so('mine');wait('[data-act="so:revise,0"]')
        so('revise,0');wait('.revision')
        assert 'ISO' not in p.input_value('#discussionText')
        p.fill('#discussionText','最后一抹夕阳映在水面上，两只鸳鸯并排游过芦苇。')
        p.locator('#discussionText').blur();shot('edit')
        so('compareRevision');wait('.sheet');press('close')
        press('back');wait('.sheet');press('close')
        p.fill('#discussionText','观察记录\n'*45+'最后一行')
        if h>450:
            p.set_viewport_size(dict(width=w,height=h-224));p.wait_for_timeout(420)
            rect=p.locator('#discussionText').bounding_box()
            assert rect['y']>=-1 and rect['y']+rect['height']<h-222,rect
            assert ev("((t)=>t.scrollHeight-t.scrollTop-t.clientHeight<=3)($('#discussionText'))")
            shot('keyboard');p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(300)
        p.fill('#discussionText','改好的一段话')
        so('signature');so('confirmRevision');wait('.sheet')
        assert '听风' in p.inner_text('.sheet')
        ev('window.stale=true');so('saveRevision');wait('[data-act="so:reloadRevision"]')
        press('close');assert p.input_value('#discussionText')=='改好的一段话'
        ev('window.stale=false');so('confirmRevision');so('saveRevision');wait('[data-act="so:revise,0"]')
        assert ev("logOps.filter(x=>x[0]==='revisePost').every(([,a])=>a.confirm_attribution&&!a.anonymous&&a.body==='改好的一段话'+suffix)")
        ev("editRecord.attributionLock='与地图鸟讯共用署名';publicSample.status='pending'")
        so('mine');wait('[data-act="so:revise,0"]');so('revise,0');wait('.locked')
        assert not p.locator('[data-act="so:signature"]').count()
        p.fill('#discussionTitle','修改后放弃');press('back');so('discardRevision')
        ev("publicSample.status='approved'")
        so('latest');wait('.feed-entry');press('post:0');wait('.discussion')
        press('th:pin,0');wait('.who em');p.locator('#comment-0').scroll_into_view_if_needed()
        assert ev("network[netPage].replies[0].pinned")
        shot('pin')
        assert ev("$('#toast').getBoundingClientRect().bottom<$('.reply-dock').getBoundingClientRect().top")
        press('th:pin,0');wait('[data-act="th:pin,0"][aria-pressed=false]')
        press('back');so('compose');assert p.input_value('#discussionText')=='另一篇尚未发布的讨论'
        assert not errors,errors
        print('Passed author edit, disclosure, attachments, stale guard, pinning and draft isolation',w)
        p.close()
    browser.close()
