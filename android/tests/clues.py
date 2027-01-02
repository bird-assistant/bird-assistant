"""The offline trait finder, comparison and outing handoff."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(b,w,h,dark):
    ui=FieldUI(b,'clues',w,h,dark)
    p,ev,tap,shot=ui.page,ui.ev,ui.tap,ui.shot
    ev("""()=>{patch({records:[{...fresh(),name:'普通翠鸟',latin:birds[892][1],id:'one'}]});go('guide',true)}""")
    shot('cover')
    tap('clue:open')
    tap('clue:seen')
    assert ev("$('.clue-status b').textContent==='符合 1 种'")
    tap('clue:info,892')
    tap('clue:star,892')
    shot('profile')
    tap('clue:choose,892')
    assert ev('star(892)')
    tap('clue:clear')
    tap('clue:stars')
    tap('clue:info,892')
    tap('clue:star,892')
    ev('back()')
    assert ev("$('.clue-status b').textContent==='符合 0 种'")
    tap('clue:clear')
    p.select_option('[data-trait=habitat]',label='湿地')
    tap('clue:picture')
    assert ev("FieldPages.current().clues.filtered.every(b=>b.picture&&b.habitat==='湿地')")
    p.locator('.clue-item [aria-pressed=false]').first.click()
    shot('choose')
    tap('clue:use')
    assert ev("page==='compare'&&document.querySelectorAll('.compare-card').length===2")
    ev('back();go("plan",true)')
    p.fill('#where','湖边')
    p.fill('#goal','白鹭')
    ev("planPoint=[39.98,116.3];planLocation()")
    prior=ev('planForm()')
    tap('clue:open')
    p.fill('#clue-text','Aix galericulata')
    tap('clue:add,166')
    tap('clue:use')
    assert ev("$('#goal').value==='白鹭、鸳鸯'")
    assert ev('planForm()')=={**prior,'goal':'白鹭、鸳鸯'}
    tap('trail:plan')
    tap('trail:plus,1')
    tap('trail:review')
    tap('trail:finish')
    assert ev("records()[0].name==='鸳鸯'&&records()[0].place==='湖边'&&!records()[0].point")
    tap('trail:paper')
    assert p.locator('#sheetTitle').inner_text()=='保留清单的更改？'
    tap('trail:saveAndGo')
    p.wait_for_selector('.ledger-proof canvas')
    assert ev("data.plan.goal==='白鹭、鸳鸯'&&data.plan.where==='湖边'")
    ui.close()


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
    print('Guide search, bookmark toggle, trait filters, comparison and preserving the plan before journal passed')
