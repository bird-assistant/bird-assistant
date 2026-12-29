"""Only list cells request tiles. Broken responses retry the original, and list search leaves the deck alone."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    p=b.new_page(viewport={'width':393,'height':852})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(5000)
    p.route('**/*',handler)
    seen=[]
    def tile(r):
        seen.append(r.request.url)
        if 'bbbb' in r.request.url:r.fulfill(status=404,body='')
        else:r.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
    p.route('**/tile/*',tile)
    p.route('**/local/*',lambda r:r.fulfill(path=assets/'common-kingfisher.jpg',content_type='image/jpeg'))
    p.add_init_script(mock+';Field.photoTiles=()=>true;')
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev("""()=>{
      patch({records:['a','b'].map((id,i)=>({name:['鸳鸯','翠鸟'][i],date:'2026-12-23',photo:'local/'+id.repeat(36)+'.jpg',id}))});
      window.drawCount=0;
      const fn=Studio.portal;Studio.portal=()=>{drawCount++;return fn()};
      go('journal');
    }""")
    p.locator('#items').scroll_into_view_if_needed()
    p.wait_for_function("Array.from(document.querySelectorAll('#items img')).every(x=>x.naturalWidth>0)")
    assert len(seen)==2 and ev("$('#items img').getAttribute('src').startsWith('tile/') && $('#items img[src^=\"local/\"]')!==null")
    p.fill('#filter','翠')
    assert ev("drawCount===1&&$('#items').children.length===1")
    assert ev("tileSource('reader/a/b.jpg')==='reader/a/b.jpg'&&tileSource('local/../x.jpg')==='local/../x.jpg'")
    p.locator('#items .cell').click()
    assert ev("$('.scene').getAttribute('src').startsWith('local/')")
    assert not errors,errors
    print('List thumbnails, fallback, deck-free search, original detail and path restrictions passed')
    b.close()
