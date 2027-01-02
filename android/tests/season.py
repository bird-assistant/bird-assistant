"""Selected month in local trip evidence, schedule continuity and scope."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'season',w,h,dark)
    ev,tap,shot,p=ui.ev,ui.tap,ui.shot,ui.page
    ev("""()=>{
      const rec={...fresh(),name:'普通翠鸟',place:'荷塘',date:'2024-01-30',point:[40,116.32]};
      const plan={where:'荷塘',date:'2027-01-05',point:[40,116.32],time:'07:51',hours:4,radius:30,goal:'鸳鸯',done:[true],
         route:{steps:[{action:'沿西岸慢行',done:false}]}};
      patch({records:[rec,{...rec,name:'灰喜鹊',point:[34,114]},
         {...rec,name:'白鹭',point:null},{...rec,name:'苍鹭',date:''},
         {...rec,name:'乌鸫',date:'2026-02-28'},
         {...rec,point:[40.01,116.33],date:'2025-01-06'},
         {...rec,name:'红隼',date:'2025-02-30'},{...rec,name:'待辨认'}].map((r,i)=>({...r,id:'f'+i})),plan});
      window.networkCount=0;Field.social=Field.mapRequest=()=>networkCount++;
      go('plan',true);
    }""")
    assert ev("nearbyEvidence(1).length===2&&nearbyEvidence().length===5&&nearbyEvidence(2).length===1")
    tap('trip:evidence')
    assert '地名匹配' in p.locator('.sheet').inner_text() and '灰喜鹊' not in p.locator('.sheet').inner_text()
    p.locator('.trip-season [data-month="1"]').click()
    assert p.locator('.trip-match').count()==2 and '仅按地名' in p.locator('#trip-matches').inner_text()
    tap('trip:choose,0')
    shot('month')
    p.fill('#targetSearch','翠鸟')
    assert p.locator('.trip-match').count()==1 and '2 天' in p.locator('#trip-matches').inner_text()
    p.locator('#trip-count').click()
    assert ev("planForm().time==='07:51'&&!planForm().route&&!!$('.trip-change')&&planForm().goal==='鸳鸯、普通翠鸟'")
    p.fill('#goal','鸳鸯')
    assert ev("planForm().route.steps[0].action==='沿西岸慢行'")
    p.fill('#goal','鸳鸯、白鹭')
    assert ev("networkCount===0&&planForm().radius===30&&planForm().hours===4")
    tap('savePlan')
    assert ev("data.plan.time==='07:51'&&!data.plan.route&&data.plan.goal==='鸳鸯、白鹭'")
    ev("""()=>{go('plan',true);SocialUI.own=()=>true;}""")
    tap('desk:trip')
    assert ev("$('#ask-time').value==='07:51'&&$('#ask-duration').value==='4'&&$('#ask-radius').value==='30'&&networkCount===0")
    ui.close()
    print(w,'month matching, place precision, trip schedule and stale advice checks passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
