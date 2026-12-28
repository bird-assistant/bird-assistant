"""Exercise independent record visibility, public sources and saved destinations."""
import os
from fixtures import mock, assets, handler
from playwright.sync_api import sync_playwright

folder=assets.parent/'map-options'
folder.mkdir(exist_ok=True)

def run(b,w,h):
    p=b.new_page(viewport=dict(width=w,height=h),locale='zh-CN',has_touch=True,is_mobile=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',handler)
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.set_default_timeout(10000)
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev("""()=>{
      const item={channel:'map',visibility:'public',status:'approved',displayLocation:{latitude:40,longitude:116.31},date:'2026-12-01'};
      data.places=[{name:'月牙湖',p:[40,116.31]},{name:'荷塘',p:[40.004,116.32]}];
      data.records=[{name:'鸳鸯',point:[40,116.31],date:'2026-12-01',id:'mock'}];
      data.dark=innerWidth===320||innerWidth===680;
      network.map={items:[{...item,id:'gbif_72',source:'iNaturalist · GBIF',speciesName:'白鹭'},
          {...item,id:'map_'+'a'.repeat(32),speciesName:'麻雀'}]};
      Atlas.enter();
    }""")
    def hit(k,within=''):
        p.locator(within+'[data-act="geo:'+k+'"]:visible').first.tap()
    def shot(label):
        p.wait_for_timeout(300)
        assert ev("document.documentElement.scrollWidth<=innerWidth")
        assert ev("Array.from(document.querySelectorAll('#overlay .sheet')).every(el=>el.scrollWidth<=el.clientWidth+1)")
        p.screenshot(path=folder/(str(w)+'-'+label+'.png'))
    def check(k,n):
        hit('scope')
        if k=='public':shot('scope')
        hit('setScope,'+k)
        hit('list')
        assert p.locator('.atlas-list .atlas-item').count()==n,(w,k,ev("$('.atlas-list').innerText"))
        hit('preview')
    check('public',2)
    check('external',1)
    check('community',1)
    check('mine',1)
    check('all',3)
    hit('layers');shot('layers')
    hit('bookmarks','#overlay ')
    shot('saved')
    p.fill('#saved-filter','荷塘')
    assert p.locator('#place-shelf .place-row').count()==1
    hit('markTap,1','#overlay ');shot('actions')
    hit('topPlace,1')
    assert ev("data.places[0].name==='荷塘'")
    hit('markTap,0','#overlay ');hit('renamePlace,0')
    p.fill('#place-label','荷塘南岸');hit('savePlace')
    assert ev("data.places[0].name==='荷塘南岸'&&data.places.length===2")
    hit('layers');hit('bookmarks','#overlay ');hit('showPins')
    assert ev("!data.showBookmarks&&!$('.map-bookmark')")
    hit('markTap,0','#overlay ');hit('dropPlace,0');hit('unmark,0')
    assert ev("data.places.length===1&&data.places[0].name==='月牙湖'")
    assert not errors,errors
    p.close()
    print(w,'public/private, sources, search, move first, rename, hide and remove passed')

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for wh in [(393,852),(320,568),(812,375),(680,791)]:run(b,*wh)
    b.close()
