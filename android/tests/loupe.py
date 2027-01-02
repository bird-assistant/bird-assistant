"""Exercise the pixel mapping, reference switch and separate local crop request."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser, w, h):
    ui = FieldUI(browser, 'lens', w, h)
    p, ev, tap, shot = ui.page, ui.ev, ui.tap, ui.shot
    ev("""()=>{Field.classifyRegion=(src,box,ticket)=>{window.call={src,box:JSON.parse(box),ticket}};
         const ranks=[[892,225],[166,40],[567,37]];
         patch({draft:{...fresh(),photo:'common-kingfisher.jpg',width:1200,height:800,ranks,
          confirmedTargets:{0:{name:'普通翠鸟',latin:birds[892][1]}},target:0,
          targets:[{x:.51,y:.19,w:.19,h:.21,ranks},{x:.78,y:.85,w:.13,h:.14,ranks}]}});
         go('identify',true)}""")
    p.locator('.rec-stage img').evaluate('el=>el.decode()')
    original = ev('JSON.stringify(data.draft)')
    assert ev("""()=>{for(let power of [2,4,8])for(let [w,h] of [[840,190],[10,30],[10,10]])
            for(let x of [0,.33,1])for(let y of [0,.6,1]){
                let a=Loupe.bounds(w,h,x,y,power);
                if(a.x<0||a.y<0||a.x+a.w>1.000001||a.y+a.h>1.000001||Math.abs(w*a.w-h*a.h)>1e-6)return false;
            }return true}""")
    shot('recognition')
    assert ev("$('.rec-tools').scrollWidth<=$('.rec-tools').clientWidth+1")
    tap('lens:open')
    tap('lens:z,4')
    assert ev("$('.lens-sample img').src.endsWith('common-kingfisher.jpg')&&$('.lens-credit').textContent.includes('Drsssuresh1961')")
    tap('lens:ref,2')
    tap('lens:source')
    assert 'inaturalist' in p.locator('.lens-attribution').inner_text()
    ev("back()")
    assert ev('FieldPages.active()&&!!FieldPages.current().lens')
    tap('lens:ref,0')
    tap('lens:z,8')
    pos = p.locator('.lens-overview img').bounding_box()
    p.mouse.move(pos['x']+pos['width']*.48, pos['y']+pos['height']*.45)
    p.mouse.down()
    p.mouse.move(pos['x']+pos['width']+6, pos['y']+pos['height']+6, steps=9)
    p.mouse.up()
    p.wait_for_timeout(55)
    assert ev("()=>{const a=FieldPages.current().lens.box;return Math.abs(a.x+a.w-1)<1e-5&&Math.abs(a.y+a.h-1)<1e-5}")
    tap('lens:reset')
    tap('lens:z,4')
    shot('inspect')
    assert ev("$('.lens-screen .field-scroll').scrollHeight <= $('.lens-screen .field-scroll').clientHeight+2")
    assert ev("$('#lens-patch').getContext('2d').getImageData(120,120,1,1).data[3]===255")
    assert ev('JSON.stringify(data.draft)') == original
    ev('back()')
    assert ev("!FieldPages.active()&&!window.call")
    tap('lens:open')
    p.set_viewport_size(dict(width=h, height=w))
    p.wait_for_timeout(90)
    p.locator('.lens-overview>div').focus()
    p.keyboard.press('ArrowRight')
    tap('lens:run')
    assert ev('busy&&!FieldPages.active()&&call.src===data.draft.photo&&call.box.x>0')
    ev("receive('region',JSON.stringify({ticket:call.ticket-1,target:{}}))")
    assert ev('busy&&data.draft.targets.length===2')
    ev("receive('region',JSON.stringify({ticket:call.ticket,target:{...call.box,manual:true,ranks:[[166,200]]}}))")
    assert ev("!busy&&data.draft.targets.length===3&&data.draft.target===2&&data.draft.confirmedTargets[0].name==='普通翠鸟'")
    ev("draft({ranks:[],targets:[]});render()")
    p.locator('.rec-stage img').evaluate('el=>el.decode()')
    tap('lens:open')
    assert not p.locator('.lens-sample').count()
    tap('lens:run')
    ev("draft({photo:'mandarin-water.jpg'});receive('region',JSON.stringify({ticket:call.ticket,target:call.box}))")
    assert ev("!busy&&data.draft.targets.length===0")
    ui.close()


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    for size in [(393, 852), (320, 568), (812, 375)]:
        check(b, *size)
    b.close()
    print('Lens geometry, pointer and keyboard, rotation, attribution, cancelled and stale regions passed')
