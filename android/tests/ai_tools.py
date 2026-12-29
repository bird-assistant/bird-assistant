"""Diagnostic checks must not generate or send any user material."""
import os
from playwright.sync_api import sync_playwright
from fixtures import mock,handler,assets
from field_samples import seed, account

out=assets.parent/'assistant'
out.mkdir(exist_ok=True)
probe="""()=>{
 window.probes=[];
 const base=Field.social;
 Field.social=(op,args,id)=>{
   if(!['writingCaps','findCaps','tripCaps'].includes(op))return base(op,args,id);
   probes.push([op,JSON.parse(args)]);
   const result={version:1,configured:op!=='tripCaps',editorAssistanceVersion:1,editorContextVersion:1,
    editorGoalVersion:1,notesAssistanceVersion:1,asrEnabled:true,textModel:'qwen-plus',
    imageModel:'qwen3-vl-plus',sourceCitations:true,habitatContext:true,placeLookupConfigured:true,model:'qwen-plus',ranges:[10,30,50,80]};
   setTimeout(()=>receive('account'+id,JSON.stringify(window.notReady&&op==='findCaps'?{error:403}:{result})),35);
 };
}"""


def run(browser,w,h,dark):
    p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    p.route('**/*',handler);p.set_default_timeout(6400);p.add_init_script(mock)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed);ev(account);ev(probe)
    if dark:ev("patch({dark:true});render()")
    def tap(id):
        assert not errors,errors
        p.locator('[data-act="'+id+'"]:visible').last.click()
    def shot(name):
        p.wait_for_timeout(290)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert ev("""Array.from(document.querySelectorAll('.ai-hub:not([hidden]) .field-scroll,.ai-hub:not([hidden]) .cell'))
              .every(x=>x.scrollWidth<=x.clientWidth+1)""")
        assert not errors,errors
    tap('user');tap('ai:open');shot('guest')
    tap('ai:status');tap('ai:login')
    assert ev('!probes.length')
    tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM');tap('so:pair')
    p.wait_for_function("()=>SocialUI.own()")
    ev("go('user',true)")
    tap('ai:open');shot('tools')
    assert ev('!probes.length')
    tap('ai:status');p.wait_for_selector('#probeAgain:enabled')
    assert ev("""probes.length===3&&probes.every(([k,a])=>Object.keys(a).length===1&&a.owner===SocialUI.memberId())""")
    assert 'qwen-plus' in p.inner_text('#writingCaps') and 'qwen3-vl-plus' in p.inner_text('#writingCaps')
    assert '未配置' in p.inner_text('#tripCaps')
    shot('status')
    ev('window.notReady=true');p.click('#probeAgain');p.wait_for_selector('#probeAgain:enabled')
    assert '权限' in p.inner_text('#findCaps') and '已配置' in p.inner_text('#writingCaps')
    tap('fp:back')
    tap('ai:history')
    p.wait_for_selector('.ai-hub:not([hidden]) .empty')
    tap('fp:back')
    ev("""()=>{
      const other={owner:'another-account',kind:'帖子帮写',title:'不可见',body:'私人内容',id:'a'};
      patch({savedWriting:[other]});
      AiTools.button(document.querySelector('.ai-hub .field-scroll'),'帖子帮写',()=>['待核对','或许有两只 <img src=x>']);
    }""")
    p.click('.keep-answer');p.click('.keep-answer')
    tap('ai:history')
    assert ev("data.savedWriting.length===2")
    tap('ai:read,0')
    assert '不可见' not in p.inner_text('body') and '<img src=x>' in p.inner_text('body')
    tap('ai:delete');tap('close')
    assert ev('data.savedWriting.length')==2
    tap('ai:delete');tap('ai:confirm')
    p.wait_for_selector('.ai-hub:not([hidden]) .empty')
    assert ev("data.savedWriting.length===1&&data.savedWriting[0].owner==='another-account'")
    tap('fp:back')
    if w==393:
        for act,target in [('story','#bookTitle'),('journal','#logbook'),('forum','#discussionText'),
                            ('notes','[data-act="memo:new"]'),('trip','.trip-reader'),('find','#find-bird')]:
            print('Opening',act)
            tap('ai:'+act)
            p.wait_for_selector(target)
            assert not p.locator('.ai-hub').count() and not errors,errors
            if act=='story':
                tap('sd:create')
                assert p.locator('#bookTitle').count()
                ev("patch({records:['mandarin-water.jpg','common-kingfisher.jpg'].map((photo,i)=>({photo,id:'d'+i,name:'鸟种'+i,date:'2026-09-27',width:900,height:600}))})")
                tap('close');tap('user');tap('ai:open');tap('ai:story')
                tap('sd:check.1');tap('sd:check.0');shot('selection')
                assert p.inner_text('#kit-count')=='2 / 4'
                tap('sd:create');p.wait_for_selector('#proof[data-ready=yes]')
                assert p.is_checked('#expandStory') and ev("!logOps.some(([op])=>op==='journalAI')")
                assert 'kingfisher' in p.locator('.plan-photos img').first.get_attribute('src')
                shot('start');tap('close')
            if act=='find':tap('close')
            if act=='trip':ev('FieldPages.pop(true,true)')
            ev("go('user',true)")
            tap('ai:open')
    print(w,'guest, diagnostics, isolated errors, duplicate save, cancel, per-account history, delete passed')
    p.close()


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for dims in [(393,852,False),(320,568,True),(812,375,False),(664,766,True)]:
        run(b,*dims)
    b.close()
