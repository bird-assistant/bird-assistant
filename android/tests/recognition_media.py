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
      Field.remove=path=>removed.push(path);
      Field.photo=key=>window.selection=key;
      Field.reviewSound=(...args)=>window.heardRequest=args;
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
    click('aud:name')
    p.fill('#heard','苍鹭')
    click('aud:tag,567')
    click('close')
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
    ev("receive('cancel','');act('focus')")
    click('photo:audio')
    ev("file=file.replace('1234','abcd');audio()")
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
    assert not errors,errors
    p.close()
    print('Video and sound evidence passed',width,height,flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for size in [(320,568),(412,850),(812,375)]:
            scenario(browser,*size)
        browser.close()
