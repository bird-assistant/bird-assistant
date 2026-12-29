"""Review before insertion, no automatic publication, no unselected note metadata."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
from field_samples import seed, account

out=assets.parent/'writing'
out.mkdir(exist_ok=True)
setup="""()=>{
 const base=Field.social;
 window.questions=[];window.heard=[];
 Field.pickMedia=()=>{throw Error("unexpected picker")};
 Field.social=(op,args,id)=>{
  if(op==='prose'){
   const sent=window.proseInput=JSON.parse(args);
   const result={version:3,requestId:sent.requestId,changes:[{kind:'text',id:'passage',body:'晨光里，两只白鹭在荷塘边觅食。'}],
     explanations:[{index:0,reason:'按观察顺序叙述，保留原文中的数量。',sources:['goal']}],warnings:[]};
   return setTimeout(()=>receive('account'+id,JSON.stringify({result})),25);
  }
  if(op!=='noteAnswer')return base(op,args,id);
  const brief=JSON.parse(args);questions.push(brief);
  const result={requestId:brief.requestId,answer:'记录中有两只白鹭。',insufficient:false,warnings:[],
    citations:[{sourceId:'n1',quote:window.forged?'额外消息':'两只白鹭'}]};
  setTimeout(()=>receive('account'+id,JSON.stringify({result})),40);
 };
 Field.speech=requestId=>{
  heard.push(requestId);
  receive('speech',JSON.stringify({requestId,pending:true}));
  receive('speech',JSON.stringify({requestId:'wrong',text:'这段已过期'}));
  setTimeout(()=>receive('speech',JSON.stringify({requestId,text:'东岸'})),90);
 };
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False),(412,850,True)]:
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.route('**/*',handler)
        p.set_default_timeout(6000)
        p.add_init_script(mock)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(seed);ev(account);ev(setup)
        if dark:ev('patch({dark:true});render()')
        def tap(key):
            p.locator('[data-act="'+key+'"]:visible').last.click()
        def shot(name):
            p.wait_for_timeout(280)
            p.screenshot(path=out/f'{w}-{name}.png')
            assert ev("Array.from(document.querySelectorAll('.writing,.writing-content,.memo-content')).every(el=>el.scrollWidth<=el.clientWidth+1)")
            assert not errors,errors
        def listen(field):
            tap('writeCloud:'+field)
            p.click('.writing-content .primary')
            p.wait_for_selector('.writing-content textarea')
            assert p.input_value('.writing-content textarea')=='东岸'
        tap('chat');tap('connect');tap('so:account');tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM')
        tap('so:pair');p.wait_for_selector('.avatar-entry')
        tap('user');tap('lib:notes');tap('memo:new')
        p.fill('#memoBody','清晨两只白鹭。保密信息')
        ev("$('#memoBody').setSelectionRange(0,7)")
        tap('writeCloud:ask')
        p.fill('#askText','今天早上看到了几只？');shot('ask')
        ev('window.forged=true');p.click('#askNow')
        p.get_by_text('无法核实摘录，请检查文字或重试。').wait_for()
        ev('window.forged=false');p.click('#askNow');p.wait_for_selector('.writing blockquote')
        assert ev("questions.every(q=>q.sources.length===1&&q.sources[0].text==='清晨两只白鹭。'&&!JSON.stringify(q).includes('保密'))")
        assert p.input_value('#memoBody')=='清晨两只白鹭。保密信息'
        p.click('.writing-ref summary')
        assert p.inner_text('.writing-ref mark')=='两只白鹭'
        shot('citations')
        p.click('.ask-follow .keep-answer')
        assert ev("data.savedWriting[0].body==='记录中有两只白鹭。'&&!JSON.stringify(data.savedWriting).includes('保密信息')")
        p.click('.ask-follow button:first-child')
        assert p.input_value('#askText')==''
        p.click('.ask-starters button:nth-child(2)')
        assert '行为' in p.input_value('#askText')
        assert p.input_value('[aria-label="摘录 1"]')=='清晨两只白鹭。'
        p.click('#askNow');p.wait_for_selector('.writing blockquote')
        assert ev('questions.length===3&&questions[2].requestId!==questions[1].requestId&&questions[2].sources[0].text===questions[1].sources[0].text')
        assert ev('!JSON.stringify(questions[2]).includes("记录中有")')
        p.click('.writing-content .primary')
        assert p.input_value('#memoBody').endswith('\n\n记录中有两只白鹭。')
        ev("$('#memoBody').setSelectionRange(2,2)")
        listen('memoBody');shot('dictation')
        p.click('.writing-content .primary')
        assert p.input_value('#memoBody').startswith('清晨东岸两只白鹭')
        tap('memo:close')
        assert ev("data.memos.some(m=>m.body.includes('清晨东岸'))")
        tap('back');ev("go('chat',true)")
        tap('so:inbox');p.locator('.room-row').first.click();p.fill('#compose','我们在见')
        ev("$('#compose').setSelectionRange(3,3)")
        tap('so:attach');shot('tools');listen('compose')
        assert p.input_value('#compose')=='我们在见'
        p.click('.writing-content .primary')
        assert p.input_value('#compose')=='我们在东岸见'
        tap('so:attach');listen('compose');ev("back()")
        assert p.input_value('#compose')=='我们在东岸见'
        assert ev("!logOps.some(([op])=>op==='send')&&!document.querySelector('.writing-shade')")
        ev("go('journal',true)")
        tap('sd:new');p.fill('#bookTitle','私密手帐名');tap('sd:create');p.wait_for_selector('#artboard[data-ready=yes]')
        tap('sd:text');p.fill('#kitBody','先见到两只白鹭。');tap('sd:write')
        tap('sd:pages');tap('sd:add');p.wait_for_selector('#artboard[data-ready=yes]')
        tap('sd:text');p.fill('#kitBody','清晨，荷塘边两只白鹭在吃东西。')
        tap('writeCloud:polish');p.select_option('#proseGoal','story')
        p.click('.writing-ref summary');p.check('.writing-ref input');shot('journal')
        p.click('#proseNow')
        p.wait_for_selector('[aria-label="待插入文字"]')
        assert ev("""proseInput.goal.task==='story'&&proseInput.context.pages.length===1&&proseInput.goal.keepTypography&&
          !JSON.stringify(proseInput).includes('私密手帐名')&&proseInput.elements[0].text===$('#kitBody').value""")
        shot('proposal');p.click('.writing-content .primary')
        assert p.input_value('#kitBody').startswith('晨光里')
        assert not ev("JSON.stringify(data.books).includes('晨光里')")
        tap('sd:write')
        assert ev("JSON.stringify(data.books).includes('晨光里')")
        p.close()
        print(w,'selected excerpt, false citation, note persistence, dictation, position and cancel passed',flush=True)
    browser.close()
