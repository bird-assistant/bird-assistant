"""Regression for search clipping, stale responses, compact toolbar and tap-to-drop."""
import os
from fixtures import assets,handler,mock
from playwright.sync_api import sync_playwright
out=assets.parent/'map-search'
out.mkdir(exist_ok=True)
setup="""()=>{
 window.calls=[];
 online=true;network.map={items:[]};
 Field.fieldRead=(kind,query,id)=>calls.push({kind,q:JSON.parse(query),id});
 window.deliver=(i,prefix,more=true)=>{
  const request=calls[i],n=request.q.offset;
  const items=Array.from({length:30},(_,j)=>({id:prefix+'_'+(j+n),name:prefix+' · '+(j+n),scientific:'Example '+prefix+(j+n)}));
  receive('mapReq'+request.id,JSON.stringify({result:{items,hasMore:more}}));
 };
 Atlas.enter();
}"""
def run(b,w,h):
    p=b.new_page(viewport=dict(width=w,height=h),locale='zh-CN',is_mobile=True,has_touch=True)
    p.set_default_timeout(9500)
    p.route('**/*',handler)
    p.add_init_script(mock)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    p.evaluate(setup)
    ev=p.evaluate
    def hit(key):
        p.locator('[data-act="geo:'+key+'"]:visible').first.tap()
    def shot(label):
        p.wait_for_timeout(330)
        assert ev('document.documentElement.scrollWidth<=innerWidth')
        p.screenshot(path=out/f'{w}-{label}.png')
    hit('filterFold')
    assert not p.locator('.atlas-filters').is_visible()
    shot('folded')
    hit('filterFold')
    assert p.locator('.atlas-filters').is_visible()
    p.fill('#place-search','鸥')
    p.wait_for_function('()=>calls.length===1')
    p.fill('#place-search','雀')
    p.wait_for_function('()=>calls.length===2')
    ev("window.first=$('.taxon-list .cell');deliver(1,'b');deliver(0,'a')")
    assert ev("first.isConnected&&$('.taxon-list .cell')===first")
    assert 'a · 0' not in p.locator('.taxon-list').inner_text()
    shot('typing')
    hit('moreTaxa')
    assert ev('calls.length===3&&calls[2].q.offset===30')
    ev("deliver(2,'b',false)")
    assert 'b · 59' in p.locator('.taxon-list').inner_text()
    assert not p.locator('[data-act="geo:moreTaxa"]').count()
    p.locator('.taxon-list .cell').last.tap()
    assert p.locator('#place-search').input_value()=='b · 59'
    hit('clearQuery')
    assert not p.locator('#place-search').input_value()
    hit('scope')
    p.locator('#overlay [data-act="geo:bookmarks"]').tap()
    hit('placePin')
    orig=ev("$('.drop-target').style.left")
    p.locator('.pin-drop').tap(position={'x':72,'y':h*.46})
    assert ev("$('.drop-target').style.left")!=orig
    shot('pin')
    hit('dropKeep')
    p.fill('#place-label','测试地点')
    hit('savePlace')
    assert ev("data.places[0].name==='测试地点'&&!!$('.map-bookmark')")
    assert not errors,errors
    print(w,'fold, stable search, late response, second page, clear and tap-to-pin passed')
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for wh in [(393,852),(320,568),(812,375),(680,791)]:run(b,*wh)
    b.close()
