"""Backup UI checks including multiple picker outcomes and manual verification across restart."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'volumes',w,h,dark)
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    ev("""()=>{
        let books=Array.from({length:12},(_,i)=>Ledger.create([{name:'喜鹊',visits:1,known:1,n:i+1}],
              {theme:i%3,period:'2026-12-12',title:'我的观鸟手帐',dated:true}));
        const capture=Studio.act;
        Studio.act=(cmd)=>{window.readerCmd=cmd;return capture(cmd);};
        const next={books};BookCheck.attach(next,books);
        patch(next);window.baseBooks=JSON.stringify(books);
        go('storage',true);window.given=[];
        Field.shelfRead=()=>JSON.stringify(window.copy);
        window.copy=Shelf.snapshot();
        Field.shelfPlan=r=>{window.last=r;};
        Field.shelfPart=(token,part)=>given.push([token,part]);
        window.reply=(r,more)=>receive('shelfPlan',r+'|'+JSON.stringify(more));
        window.parts={token:'plan',parts:[
            {books:4,records:32,memos:0,files:17,bytes:215555123},
            {books:8,records:0,memos:12,files:7,bytes:171000923}]};
    }""")
    tap('shelf:panel')
    tap('shelf:export')
    assert ev("!!window.last&&given.length===0")
    ev("window.a=last;back()")
    tap('shelf:panel')
    tap('shelf:export')
    ev("reply(a,parts)")
    assert p.locator('.volume-row').count()==0
    ev("reply(last,{error:'手帐 #7 缺少可用素材，请先检查本机素材。'})")
    shot('missing')
    assert not ev("given.length")
    tap('shelf:panel')
    tap('shelf:export')
    ev("reply(last,parts)")
    shot('split')
    tap('shelf:zip,0')
    ev("act('shelf:zip,1')")
    assert ev("given.length===1&&$('.volume-row button').disabled")
    ev("receive('shelfDone','cancel')")
    tap('shelf:zip,0')
    ev("receive('shelfDone','saved')")
    tap('shelf:zip,1')
    ev("receive('shelfDone','failed')")
    assert ev("$('#shelf-volumes').textContent.includes('1 / 2')&&$('.zip-note').textContent.includes('失败')")
    tap('shelf:zip,1')
    ev("receive('shelfDone','saved')")
    assert ev("$('#shelf-volumes').textContent.includes('全部 2 卷')&&JSON.stringify(given.map(a=>a[1]))==='[0,0,1,1]'")
    shot('complete')
    tap('close')
    tap('verify:open')
    assert p.locator('.check-book').count()==12
    tap('verify:read,6')
    p.wait_for_selector('.kit-heading')
    assert ev("page==='readBook'&&readerCmd==='read.6'&&$('.kit-heading').textContent==='我的观鸟手帐'")
    ev('back()')
    tap('verify:toggle,6')
    assert ev("data.reviewImported[6].stamp&&document.querySelectorAll('button[aria-pressed=true]').length>=1")
    assert ev("""()=>{
        const full={reviewImported:data.reviewImported};
        full.filler='.'.repeat(4000000-JSON.stringify({...full,filler:''}).length);
        return !BookCheck.attach(full,[{id:'new'}])&&full.reviewImported===data.reviewImported&&
              full.reviewImported[6].stamp&&JSON.stringify(full).length===4000000;
    }""")
    ev("window.fail=true")
    tap('verify:toggle,9')
    assert ev("!data.reviewImported[9].stamp&&JSON.stringify(data.books)===baseBooks")
    ev("window.fail=false")
    shot('check')
    p.reload()
    p.wait_for_selector('.hero')
    ev("go('storage',true)")
    assert ev("$('.grove-receipt').textContent.includes('1 / 12')")
    ev("""()=>{const books=data.books.slice().reverse();books[5].title='第七本核对';patch({books});render()}""")
    tap('verify:open')
    tap('verify:read,6')
    assert ev("page==='readBook'&&$('.kit-heading').textContent==='第七本核对'")
    ev('back()')
    ev("data.books[5].updatedAt='2027-01-01T02:22:35Z';back();render()")
    assert ev("$('.grove-receipt').textContent.includes('0 / 12')")
    tap('verify:open')
    assert '需复核' in p.locator('[data-act="verify:toggle,6"]').inner_text()
    tap('verify:clear')
    tap('verify:confirm')
    assert ev("!$('.grove-receipt')&&data.books.length===12&&data.reviewImported.length===0")
    ui.close()
    print(w,'Split backup review, cancellation, retry, checklist persistence and manual sign-off passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
