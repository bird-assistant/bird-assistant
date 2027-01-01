"""Bird-call selection and consent. Fake native callbacks. No audio leaves the test."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'call_review',w,h,dark)
    ev,tap,shot,p=ui.ev,ui.tap,ui.shot,ui.page
    ev("""()=>{
       go('focus',true);
       window.cloudCalls=[];
       Field.recognizeOnline=(kind,args,ticket)=>cloudCalls.push([kind,JSON.parse(args),ticket]);
       Field.social=(op,args,ticket)=>{
        if(op==='pair')receive('account'+ticket,JSON.stringify({result:{id:'bird_'+'2'.repeat(32),profile:{nickname:'测试鸟友'}}}));
       };
       Field.logout=()=>{};
       Field.photo=kind=>{window.picker=kind;};
       Field.reviewSound=(...args)=>window.reviewCall=args;
       window.segment={src:'local/00000000-0000-0000-0000-111111111111.wav',durationMs:74000,startMs:0,endMs:74000};
       window.shift=(from,to)=>receive('sound',JSON.stringify({...segment,imported:false,startMs:from,endMs:to}));
       window.reply=i=>receive('onlineRec'+cloudCalls[i][2],JSON.stringify({result:{
         kind:'audio',model:'BirdNET',state:'candidate',
         candidates:[{name:'鸳鸯',latin:'Aix galericulata',score:.78}]}}));
    }""")
    tap('photo:audio')
    assert ev("picker==='audio'")
    ev("receive('sound',JSON.stringify({...segment,imported:true}))")
    tap('aud:cloud')
    assert '调整鸟鸣选段' in p.locator('.sheet').inner_text()
    tap('aud:trim')
    assert ev("reviewCall[1]===0&&reviewCall[2]===74000&&!reviewCall[3]")
    ev("shift(1500,4500)")
    tap('aud:cloud')
    assert '先联网' in p.locator('.sheet').inner_text()
    tap('close')
    ev("act('connect');act('so:account')")
    tap('so:auth,pair')
    p.fill('#pairCode','23456789ABCD')
    tap('so:pair')
    p.wait_for_selector('#pairCode',state='detached')
    ev("go('focus',true)")
    tap('resume')
    tap('aud:open')
    tap('aud:cloud')
    assert ev("cloudCalls.length===0&&$('.sheet').textContent.includes('1.500 – 4.500')")
    shot('approval')
    tap('aud:cloudGo')
    assert ev("""cloudCalls.length===1&&cloudCalls[0][0]==='audio'&&JSON.stringify(cloudCalls[0][1])===
             JSON.stringify({src:segment.src,startMs:1500,endMs:4500})""")
    tap('aud:trim')
    ev("shift(2500,5500);reply(0)")
    assert ev("!data.draft.sound.online&&data.draft.sound.startMs===2500")
    tap('aud:cloud')
    tap('aud:cloudGo')
    ev('reply(1)')
    tap('aud:cloudPick,0')
    assert ev("data.draft.sound.bird.name==='鸳鸯'")
    tap('aud:trim')
    ev('shift(2500,5500)')
    assert ev("data.draft.sound.bird.name==='鸳鸯'&&!!data.draft.sound.online")
    tap('aud:trim')
    ev('shift(2700,5800)')
    assert ev("!data.draft.sound.bird&&!data.draft.sound.online&&cloudCalls.length===2")
    tap('aud:trim')
    ev("receive('cancel','')")
    assert ev("data.draft.sound.startMs===2700&&!busy")
    ui.close()
    print(w,'clip boundaries, opt-in, cancel, relabel and stale BirdNET rejection passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
