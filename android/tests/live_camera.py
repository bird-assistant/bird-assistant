"""Exercise the same WebView bridge used by the Android viewfinder, with synthetic private data."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock

setup = mock + """
window.opened=[];window.deleted=[];window.trayCount=0;
Field.remove=p=>deleted.push(p);
Field.photo=k=>opened.push(k);
Field.cameraItems=()=>trayCount;
window.selectedPhoto=()=>receive('photo',JSON.stringify({
  photo:'local/mandarin-water.jpg',ranks:[[166,142]],width:800,height:450
}));
window.selectedAudio=()=>receive('sound',JSON.stringify({
  src:'local/bird.m4a',startMs:200,endMs:3200,durationMs:5600,imported:true
}));
"""

def check(browser, w, h):
    p = browser.new_page(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True)
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.set_default_timeout(10000)
    p.route('**/*', handler)
    p.add_init_script(setup)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev = p.evaluate
    def tap(key):
        p.locator('[data-act="'+key+'"]').first.tap()
    def hub():
        count = ev("opened.length")
        p.locator('nav [data-act="focus"]').tap()
        assert ev("page==='focus'&&!busy") and ev("opened.length") == count
        for action in ('live', 'album', 'camera', 'tray', 'video', 'record', 'audio'):
            assert p.locator('[data-act="photo:'+action+'"]').first.is_visible()
    def enter():
        hub()
        count = ev("opened.length")
        tap('photo:live')
        assert ev("busy&&opened.at(-1)==='live'&&opened.length") == count + 1
        ev("act('photo:live')")
        assert ev("opened.length") == count + 1
    assert ev("!opened.length")
    ev("window.initialTab=nav.children[2]")
    hub()
    ev("window.initialHub=root.querySelector('.rec-live');window.scrollTo(0,91)")
    top=ev("scrollY")
    hub()
    assert ev("window.initialHub===root.querySelector('.rec-live')&&scrollY") == top
    for dest in ['journal','user','home','chat']:
        p.locator('nav [data-act="'+dest+'"]').tap()
        assert ev("nav.querySelectorAll('[aria-current=page]').length===1&&nav.querySelector('.active').dataset.act") == dest
        ev("window.pane=root.firstElementChild")
        p.locator('nav [data-act="'+dest+'"]').tap()
        assert ev("window.pane===root.firstElementChild")
        hub()
        assert ev("initialTab===nav.children[2]&&initialTab.getAttribute('aria-current')==='page'&&scrollY") == top
    ev("window.initialHub=root.querySelector('.rec-live');receive('cameraRoute','tools')")
    assert ev("initialHub===root.querySelector('.rec-live')&&scrollY") == top
    ev("scrollTo(0,0)")
    assert ev("!opened.length&&!busy")
    enter()
    ev("receive('denied','')")
    assert ev("!busy&&!!overlay.querySelector('[data-act=\"photo:album\"]')")
    ev('back()')
    assert ev("page==='focus'&&opened.length===1")
    enter()
    ev("window.initialHub=root.querySelector('.rec-live');window.trayCount=2; receive('cancel','')")
    assert ev("initialHub===root.querySelector('.rec-live')")
    assert "2 份" in p.locator('[data-act="photo:tray"]').inner_text()
    tap('photo:tray')
    assert ev("opened.at(-1)==='tray'&&busy")
    ev("receive('cancel','')")
    for key in ['home', 'journal', 'user', 'chat', 'tools']:
        enter()
        ev("receive('cameraRoute','"+key+"')")
        assert ev("!busy&&page==='"+('focus' if key == 'tools' else key)+"'"), key
    for key in ['album', 'video', 'audio', 'fs:tray']:
        enter()
        ev("receive('cameraRoute','"+key+"')")
        if key=='fs:tray':
            assert ev("!busy&&!!overlay.firstChild")
            ev('back()')
        else:
            assert ev("busy&&opened.at(-1)==='"+key+"'")
            ev("receive('cancel','')")
    ev("patch({draft:{...fresh(),note:'湖面'}})")
    enter()
    ev("window.trayCount=3;selectedPhoto()")
    assert "3 份" in p.locator('[data-act="photo:tray"]').inner_text()
    assert ev("!busy&&data.draft.note==='湖面'&&!!overlay.firstChild")
    ev("back()")
    assert ev("data.draft.note==='湖面'&&!data.draft.photo")
    enter()
    ev("receive('cameraSound','');selectedAudio()")
    assert ev("!busy&&data.draft.note==='湖面'&&!data.draft.sound&&deleted.includes('local/bird.m4a')")
    ev("patch({draft:null})")
    enter()
    ev("receive('cameraSound','');selectedAudio()")
    assert ev("page==='edit'&&data.draft.sound.endMs===3200&&!busy")
    ev("closeSheet();patch({draft:null});go('focus',true)")
    enter()
    ev("selectedPhoto()")
    assert ev("page==='identify'&&!busy&&data.draft.photo==='local/mandarin-water.jpg'")
    assert not errors, errors
    print(w, h, 'Camera-free hub, explicit live entry, denial, tools, navigation, review, media and draft protection passed')
    p.close()

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),
                           args=['--no-sandbox','--disable-gpu'])
    for size in [(360,736),(320,568),(812,375)]:
        check(b,*size)
    b.close()
