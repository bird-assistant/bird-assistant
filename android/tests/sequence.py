"""Chronological and manual ordering are reversible and reach the rendered book."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(b,w,h):
    ui=FieldUI(b,'sequence',w,h,w==320,'no-preference' if w==393 else 'reduce')
    p,ev,tap,shot=ui.page,ui.ev,ui.tap,ui.shot
    ev("""()=>{patch({records:['common-kingfisher','mandarin-water','honghu-lotus','summer-palace'].map((src,i)=>({
         ...fresh(),photo:src+'.jpg',width:956,height:723,id:'r'+i,name:['翠羽停枝','湖上的鸳鸯','荷塘','湖畔'][i],
         date:['2026-12-20','2026-12-18','2026-12-20',''][i],observedTime:['15:15','08:21','10:00',''][i]}))});
         go('journal',true);act('sd:new.smart')}""")
    for i in range(4):
        tap('sd:check.'+str(i))
    p.wait_for_timeout(280)
    order="Array.from(document.querySelectorAll('.kit-picks [data-order]'),e=>+e.dataset.order)"
    assert ev(order)==[1,2,3,4]
    p.click('.sequence-sort')
    assert ev(order)==[3,1,2,4]
    p.click('.sequence-undo')
    assert ev(order)==[1,2,3,4]
    tap('sd:earlierPhoto.1')
    assert ev(order)==[2,1,3,4]
    tap('sd:laterPhoto.0')
    assert ev(order)==[1,2,3,4]
    ev("$('#book-sequence').scrollIntoView({block:'center'})")
    p.wait_for_timeout(240)
    shot('reorder')
    assert ev("$('#toast').offsetHeight<90")
    first=p.locator('.sequence-grip').first.bounding_box()
    last=p.locator('.sequence-grip').last.bounding_box()
    x=first['x']+25
    p.mouse.move(x,first['y']+22)
    p.mouse.down()
    p.mouse.move(x,last['y']+18,steps=12)
    p.mouse.up()
    assert ev(order)==[4,1,2,3],(w,ev(order))
    tap('sd:proof')
    p.wait_for_selector('#edition-save:enabled',timeout=6500)
    assert ev("$('.edition-strip img').src.endsWith('mandarin-water.jpg')")
    tap('edition:back')
    assert ev(order)==[4,1,2,3]
    ui.close()


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852),(320,568),(812,375)]:
        check(b,*size)
    b.close()
    print("Journal selection, arrow moves, drag, time sort, undo, preview order passed")
