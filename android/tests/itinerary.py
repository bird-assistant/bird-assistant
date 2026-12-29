"""No network. Exercise the packaged planner, including the round trip through local storage."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out=assets.parent/'itinerary'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for width,height in [(320,568),(393,852),(812,375)]:
        p=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
        p.set_default_timeout(5500)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',handler)
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        def tap(action):
            p.locator('[data-act="'+action+'"]:visible').last.tap()
        ev("""()=>{
         online=true;SocialUI.memberId=()=>'x';SocialUI.own=()=>true;
         window.requests=[];
         SocialUI.call=async(op,v)=>{
          if(op!=='tripPlan')throw Error(op);
          requests.push(v);
          return {turn:'turn-secret',engine:'dashscope',model:'qwen-plus',answer:'从 P7 开始。',
            brief:{headline:'清晨的湖畔',reasons:['可看浅水区'],preparation:['携带望远镜'],watchFor:[],uncertainty:['鸟群可能移动']},
            stages:[{time:'07:27',action:'到 P7 集合'},{time:'08:00',action:'沿水岸向东'}],
            referenceMap:[{id:'P7',name:'西岸公园',point:{latitude:40,longitude:116.3}}]};
         };
         patch({places:[{name:'湖畔',p:[40.01234,116.32123]}],dark:innerWidth===320});
         go('plan')
        }""")
        p.locator('input.task').first.check()
        p.fill('#goal','鸳鸯')
        tap('trip:consult');tap('trip:consultAt,0')
        ev("$('#ft-date').value=FieldKit.finderDates().lastDay")
        p.fill('#ft-time','07:27')
        p.select_option('#ad-hours','3')
        p.fill('.ad-input textarea','private-question')
        tap('ad:ask');p.wait_for_selector('.ad-turn')
        assert ev("requests.length===1&&requests[0].startMinute===27&&requests[0].latitude===40")
        assert ev("!JSON.stringify(data.fieldTrips).includes('40.01234')&&!data.fieldTrips[0].turns[0].conditions")
        tap('ad:toggle')
        p.fill('#ft-time','08:45')
        tap('ad:keep,0')
        assert ev("planForm().time==='07:27'&&planForm().done[0]&&!data.plan")
        assert '西岸公园' in p.inner_text('#plan-route') and 'P7' not in p.inner_text('#plan-route')
        p.locator('.route-step').first.check()
        p.fill('#goal','苍鹭')
        assert ev("!planForm().route")
        p.fill('#goal','鸳鸯')
        assert ev("planForm().route.steps[0].done")
        tap('savePlan')
        assert ev("data.plan.route.steps.length===3&&!/private-question|turn-secret/.test(JSON.stringify(data.plan))")
        p.reload();p.wait_for_selector('.hero')
        tap('plan');p.wait_for_selector('.route-paper')
        assert ev("planForm().route.steps[0].done&&!changedPlan()&&planForm().hours===3")
        p.locator('.route-paper').scroll_into_view_if_needed()
        p.wait_for_timeout(340)
        p.screenshot(path=out/f'route-{width}.png')
        assert ev("document.documentElement.scrollWidth<=innerWidth+1")
        tap('trip:consult')
        assert ev("$('#ft-time').value==='07:27'&&$('#ad-hours').value==='3'")
        ev("back()")
        p.fill('#where','新的地点')
        assert ev("!planForm().route&&data.plan.route.steps.length===3&&changedPlan()")
        assert not errors,errors
        p.close()
        print(width,'itinerary fields, selected answer, no transcript, persistence and stale route passed')
    browser.close()
