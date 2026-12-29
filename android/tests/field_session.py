"""Offline bridge stress tests. Everything here uses synthetic app data and bundled sample photos."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets
from field_samples import seed, account

out=Path(os.getenv('SESSION_OUT',str(assets.parent/'sessions')))
out.mkdir(exist_ok=True)
bridge=mock+"""
Field.walkState=()=>'';
Field.saveWalk=()=>{};
Field.pickBatch=(id,n)=>{window.ticket=id; window.allowed=n;};
Field.revisitPhoto=(path,id)=>{window.ticket=id;window.revisit=path;};
Field.stopBatch=t=>{window.stopped=t;};
Field.deviceInfo=()=>JSON.stringify({version:'0.5.28',space:2700000000,android:'14',webview:'128.0.0.0'});
Field.capturePermissions=()=>JSON.stringify({camera:true,mic:false});
Field.openAppSettings=()=>window.settings=true;
window.removed=[];
Field.remove=path=>removed.push(path);
window.emitBatch=(state,photo,count=0)=>receive('reviewBatch',JSON.stringify({id:window.ticket,state,count,
 item:photo?{photo,width:1200,height:800,ranks:[[166,202]],targets:[]}:null}));
"""
def test(b,w,h,dark):
    errors=[]
    p=b.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,locale='zh-CN',reduced_motion='reduce')
    p.set_default_timeout(6500)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(bridge)
    p.route('**/*',handler)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def tap(action):
        assert not errors,errors
        p.locator('[data-act="'+action+'"]:visible').last.click()
    def shot(name):
        p.wait_for_timeout(280)
        assert not errors,errors
        assert ev("document.documentElement.scrollWidth<=innerWidth+1&&(!$('.sheet')||$('.sheet').scrollWidth<=$('.sheet').clientWidth+1)"),(w,name)
        p.screenshot(path=out/f'{w}-{name}.png')
    ev("""dark=>{
      const records=['common-kingfisher','mandarin-water','honghu-lotus'].map((path,i)=>({...fresh(),id:'r'+i,photo:path+'.jpg',
        width:1200,height:800,name:['普通翠鸟','鸳鸯','待辨认'][i],place:'PRIVATE PLACE',note:'PRIVATE NOTE'}));
      patch({dark,quiet:true,records,draft:{...fresh(),note:'keep'}});go('focus',true);
    }""",dark)
    shot('focus')
    tap('fs:tray');tap('fs:add')
    assert ev('allowed===8')
    ev("""emitBatch('start',null,3);emitBatch('item','common-kingfisher.jpg');emitBatch('failed');emitBatch('item','mandarin-water.jpg');emitBatch('done')""")
    assert ev("data.reviewQueue.length===2&&data.draft.note==='keep'&&data.records.length===3")
    shot('tray')
    tap('fs:inspect,0')
    assert ev("data.draft.note==='keep'&&data.reviewQueue.length===2")
    tap('fs:add')
    ev("emitBatch('start',null,2);emitBatch('item','local/'+'a'.repeat(36)+'.jpg')")
    tap('fs:stop')
    ev("emitBatch('item','local/'+'b'.repeat(36)+'.jpg');emitBatch('done')")
    assert ev("stopped===ticket&&removed.length===1&&data.reviewQueue.length===3&&Studio.files().has(data.reviewQueue[2].photo)")
    tap('fs:remove,2');tap('fs:confirm')
    assert ev("removed.length===2&&data.reviewQueue.length===2")
    tap('fs:add')
    ev("window.fail=true;emitBatch('item','local/'+'c'.repeat(36)+'.jpg');window.fail=false")
    assert ev("removed.length===3&&data.reviewQueue.length===2&&data.draft.note==='keep'")
    p.reload();p.wait_for_selector('.hero')
    ev("patch({draft:null});go('focus',true)")
    tap('fs:tray')
    ev("window.fail=true")
    tap('fs:inspect,0')
    assert ev('data.reviewQueue.length===2&&!data.draft')
    ev("window.fail=false")
    tap('fs:inspect,0')
    assert ev("page==='identify'&&data.draft.photo==='common-kingfisher.jpg'&&data.reviewQueue.length===1")
    tap('rec:results')
    assert ev("$('.rec-layout').classList.contains('rec-more')")
    shot('results')
    tap('rec:zoom')
    p.wait_for_function("()=>$('.rec-detail img').naturalWidth>0")
    ev("""()=>{
     const s=$('.rec-detail'),r=s.getBoundingClientRect(),y=r.top+r.height/2;
     const point=(t,id,x)=>s.dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:y}));
     s.setPointerCapture=()=>{};
     point('pointerdown',1,90);point('pointerdown',2,150);point('pointermove',2,230);
     point('pointerup',2,230);point('pointerup',1,90);
    }""")
    assert ev("+$('.rec-detail').dataset.scale>2")
    tap('rec:scale');assert ev("+$('.rec-detail').dataset.scale===1")
    tap('close');tap('discard');tap('drop')
    ev("go('focus',true)");tap('fs:tray');tap('fs:again,0')
    ev("emitBatch('item',revisit);emitBatch('done')")
    assert ev("page==='identify'&&data.draft.id==='r2'&&data.draft.note==='PRIVATE NOTE'&&byId('r2').name==='待辨认'")
    tap('discard');tap('drop')
    ev("go('home',true);$('.field-week').scrollIntoView({block:'center'})")
    shot('week')
    tap('lib:day,'+ev('dateNow()'));tap('lib:story')
    assert ev("$('#bookSeparate').checked&&$('#bookRatio').value==='2'&&document.querySelectorAll('.sequence-row').length===3")
    old=ev("$('.sequence-row img').getAttribute('src')")
    tap('sd:laterPhoto.0')
    assert old!=ev("$('.sequence-row img').getAttribute('src')")
    shot('order')
    tap('sd:create');p.wait_for_selector('#artboard[data-ready=yes]')
    assert ev("data.books[0].pages.length===4&&!JSON.stringify(data.books[0]).includes('PRIVATE')")
    ev("go('journal',true)")
    tap('sd:library');p.fill('#lookup','普通翠鸟')
    assert p.locator('#matches button').count()==1
    p.click('#shelf-mode');assert ev("!$('#matches').classList.contains('shelf-grid')")
    tap('close')
    ev("go('user',true)");shot('user')
    p.locator('[data-act="fs:device"]').first.click();shot('device');tap('fs:settings')
    assert ev('settings')
    tap('lib:storage');assert ev("page==='storage'&&!overlay.firstChild")
    ev(seed);ev(account);ev("go('user',true)");tap('so:account')
    tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM');tap('so:pair')
    p.wait_for_function('()=>SocialUI.own()')
    ev("current='r2';go('record',true)")
    tap('fs:discuss');p.click('#draft-observation')
    assert 'PRIVATE' not in p.input_value('#discussionText')
    p.fill('#discussionText','鸟巢坐标 31.123456');tap('so:scaffold')
    p.click('[data-outline="1"]')
    assert p.input_value('#discussionText').startswith('鸟巢坐标 31.123456\n\n体型')
    tap('so:proof')
    assert p.locator('.proof-warning').count()==1
    shot('proof')
    assert ev("!logOps.some(([op])=>['upload','preview','publish'].includes(op))")
    tap('close');tap('so:preview')
    p.wait_for_selector('.preview-post')
    assert ev("!$('#post-progress').textContent") and not errors,errors
    print(w,'batch persistence, ownership, stop, failed writes, pinch, revisit, calendar, journal, search, device, post checks passed',flush=True)
    p.close()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
    for dims in [(393,852,False),(320,568,True),(812,375,False)]:
        test(browser,*dims)
    browser.close()
