"""Run with CHROME set to a Chromium executable. All records and accounts are synthetic."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock, assets
from field_samples import seed, account

out=assets.parent/'creek'
out.mkdir(exist_ok=True)
sessions=account.replace('pair:{id:me','''checkins:{today:"2026-12-31",days:[],total:0,streak:0,best:0},
 checkIn:{today:"2026-12-31",days:["2026-12-31"],total:1,streak:1,best:1,checkedIn:true},
 growth:{featured:[],catalog:[],level:1,xp:20,levelName:"profile"},login:{id:me,profile:{nickname:"测试"}},pair:{id:me''')

def check(browser,w,h,dark):
    errors=[]
    p=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,
                       locale='zh-CN',reduced_motion='reduce')
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.set_default_timeout(3900)
    p.add_init_script(mock)
    p.route('**/*',handler)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def tap(key):
        assert not errors,errors
        p.locator('[data-act="'+key+'"]:visible').last.click()
    def shot(name):
        assert not errors,errors
        p.screenshot(path=out/f'{w}-{name}.png')
        assert ev("document.documentElement.scrollWidth<=innerWidth+1&&(!$('.sheet')||$('.sheet').scrollWidth<=$('.sheet').clientWidth+1)"),(w,name)
    ev(seed);ev(sessions)
    ev("d=>{patch({dark:d});go('user',true)}",dark)
    tap('creek:stamp')
    ev("go('calendar',true)")
    tap('lib:today')
    assert ev("data.localStamps.length===1&&!!$('.creek-checked')&&!SocialUI.own()")
    shot('calendar')
    ev("go('help',true)")
    p.fill('#creek-help','签到')
    assert p.locator('details.faq:visible').count()>0
    p.fill('#creek-help','xyz111')
    assert p.locator('details.faq:visible').count()==0
    ev("go('home',true)")
    tap('creek:trip')
    p.wait_for_selector('.ad-form')
    shot('trip')
    ev("FieldPages.pop(true,true);go('focus',true)")
    ev("""()=>{
      const ranks=[[166,212],[567,52]];
      receive('photo',JSON.stringify({photo:'mandarin-water.jpg',width:1600,height:900,ranks,
        targets:[{x:.1,y:.2,w:.7,h:.7,ranks},{x:.87,y:.4,w:.12,h:.28,ranks:[[567,142]]}]}))
    }""")
    tap('pick:166');tap('creek:noDate')
    p.fill('#note','同一画面两只鸟')
    shot('review')
    tap('rec:next')
    assert ev("data.draft.target===1&&!data.draft.date&&!data.draft.observedTime")
    tap('pick:567')
    assert ev("data.draft.name==='鸳鸯、苍鹭'&&data.draft.note==='同一画面两只鸟'")
    tap('creek:now')
    ev("saveForm()")
    assert ev("data.draft.observedTime.length===5&&data.draft.date===Creek.today()")
    ev("go('focus',true);PhotoIntake.launch('album')")
    tap('fs:keepNew')
    assert ev("data.draft.note==='同一画面两只鸟'&&data.reviewQueue.length===1")
    ev("""()=>{
      Field.shelfScan=()=>receive('shelfScan',JSON.stringify({missing:[],photos:[{photo:'common-kingfisher.jpg',width:320,height:240}]}));
      window.attempt=0;Field.revisitPhoto=(photo,id)=>{
       const state=++window.attempt===1?'failed':'item';
       receive('reviewBatch',JSON.stringify({id,state,item:state==='item'?{photo,ranks:[[166,231]]}:null}));
       receive('reviewBatch',JSON.stringify({id,state:'done'}));
      };
      patch({draft:null,reviewQueue:[]});go('storage',true)
    }""")
    tap('shelf:scan');tap('shelf:peek,0');tap('shelf:defer,0');tap('fs:inspect,0')
    assert ev("data.reviewQueue.length===1&&data.reviewQueue[0].recovered")
    tap('fs:inspect,0')
    assert ev("page==='identify'&&data.reviewQueue.length===0&&data.draft.photo==='common-kingfisher.jpg'&&!data.draft.date")
    ev("""()=>{
      patch({draft:null});go('home',true);
      window.pickedBird=birds.findIndex(b=>callIndex[b[4].id]>1);
      window.playLog=[];online=false;
      Field.playGuide=(id,i,t)=>{playLog.push([id,i]);receive('guideAudio',t+'|playing')};
      Field.stopGuide=()=>playLog.push('stop');
      FieldPages.bird(BirdIndex.all()[pickedBird]);
    }""")
    i=str(ev('pickedBird'))
    tap('creek:calls,'+i);tap('creek:play,'+i+',0')
    assert not ev('playLog.length')
    ev("online=true");tap('creek:play,'+i+',1');shot('calls')
    assert ev("playLog[0][1]===1&&$('#call-state').textContent.includes('正在播放')")
    tap('close')
    assert ev("playLog[1]==='stop'")
    ev("FieldPages.pop(true,true);go('user',true)")
    if w==320:
        tap('ai:open');tap('ai:forum')
    else:tap('so:days')
    if w==393:tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM')
    else:p.fill('#loginID','demo');p.fill('#loginPass','dummy-only')
    tap('so:pair')
    p.wait_for_function('()=>SocialUI.own()')
    if w==320:
        p.wait_for_selector('#postScope')
        assert ev("page==='composePost'&&!logOps.some(x=>x[0]==='forumWriting')")
    else:
        p.wait_for_selector('#checkDays [data-save]')
        p.locator('#checkDays [data-save]').click()
        p.wait_for_selector('#checkDays .signed')
        assert (p.locator('[data-act="ac:badges"]:visible').count()>0)==(w!=393)
    shot('destination')
    p.close()
    print(w,'check-in, help, trip, multi-target, capture recovery, calls and login redirect passed',flush=True)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:check(b,*size)
    b.close()
