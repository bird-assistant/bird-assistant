"""Solar estimates are illustrative and remain on-device.
June reference at https://www.timeanddate.com/sun/china/beijing?month=6, June 2026.
"""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'daylight',w,h,dark)
    ev,tap,shot,p=ui.ev,ui.tap,ui.shot,ui.page
    ev("""()=>{
      window.netCount=0;
      Field.mapRequest=Field.social=Field.query=()=>netCount++;
      go('plan',true);
    }""")
    assert not p.locator('#daylight button').count()
    assert ev("""()=>{const pos=[39.9042,116.4074],calc=Daylight.solar;
      const sum=calc('2026-06-21',pos),winter=calc('2027-01-01',pos);
      return Math.abs(sum.rise-285)<=3&&Math.abs(sum.set-1186)<=3&&
          winter.rise>sum.rise+140&&winter.set<sum.set-140&&
          !calc('2026-02-29',pos)&&!!calc('2024-02-29',pos)&&!calc('2027-01-01',[89,90])&&
          !calc('2026-06-21',[70,116])&&!calc('2027-01-01',[39,Infinity])&&!calc('2027-01-01',[39,-105])}""")
    ev("""()=>{patch({plan:{where:'清华园 · 荷塘',date:'2027-01-01',point:[40.0,116.32],goal:'鸳鸯',done:[true]}});render()}""")
    shot('link')
    tap('sun:open')
    shot('rise')
    p.locator('.sun-jumps button').nth(2).click()
    tap('sun:less')
    shot('gold')
    chosen=ev("$('.sun-clock output').textContent")
    tap('sun:apply')
    assert ev("planForm().time") == chosen
    assert ev("changedPlan()&&planForm().goal==='鸳鸯'&&planForm().done[0]&&!data.plan.time")
    tap('savePlan')
    assert ev('data.plan.time')==chosen
    ev("""()=>{patch({plan:{...data.plan,hours:4,radius:50,route:{steps:[{action:'看水边',done:true}]}}});go('plan',true)}""")
    tap('sun:open')
    p.locator('.sun-jumps button').nth(0).click()
    tap('sun:apply')
    tap('close')
    ev("back()")
    assert ev("planForm().route.steps[0].done&&!changedPlan()")
    tap('sun:open')
    p.locator('.sun-jumps button').nth(0).click()
    tap('sun:apply')
    tap('sun:confirm')
    assert ev("!planForm().route&&data.plan.route.steps[0].done&&planForm().radius===50&&planForm().hours===4")
    p.fill('#when','2026-06-21')
    assert '04:4' in p.locator('#daylight').inner_text()
    p.fill('#where','另一处')
    assert not p.locator('#daylight button').is_visible() and ev("netCount===0")
    ui.close()
    print(w,'sun times, no network, itinerary changes and persistence passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
