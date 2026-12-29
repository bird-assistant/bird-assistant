"""A photo picked with an existing observation must not silently disappear or destroy the draft."""
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, assets, handler

out=assets.parent/'photo-intake'
out.mkdir(exist_ok=True)
setup=mock+"""
window.removed=[];
Field.remove=path=>removed.push(path);
Field.photo=action=>{window.picked=action};
window.deliver=(name='mandarin-water')=>receive('photo',JSON.stringify({
 photo:'local/'+name+'.jpg',ranks:[[166,242]],width:800,height:480
}));
"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
    for w,h in [(320,568),(393,852),(812,375)]:
        errors=[]
        p=b.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True)
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.route('**/*',handler)
        p.add_init_script(setup)
        p.set_default_timeout(12000)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        def tap(k):
            p.locator('[data-act="'+k+'"]').first.tap()
        ev("""patch({draft:{...fresh(),note:'湖边',photo:'local/common-kingfisher.jpg',sourcePhoto:'local/shared.jpg'},
            records:[{...fresh(),id:17,photo:'local/shared.jpg'}]})""")
        tap('photo:album')
        assert ev("picked==='album'&&busy")
        ev("receive('cancel','')")
        assert ev("!busy&&data.draft.note==='湖边'&&!removed.length")
        tap('photo:camera')
        tap('photo:system')
        assert ev("picked==='system'")
        ev("deliver()")
        p.wait_for_selector('.intake-preview')
        p.wait_for_timeout(340)
        p.screenshot(path=out/(str(w)+'-confirm.png'))
        assert ev("data.draft.note==='湖边'&&!removed.length")
        ev('back()')
        assert ev("data.draft.note==='湖边'&&removed.join()==='local/mandarin-water.jpg'")
        tap('photo:album')
        ev("draft({note:'新更改'});deliver()")
        assert ev("data.draft.note==='新更改'&&removed.length===2&&!overlay.firstChild")
        tap('photo:album')
        ev("deliver();window.fail=true")
        tap('replaceDraft')
        assert ev("overlay.firstChild&&data.draft.note==='新更改'&&JSON.parse(localStorage.data).draft.note==='新更改'&&removed.length===2")
        ev("window.fail=false")
        tap('replaceDraft')
        assert ev("page==='identify'&&data.draft.photo==='local/mandarin-water.jpg'&&!data.draft.note")
        assert ev("removed.length===3&&removed[2]==='local/common-kingfisher.jpg'"),ev('removed')
        assert not errors,errors
        p.close()
        print(w,'album and camera, cancel, stale, disk full, retry and shared source passed')
    b.close()
