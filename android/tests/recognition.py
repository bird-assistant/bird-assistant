"""Recognition UI with a synthetic bridge. Does not use the camera, microphone or network."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

shots = assets.parent / 'recognition'
shots.mkdir(exist_ok=True)
multi = """() => {
  const ranks=[[166,210],[567,27],[107,2]];
  receive('photo', JSON.stringify({photo:'mandarin-water.jpg',width:1600,height:900,ranks,
    targets:[{x:.1,y:.2,w:.7,h:.7,ranks},{x:.96,y:.91,w:.025,h:.05,ranks:[[567,40]]}]}));
}"""

def review(browser, w, h, dark):
    p=browser.new_page(viewport=dict(width=w, height=h),is_mobile=True,has_touch=True,reduced_motion='reduce')
    errors=[]
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(4500)
    p.route('**/*',handler)
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def click(action, scope=''):
        p.locator(f'{scope} [data-act="{action}"]').first.click()
    def drop():
        click("discard")
        click("drop")
    ev("() => {patch({dark:"+str(dark).lower()+"});act('focus')}")
    if dark:
        p.add_style_tag(content='body{font-size:20px} small{font-size:16px}')
    ev(multi)
    assert ev("""()=>{
      const buttons=document.querySelectorAll('.rec-actions>button');
      const [a,b]=Array.from(buttons,n=>n.getBoundingClientRect());
      return b.left-a.right>=7.9 && b.right<=innerWidth && Math.abs(a.width-b.width)<1 &&
        a.top===b.top && a.height>=44 && b.height>=44;
    }"""), (w,h,dark)
    p.locator('.target-frame img').first.evaluate('node => node.decode()')
    assert ev("document.querySelector('.target-frame img').naturalWidth>0")
    p.wait_for_timeout(180)
    assert ev("""() => {
      const rect=s=>document.querySelector(s).getBoundingClientRect(), im=rect('.target-frame img'),
            b=rect('.target-frame button'), a=rect('.rec-actions'), t=rect('.targets');
      return Math.abs(b.left-im.left-im.width*.1)<1 && Math.abs(b.top-im.top-im.height*.2)<1 &&
        Math.abs(b.width-im.width*.7)<1 && im.height>50 && t.bottom<=innerHeight &&
        a.bottom<=innerHeight && rect('.rec-scroll').height>78 &&
        document.documentElement.scrollWidth<=innerWidth;
    }"""),(w,h,dark)
    p.screenshot(path=shots/f'{w}-{"dark" if dark else "light"}.png')
    click('target:1','.targets')
    assert ev("data.draft.target===1&&data.draft.ranks[0][0]===567")
    assert '把握较低' in p.locator('.rec-scroll').inner_text()
    click('pick:567')
    p.fill('#note','同一画面两只鸟')
    click('rec:review')
    click('target:0','.targets')
    click('lib:shortlist')
    assert p.locator('.compare-card').count()==3
    click('pick:166')
    assert ev("data.draft.name==='鸳鸯、苍鹭'&&data.draft.note==='同一画面两只鸟'")
    click('rec:review')
    click('rec:undo')
    click('rec:finish')
    assert ev("data.draft.name==='苍鹭'&&data.draft.latin===birds[567][1]")
    click('rec:review')
    click('rec:zoom')
    click('rec:scale')
    assert ev("document.querySelector('.rec-detail').dataset.scale==='3'")
    click('close')
    ev("""() => {Field.classifyRegion=(photo,box,ticket)=>{
      window.region=JSON.parse(box);window.id=ticket;
      receive('region',JSON.stringify({ticket:ticket-1,target:{}}));
    }}""")
    click('rec:crop')
    r=p.locator('.rec-crop img').bounding_box()
    p.mouse.move(r['x']+r['width']*.2,r['y']+r['height']*.2)
    p.mouse.down()
    p.mouse.move(r['x']+r['width']*.6,r['y']+r['height']*.7)
    p.mouse.up()
    click('rec:apply')
    assert ev("busy&&data.draft.targets.length===2&&Math.abs(region.w-.4)<.02")
    ev("receive('region',JSON.stringify({ticket:window.id,target:{...region,manual:true,ranks:[]}}))")
    assert ev("!busy&&data.draft.target===2&&data.draft.ranks.length===0")
    click('rec:remove')
    assert ev("data.draft.targets.length===2&&data.draft.confirmedTargets[1].name==='苍鹭'")
    drop()
    ev("""receive('photo',JSON.stringify({photo:'common-kingfisher.jpg',located:false,ranks:null}))""")
    assert '定位模型不可用' in p.locator('.rec-scroll').inner_text()
    assert '分类模型' in p.locator('.rec-scroll').inner_text()
    click('unknown')
    assert ev("data.draft.name==='待辨认'")
    ev("receive('photo',JSON.stringify({photo:'mandarin-water.jpg',ranks:[]}))")
    assert ev("data.draft.photo==='common-kingfisher.jpg'")
    drop()
    # A confirmed central classification predates the first manual box.
    ev("receive('photo',JSON.stringify({photo:'mandarin-water.jpg',width:1600,height:900,ranks:[[166,152]],targets:[]}))")
    assert p.locator('.rec-weak summary').is_visible()
    p.locator('.rec-weak summary').click()
    click('pick:166')
    click('rec:review')
    ev("""() => {Field.classifyRegion=(photo,box,ticket)=>receive('region',JSON.stringify({
        ticket,target:{...JSON.parse(box),manual:true,ranks:[[567,71]]}}))}""")
    click('rec:crop')
    r=p.locator('.rec-crop img').bounding_box()
    p.mouse.move(r['x']+4,r['y']+4)
    p.mouse.down()
    p.mouse.move(r['x']+r['width']*.3,r['y']+r['height']*.45)
    p.mouse.up()
    click('rec:apply')
    assert ev("data.draft.targets[0].center&&data.draft.target===1&&!data.draft.confirmedTargets[1]")
    click('pick:567')
    assert ev("data.draft.name==='鸳鸯、苍鹭'")
    p.reload()
    p.wait_for_selector('.hero')
    click('resume')
    assert ev("page==='edit'&&data.draft.confirmedTargets[1].box.manual")
    drop()
    # Explicit opt-in online photo review: offline guard, unpaired guard, consent, error, stale drop, and cloud pick.
    ev("""() => {
      window.cloudCalls=[];
      Field.recognizeOnline=(kind,args,ticket)=>window.cloudCalls.push([kind,JSON.parse(args),ticket]);
      Field.social=(op,args,ticket)=>{
        if(op==='pair')receive('account'+ticket,JSON.stringify({result:{id:'bird_'+'1'.repeat(32),profile:{nickname:'测试鸟友'}}}));
      };
      Field.logout=()=>{};
      receive('photo',JSON.stringify({photo:'mandarin-water.jpg',width:1600,height:900,ranks:[[166,152]],targets:[]}));
    }""")
    click('rec:cloud')
    assert '先联网' in p.locator('.sheet').inner_text() and ev("cloudCalls.length===0")
    click('close')
    ev("act('connect')")
    click('rec:cloud')
    assert '连接鸟友号' in p.locator('.sheet').inner_text() and ev("cloudCalls.length===0")
    click('so:account')
    p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','23456789ABCD')
    click('so:pair')
    p.wait_for_selector('#pairCode',state='detached')
    assert ev("!!SocialUI.own()")
    click('focus')
    click('resume')
    click('rec:cloud')
    assert '上传当前照片在线复核' in p.locator('.sheet').inner_text() and ev("cloudCalls.length===0")
    click('rec:cloudGo')
    assert ev("cloudCalls.length===1&&cloudCalls[0][0]==='photo'&&cloudCalls[0][1].photo==='mandarin-water.jpg'")
    ev("receive('onlineRec'+cloudCalls[0][2],JSON.stringify({error:503}))")
    assert '暂未就绪' in p.locator('.rec-scroll').inner_text() and ev("!data.draft.onlinePhoto")
    click('rec:cloud')
    click('rec:cloudGo')
    ev("""receive('onlineRec'+cloudCalls[1][2],JSON.stringify({result:{
      kind:'photo',model:'dongniao-photo',state:'candidate',analysisId:'vis_1',
      candidates:[{name:'白腹锦鸡',latin:'Chrysolophus amherstiae',score:.91,type:'dongniao_confidence'}],
      subjects:[]
    }}))""")
    assert 'dongniao-photo' in p.locator('.rec-scroll').inner_text()
    assert ev("document.documentElement.scrollWidth<=innerWidth")
    click('rec:cloudPick,0')
    assert ev("page==='edit'&&data.draft.name==='白腹锦鸡'&&data.draft.latin==='Chrysolophus amherstiae'")
    click('commit')
    assert ev("page==='record'&&!data.records[0].onlinePhoto&&data.records[0].name==='白腹锦鸡'")
    # A classifier returns ranks even for the emulator colour bars. Keep those
    # available, but do not suggest the central crop is a confirmed detection.
    ev("receive('photo',JSON.stringify({photo:'common-kingfisher.jpg',width:720,height:1280,located:true,ranks:[[166,18],[567,7]],targets:[]}))")
    assert '待辨认' in p.locator('.rec-heading').inner_text()
    assert not p.locator('.rec-scroll [data-act="pick:166"]').is_visible()
    assert not p.locator('.rec-scroll [data-act="lib:shortlist"]').is_visible()
    p.locator('.rec-weak summary').tap()
    assert p.locator('.rec-scroll [data-act="pick:166"]').is_visible()
    p.locator('.rec-weak summary').tap()
    drop()
    # Stale photo response after draft discard must be ignored.
    ev("receive('photo',JSON.stringify({photo:'common-kingfisher.jpg',width:1600,height:900,ranks:[[166,152]],targets:[]}))")
    click('rec:cloud')
    click('rec:cloudGo')
    drop()
    ev("""receive('onlineRec'+cloudCalls[2][2],JSON.stringify({result:{
      kind:'photo',model:'dongniao-photo',state:'candidate',analysisId:'vis_2',
      candidates:[{name:'普通翠鸟',latin:'Alcedo atthis',score:.88,type:'dongniao_confidence'}],subjects:[]
    }}))""")
    assert ev("!data.draft")
    ev("act('offline')")
    assert not errors,errors
    print('Photo, draft, comparison, region, online review and bounds passed',w,h,dark,flush=True)
    p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for width,height in [(320,568),(360,696),(412,850),(673,791),(812,375)]:
            for dark in (False,True):
                review(browser,width,height,dark)
        browser.close()
