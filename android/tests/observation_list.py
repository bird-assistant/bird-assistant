"""Large observation lists, quick actions and returning to the right row."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    ui=FieldUI(browser,'archive',393,852)
    p,ev,tap,shot=ui.page,ui.ev,ui.tap,ui.shot
    ev("""()=>{data.records=Array.from({length:10000},(_,i)=>({...fresh(),name:i%3===0?'普通翠鸟':'白头鹎',note:'湖心的石头',
        date:Creek.today(),id:'r'+i,quantity:i%5+1,place:'荷塘'}));
        data.records[9999].name='最后一条';go('journal',true)}""")
    assert ev("document.querySelectorAll('#items .cell').length===32")
    p.fill('#filter','翠鸟')
    assert ev("$('#count').textContent==='共 3333 条'&&document.querySelectorAll('#items .cell').length===32")
    ev("$('#more-observations').scrollIntoView({block:'end'})")
    p.locator('#items .cell').nth(63).wait_for(state='attached')
    p.locator('[data-act="open:r147"]').scroll_into_view_if_needed()
    before=ev("scrollY")
    tap('open:r147')
    assert ev("page==='record'&&current==='r147'")
    ev("back()")
    assert ev("document.querySelectorAll('#items .cell').length===64&&filter==='翠鸟'")
    assert abs(before-ev("scrollY"))<4
    p.fill('#filter','最后一条')
    assert ev("document.querySelectorAll('#items .cell').length===1")
    ev("data.records=data.records.slice(0,92);data.records[0].photo='common-kingfisher.jpg';filter='';render()")
    first=p.locator('#items .cell').first
    first.scroll_into_view_if_needed()
    first.click(delay=600)
    p.wait_for_selector('#log-menu')
    shot('options')
    tap('logs:pin,r0')
    assert ev("data.records[0].fav&&!!$('#items .saved')")
    tap('only')
    assert ev("document.querySelectorAll('#items .cell').length===1")
    ev("act('logs:menu,r0')")
    tap('logs:date,r0')
    assert ev("page==='calendar'&&document.querySelectorAll('.month-list .cell').length===32")
    ev("window.IntersectionObserver=undefined;render()")
    tap('logs:more')
    assert ev("document.querySelectorAll('.month-list .cell').length===64")
    ev("patch({records:records().map(r=>({...r,photo:'mandarin-water.jpg',name:'待辨认'}))});go('focus',true)")
    tap('fs:tray')
    assert p.locator('[data-act^="fs:again"]').count()==20
    tap('fs:older')
    assert p.locator('[data-act^="fs:again"]').count()==40
    ui.close()
    browser.close()
    print('10,000 synthetic rows, saved scroll, long press, dynamic and manual paging passed')
