"""Seeded screen and input regression checks. All bridge responses stay in Chromium."""
import os, base64
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
from field_samples import seed, account
out = assets.parent/'account'
out.mkdir(exist_ok=True)
bridge = """()=>{
 const base=Field.social, me='bird_'+'1'.repeat(32);
 const profile={nickname:'听风',handle:'tide211',bio:'沿岸等鸟，偶尔也画一画。',avatar:'bird-robin',frame:'finch',dm:'friends',bookmarks:'private'};
 const days={today:'2026-12-28',streak:2,total:18,best:6,days:['2026-12-22','2026-12-24','2026-12-26','2026-12-27']};
 window.signals=[];window.identityJpeg={};window.identityReleased=[];window.identityOps=[];let k=0;
 const key=()=>String(++k).padStart(36,'0');
 Field.pickMedia=()=>receive('attachment',key());
 Field.dropPhoto=x=>identityReleased.push(x);
 Field.saveFrame=(id,jpeg)=>{const ref=key();identityJpeg[ref]=jpeg;return ref;};
 const layout={theme:'lake',tags:[],works:[],status:''};
 const showcase={layout,items:[]};
 Field.liveChat=on=>signals.push(on);
 Field.social=(op,args,id)=>{
  const v=JSON.parse(args);
  const user={id:me,profile,renewable:true,sessionSeconds:86400};
  const catalog=['初入鸟林','水岸常客','寻找新羽','晨间同伴','林中之眼'].map((name,i)=>({name,earned:i!==4,
     current:3,goal:5,description:'在不同地点记录鸟类观察'}));
  if(op==='editProfile'){
   Object.assign(profile,v);
   if(v.avatarMedia)profile.avatar='portrait:'+'a'.repeat(32);
  }
  if(['coverPhoto','groupPhoto','upload'].includes(op))identityOps.push(op);
  if(op==='checkIn'){days.checkedIn=true;days.streak++;days.total++;days.days.push(days.today);}
  const result=({member:{profile:{...profile,id:me},posts:[],showcase,registered:true},
    thread:v.id?.startsWith('group_')?{name:'观鸟群',id:v.id,owner:me,members:[{...profile,id:me}],items:[]}:null,
    upload:{id:'a'.repeat(64)},groupPhoto:{avatarVersion:'b'.repeat(64)},reminders:{muted:false},
    coverPhoto:{...showcase,layout:v.layout},login:user,account:user,editProfile:{id:me},growth:{level:4,levelName:'林间行者',xp:79,catalog,featured:['水岸常客']},
    badges:{ok:true},checkIn:days,checkins:days,endSessions:{ok:true},changePass:{ok:true},withdraw:{ok:true},
    mine:{items:[{...publicSample,channel:'post',status:'approved'},{id:'map_'+'d'.repeat(32),channel:'map',status:'pending',title:'荷塘边的小䴙䴘'}]}})[op];
  if(!result)return base(op,args,id);
  setTimeout(()=>receive('account'+id,JSON.stringify(op==='changePass'?{error:400}:{result})),35);
 };
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False),(412,850,True)]:
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(mock)
        def serve(route):
            key=route.request.url.split('/')[-1].split('.')[0]
            data=p.evaluate('(id)=>window.identityJpeg?.[id]',key) if '/staged/' in route.request.url else None
            if data:
                route.fulfill(body=base64.b64decode(data),content_type='image/jpeg')
            elif any(token in route.request.url for token in ['/staged/','/portraits/','/avatar/']):
                route.fulfill(path=assets/'common-kingfisher.jpg',content_type='image/jpeg')
            else:
                handler(route)
        p.route('**/*',serve)
        p.set_default_timeout(5300)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(seed);ev(account);ev(bridge)
        if dark:ev('patch({dark:true});render()')
        def tap(key):
            p.locator('[data-act="'+key+'"]').last.click()
        def shot(name):
            p.wait_for_timeout(320)
            p.screenshot(path=out/f'{w}-{name}.png')
            assert ev("""document.documentElement.scrollWidth<=innerWidth&&
                Array.from(document.querySelectorAll('.sheet,.account-panel,.mine-tools')).every(el=>el.scrollWidth<=el.clientWidth+1)"""),name
            assert not errors,errors
        def save():
            p.click('.account-panel [data-save]')
        tap('user');tap('so:account')
        p.fill('#loginID','bird_21');p.fill('#loginPass','Test.Pass123')
        tap('so:pair');p.wait_for_selector('.linked-profile')
        assert ev('signals.at(-1)===true')
        tap('so:account');shot('center');tap('ac:edit');shot('edit')
        p.fill('#birdHandle','888');save()
        assert ev("document.querySelector('[role=status]').textContent.includes('数字')")
        p.fill('#birdHandle','tide88');p.fill('#birdNick','鹭影')
        p.select_option('#birdSearch','true');save()
        p.wait_for_selector('.account-panel',state='detached')
        assert '鹭影' in p.inner_text('.linked-profile')
        def crop(name):
            p.wait_for_selector('[data-frame=ok]:enabled')
            p.click('[data-frame=turn]')
            shot(name+'-crop')
            p.click('[data-frame=ok]')
            p.wait_for_selector('.identity-review')
            shot(name+'-preview')
            ratio=ev("document.querySelector('.identity-review img').naturalWidth/document.querySelector('.identity-review img').naturalHeight")
            assert abs(ratio-(2.6 if name=='cover' else 1))<0.01,ratio
            assert ev("Object.keys(identityJpeg).length===(identityReleased.length+1)/2")
            p.click('.identity-review .primary')
            p.wait_for_selector('.identity-review',state='detached')
        tap('so:account');tap('so:appearance');tap('so:portraitPhoto')
        p.wait_for_selector('[data-frame=ok]:enabled');p.click('[data-frame=cancel]')
        assert ev("identityReleased.length===1&&!identityOps.length")
        ev("identityReleased=[]")
        tap('so:portraitPhoto');crop('avatar')
        assert ev("identityReleased.length===2&&identityOps.join()==='upload'")
        tap('so:account');tap('fl:me');tap('fl:edit');tap('fl:cover');crop('cover')
        assert ev("identityReleased.length===4&&identityOps.join()==='upload,coverPhoto'")
        tap('back');ev("Flock.act('info,group_'+'3'.repeat(32))")
        tap('fl:settings');tap('fl:avatar');crop('group')
        assert ev("identityReleased.length===6&&identityOps.join()==='upload,coverPhoto,upload,groupPhoto'")
        tap('back')
        # Group photo settings return to the profile. Reopen the account tools.
        assert ev("page==='user'")
        tap('so:account');tap('ac:days');p.wait_for_selector('#checkDays [data-save]');shot('days')
        save();p.wait_for_selector('.signed');shot('signed')
        tap('ac:badges');p.wait_for_selector('[data-pin]');shot('badges')
        for i in [0,2,3]:p.click('[data-pin="'+str(i)+'"]')
        assert p.locator('[data-pin][aria-pressed=true]').count()==3
        save();p.wait_for_selector('.account-panel',state='detached')
        tap('so:account');tap('ac:security');shot('privacy');tap('ac:password');shot('password')
        for i,s in enumerate(['wrong','Possible.123','Possible.123']):p.fill('#pass'+str(i),s)
        save();p.get_by_text('当前密码不正确，请重新输入。').wait_for()
        assert ev("SocialUI.own()&&!$('#pass0').value&&!$('#pass1').value&&!$('#pass2').value")
        tap('close');tap('chat');tap('so:mine');p.wait_for_selector('.mine-tools');shot('mine')
        tap('so:withdraw,1');shot('withdraw');p.click('#withdrawNow')
        p.wait_for_selector('.obs-submission',state='detached')
        tap('so:inbox');p.wait_for_selector('#roomFind')
        p.fill('#roomFind','南');ev("""receive('chatPush',JSON.stringify({type:'ready',owner:SocialUI.memberId()}))""")
        p.wait_for_timeout(250)
        assert ev("document.activeElement===$('#roomFind')&&$('#roomFind').value==='南'")
        p.locator('.room-row').first.click();p.wait_for_selector('#compose');p.fill('#compose','草稿还没写完')
        ev("""()=>{const box=$('#compose');box.setSelectionRange(3,3);window.incoming=true;
         window.notifyTest=owner=>receive('chatPush',JSON.stringify({owner,type:'changed',room:'bird_'+'2'.repeat(32)}));
         notifyTest('wrong')}""")
        p.wait_for_timeout(240)
        assert '湖边见！' not in p.inner_text('.stream')
        ev("for(let i=0;i<4;i++)notifyTest(SocialUI.memberId())")
        p.get_by_text('湖边见！').wait_for()
        assert ev("$('#compose').value==='草稿还没写完'&&$('#compose').selectionStart===3&&document.activeElement===$('#compose')")
        assert ev("logOps.filter(([op])=>op==='thread').length===2")
        shot('received')
        ev("go('user');act('so:account')")
        tap('ac:security');tap('ac:all');shot('disconnect');save()
        p.wait_for_selector(".account-dialog",state="detached");assert ev("!SocialUI.own()")
        assert ev('signals.at(-1)===false') and not errors,errors
        p.close()
        print(w,'profile, check-in, badges, account safety, withdrawal and coalesced live chat passed',flush=True)
    browser.close()
