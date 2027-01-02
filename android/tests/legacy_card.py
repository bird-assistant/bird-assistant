"""Keep old Android WebViews from laying the full-size card button over adjacent actions."""
import os
import re
from fixtures import assets
from playwright.sync_api import sync_playwright
from field_ui import FieldUI

def check(browser, w, h):
    ui = FieldUI(browser, 'legacy-card', w, h)
    p, ev, tap = ui.page, ui.ev, ui.tap
    p.set_default_timeout(11000)
    # Simulate a browser that ignores the inset shorthand.
    loaded = []
    def legacy_css(route):
        path = assets / route.request.url.split('/')[-1]
        if '.log-turn{' in path.read_text():
            loaded.append(path.name)
        css = re.sub(r'(?<![-\w])inset:[^;}]*;?', '', path.read_text())
        route.fulfill(body=css, content_type='text/css')
    p.route('**/*.css', legacy_css)
    p.reload()
    p.wait_for_selector('.hero')
    assert loaded, 'Missing observation card styles'
    tap('focus')
    ev("""receive('photo',JSON.stringify({photo:'common-kingfisher.jpg',width:1200,height:800,
             ranks:[[892,245]],targets:[{x:.49,y:.2,w:.32,h:.5,ranks:[[892,245]]}]}))""")
    tap('pick:892')
    tap('commit')
    p.wait_for_selector('#journal[data-ready]')
    assert ev("""()=>{
       const rect=s=>document.querySelector(s).getBoundingClientRect();
       const card=rect('.log-paper'), button=rect('.log-turn');
       return Math.abs(button.top-card.top)<1 && Math.abs(button.bottom-card.bottom)<1
         && rect('[data-act="sd:record"]').bottom<button.top
         && button.bottom<rect('[data-act="delete"]').top;
    }""")
    tap('postcard:turn')
    assert ev("""()=>{
       const card=$('.log-paper').getBoundingClientRect(), copy=$('.log-back').getBoundingClientRect();
       return !$('.log-back').hidden && Math.abs(card.top-copy.top)<1 && Math.abs(card.bottom-copy.bottom)<1;
    }""")
    tap('postcard:turn')
    tap('sd:record')
    assert ev("$('#bookTitle').value===data.records[0].name && data.records[0].name==='普通翠鸟'")
    tap('sd:create')
    p.wait_for_selector('#artboard[data-ready=yes]')
    assert ev("data.books.length===1 && PaperKit.validJournal(data.books[0])")
    ui.close()

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(320,568),(360,712),(393,852),(812,375)]:
        check(b,*size)
        print('Card, flip and journal creation passed',*size,flush=True)
    b.close()
