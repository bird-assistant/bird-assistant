"""Local WebView bridge contract: no real files, accounts or requests to a server."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler,mock,assets

output=assets.parent/'recognition'
output.mkdir(exist_ok=True)

def scenario(browser,width,height):
    p=browser.new_page(viewport=dict(width=width,height=height),is_mobile=True,has_touch=True,reduced_motion='reduce')
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',handler)
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def click(key):
        p.locator(f'[data-act="{key}"]').first.click()
    ev("""() => {
      window.removed=[];
      window.cloudCalls=[];
      Field.remove=path=>removed.push(path);
      Field.photo=key=>window.selection=key;
      Field.reviewSound=(...args)=>window.heardRequest=args;
      Field.recognizeOnline=(kind,args,ticket)=>window.cloudCalls.push([kind,JSON.parse(args),ticket]);
      Field.social=(op,args,ticket)=>{
        if(op==='pair')receive('account'+ticket,JSON.stringify({result:{id:'bird_'+'2'.repeat(32),profile:{nickname:'听鸟人'}}}));
      };
      Field.logout=()=>{};
      window.file='local/12345678-abcd-abcd-abcd-123456789abc.wav';
      window.audio=(imported=true,startMs=1250,endMs=4440)=>receive('sound',
          JSON.stringify({src:file,startMs,endMs,durationMs:5100,imported}));
      window.video=()=>receive('photo',JSON.stringify({photo:'mandarin-water.jpg',
          ranks:[[166,182],[567,24]],videoFrame:{timeUs:3125000,durationMs:5100,rotation:90}}));
      act('focus');
    }""")
    click('photo:video')
    assert ev("selection==='video'&&busy")
    ev("receive('cancel','')")
    assert ev("!busy&&!data.draft")
    click('photo:video')
    ev("video()")
    assert '3.125' in p.locator('.rec-scroll').inner_text()
    click('aud:open')
    assert ev("busy&&selection==='audio'")
    ev('audio()')
    # Offline guard before online BirdNET upload.
    click('aud:cloud')
    assert '先联网' in p.locator('.sheet').inner_text() and ev("cloudCalls.length===0")
    click('close')
    click('aud:open')
    click('aud:name')
    p.fill('#heard','苍鹭')
    click('aud:tag,567')
    click('close')
    assert p.locator('.rec-weak summary').is_visible()
    p.locator('.rec-weak summary').click()
    click('pick:166')
    assert '图声判断不同' in p.locator('.sheet').inner_text()
    assert ev("!data.records.length&&!data.draft.name&&data.draft.sound.bird.name==='苍鹭'")
    p.screenshot(path=output/f'{width}-evidence.png')
    click('aud:use')
    assert ev("page==='edit'&&data.draft.name==='苍鹭'&&data.draft.confirmedTargets[0].name==='鸳鸯'")
    p.fill('#note','只听到了叫声')
    click('aud:open')
    click('aud:neither')
    assert ev("data.draft.name==='待辨认'&&data.draft.note==='只听到了叫声'")
    click('aud:open')
    click('aud:visual')
    assert ev("data.draft.name==='鸳鸯'&&data.draft.sound.bird.name==='苍鹭'")
    click('aud:open')
    click('aud:trim')
    assert ev("heardRequest[0]===file&&heardRequest[1]===1250&&heardRequest[2]===4440")
    ev('audio(false,2240,4440)')
    assert ev("!data.draft.sound.bird&&data.draft.name==='鸳鸯'&&data.draft.sound.startMs===2240")
    click('close')
    click('commit')
    assert ev("page==='record'&&data.records[0].videoFrame.timeUs===3125000&&!data.records[0].targets")
    click('aud:listen')
    assert ev("heardRequest[3]&&heardRequest[1]===2240")
    # Pair online account and verify explicit opt-in BirdNET flow, short-segment guard, stale drop, and trim clear.
    ev("receive('cancel','');act('connect')")
    ev("act('so:account')")
    p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','23456789ABCD')
    click('so:pair')
    p.wait_for_function("SocialUI.own()")
    click('focus')
    click('photo:audio')
    ev("file=file.replace('1234','abcd');audio(true,1000,1500)")
    click('aud:cloud')
    assert '1 至 60 秒' in p.locator('.sheet').inner_text() and ev("cloudCalls.length===0")
    click('aud:trim')
    ev("audio(false,1000,4000)")
    click('aud:cloud')
    assert '1.000 – 4.000' in p.locator('.sheet').inner_text() and ev("cloudCalls.length===0")
    click('aud:cloudGo')
    assert ev("cloudCalls.length===1&&cloudCalls[0][0]==='audio'&&cloudCalls[0][1].startMs===1000&&cloudCalls[0][1].endMs===4000")
    # Changing segment mid-flight invalidates the in-flight BirdNET ticket.
    click('aud:trim')
    ev("audio(false,1500,4500)")
    ev("""receive('onlineRec'+cloudCalls[0][2],JSON.stringify({result:{
      kind:'audio',model:'BirdNET_GLOBAL_6K_V2.4',state:'candidate',analysisId:'aud_stale',durationSeconds:3,
      candidates:[{name:'苍鹭',latin:'Ardea cinerea',score:.9,type:'birdnet_confidence',windows:1}]
    }}))""")
    assert ev("!data.draft.sound.online")
    click('aud:cloud')
    click('aud:cloudGo')
    ev("""receive('onlineRec'+cloudCalls[1][2],JSON.stringify({result:{
      kind:'audio',model:'BirdNET_GLOBAL_6K_V2.4',state:'candidate',analysisId:'aud_ok',durationSeconds:3,
      candidates:[{name:'黑水鸡',latin:'Gallinula chloropus',score:.86,type:'birdnet_confidence',windows:2}]
    }}))""")
    assert 'BirdNET_GLOBAL_6K_V2.4' in p.locator('.sheet').inner_text()
    assert ev("document.documentElement.scrollWidth<=innerWidth")
    click('aud:cloudPick,0')
    assert ev("data.draft.sound.bird.name==='黑水鸡'&&data.draft.sound.bird.source==='birdnet'&&!data.draft.name")
    click('aud:photo')
    assert ev("selection==='album'&&busy")
    ev("receive('photo',JSON.stringify({photo:'common-kingfisher.jpg',ranks:[]}))")
    assert ev("page==='identify'&&data.draft.sound&&data.draft.photo==='common-kingfisher.jpg'")
    click('aud:open')
    click('aud:remove')
    click('aud:drop')
    assert ev("!data.draft.sound&&removed.includes(file)")
    ev("act('back');act('focus')")
    click('photo:video')
    assert '草稿' in p.locator('.sheet').inner_text()
    p.locator('.sheet [data-act=resume]').click()
    click('discard')
    click('drop')
    ev("act('focus');removed=[]")
    click('photo:audio')
    ev("window.fail=true;audio();window.fail=false")
    assert ev("!busy&&!data.draft&&removed.includes(file)")
    # Live recording entry, microphone denial fallback, and capture permission request panel.
    ev("act('focus')")
    click('photo:record')
    assert ev("selection==='record'&&busy")
    ev("receive('micDenied','')")
    assert '麦克风权限' in p.locator('.sheet').inner_text() and ev("!busy")
    click('close')
    click('photo:record')
    ev("file='local/99999999-abcd-abcd-abcd-123456789abc.wav';audio(true,0,3200)")
    assert ev("data.draft.sound.src===file&&data.draft.sound.endMs===3200")
    click('aud:remove');click('aud:drop')
    click('discard');click('drop')
    ev("""()=>{
      window.permAsked='';
      Field.capturePermissions=()=>JSON.stringify({camera:true,mic:false});
      Field.requestCapturePermissions=w=>{window.permAsked=w;Field.capturePermissions=()=>JSON.stringify({camera:true,mic:true});receive('perms','');};
      act('user');act('privacy');
    }""")
    assert '麦克风：未授权' in p.locator('#root').inner_text()
    click('perm:both')
    assert ev("permAsked==='both'") and '麦克风：已授权' in p.locator('#root').inner_text()
    # doWipe must immediately release local audio files referenced by saved records.
    ev("removed=[];act('user');act('privacy')")
    click('wipe')
    click('doWipe')
    assert ev("data.records.length===0&&removed.includes('local/12345678-abcd-abcd-abcd-123456789abc.wav')")
    assert not errors,errors
    p.close()
    print('Video, sound evidence, online BirdNET and wipe passed',width,height,flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for size in [(320,568),(412,850),(812,375)]:
            scenario(browser,*size)
        browser.close()
