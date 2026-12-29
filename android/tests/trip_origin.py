"""Outing list / adviser / bookmark / map round trips must not mutate the saved plan."""
import os
from fixtures import mock, handler, assets
from playwright.sync_api import sync_playwright
out=assets.parent/'trip-origin'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h in [(320,568),(393,852),(812,375),(673,791)]:
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(8000)
        p.route('**/*',handler)
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev("""()=>{
         window.calls=[];
         Field.locate=()=>calls.push('gps');
         Field.social=()=>calls.push('send');
         Field.mapRequest=()=>calls.push('map');
         patch({places:[{name:'西湖西岸的芦苇荡与荷花池',p:[30.235,120.1336]}],dark:innerWidth===673});
         go('plan');
        }""")
        def tap(action):
            p.locator('[data-act="'+action+'"]:visible').last.tap()
        def shot(name):
            p.wait_for_timeout(370)
            assert ev('document.documentElement.scrollWidth<=innerWidth+1')
            p.screenshot(path=out/f'{w}-{name}.png')
        tap('geo:pickPlan');tap('back')
        assert not ev('changedPlan()')
        p.fill('#goal','鸳鸯、普通翠鸟')
        p.locator('label.row').first.tap()
        assert ev('planForm().done[0]')
        tap('trip:consult')
        shot('origin')
        tap('trip:consultAt,0')
        p.wait_for_selector('#ad-goal')
        assert ev("FieldPages.current().s.birds.length===2 && $('#ad-goal').value==='鸳鸯、普通翠鸟'")
        shot('advisor')
        tap('ad:save')
        assert ev("planForm().done[0] && planPoint[0]===30.235 && changedPlan() && !data.plan")
        shot('plan')
        p.fill('#where','另一处')
        tap('trip:consult');tap('geo:pickPlan,consult');tap('back')
        assert ev("!FieldPages.active()&&!planPoint && planForm().done[0]")
        tap('trip:consult');tap('geo:pickPlan,consult');tap('geo:use')
        p.wait_for_selector('#ad-goal')
        assert ev("planPoint && !data.plan && !calls.length")
        ev('back()')
        assert ev("planForm().done[0] && changedPlan()")
        tap('savePlan')
        assert ev('data.plan.point && data.plan.done[0] && !data.plan.consult && !calls.length')
        assert not errors,errors
        print(w,'saved location, advisor, map cancel, confirmation, no unsolicited GPS or network passed',flush=True)
        p.close()
    browser.close()
