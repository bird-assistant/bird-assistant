"""Independent reference photos, provenance, privacy, graceful failure and local call clips."""
from fixtures import mock, assets, handler
from playwright.sync_api import sync_playwright
import os

out=assets.parent/'compare-media'
out.mkdir(exist_ok=True)
def serve(route):
    url=route.request.url
    if '/api/v1/species/' in url:
        route.fulfill(path=assets/('guide-6429024d.jpg' if '6429024D' in url else 'guide-e1714a09.jpg' if 'portrait' in url else 'mandarin-water.jpg'),content_type='image/jpeg')
    else:handler(route)
def exercise(b,w,h,dark):
    p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    errors=[];p.on('pageerror',lambda error:errors.append(str(error)))
    p.set_default_timeout(6500);p.add_init_script(mock);p.route('**/*',serve)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev("""dark=>{
      data.dark=dark;
      window.ops=[];window.tacks=[];
      Field.playSegment=(...args)=>ops.push(args);
      Field.fieldRead=(op,raw,t)=>{
       const {id}=JSON.parse(raw);
       ops.push([op,raw]);
       const done=card=>receive('mapReq'+t,JSON.stringify({result:card}));
       const gallery={id,guide:{photos:[
        {id:'portrait',credit:id.includes('6429024D')?'Margherita Ferraiuolo':'Georgy Vinogradov',license:id.includes('6429024D')?'CC0 1.0':'CC BY 4.0',sourceUrl:'https://example.com/bird'},
        {id:'wide',credit:'示例照片',license:''},
        {id:'../../../wrong',credit:'非法路径'}]}};
       window.tacks.push(()=>done(gallery));
       if(!window.hold)done(window.bad?{id:'other'}:gallery);
      };
      Field.copyText=value=>ops.push(['copy',value]);
      window.a=BirdIndex.find('鸳鸯').i;
      window.b=BirdIndex.find('苍鹭').i;
      data.records=[{name:'鸳鸯',date:'2026-12-23',photo:'guide-e1714a09.jpg',sound:{
       bird:{name:'苍鹭'},src:'local/11111111-1111-1111-1111-111111111111.wav',startMs:230,endMs:2130,durationMs:2900}}];
      chosen=a;Library.act('compare');Library.act('add,'+b)
    }""",dark)
    def tap(selector):
        p.locator(selector).first.tap()
    def shot(label):
        p.wait_for_timeout(320)
        p.screenshot(path=out/f'{w}-{label}.png')
        assert ev("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors,errors
    first='[data-gallery="'+str(ev('a'))+'"] '
    second='[data-gallery="'+str(ev('b'))+'"] '
    shot('local')
    assert not p.locator(first+'.match-sounds').count()
    tap(second+'.match-sounds');tap('.compare-listen button')
    assert ev("ops[0][0].startsWith('local/')&&ops[0][2]===230&&ops[0][3]===2130")
    tap('#overlay [data-act=close]');tap('.match-fetch');tap('#overlay [data-act=close]')
    assert ev("!online&&ops.length===1")
    tap('.match-fetch');tap('.accept-gallery')
    p.wait_for_timeout(360)
    assert ev("ops.length===3&&ops.slice(1).every(([op,s])=>op==='bird'&&Object.keys(JSON.parse(s)).join()==='id')"),ev("ops")
    assert p.locator(first+'.match-turn small').inner_text()=='1 / 4'
    assert p.locator(second+'.match-turn small').inner_text()=='1 / 3'
    shot('both')
    assert ev("""[...document.querySelectorAll('.match-image img')].every(img=>{
      const box=img.getBoundingClientRect();
      const expected=img.naturalWidth/img.naturalHeight;
      return Math.abs(box.width/box.height-expected)<.015&&getComputedStyle(img).borderRadius==='0px'
    })"""), ev("""[...document.querySelectorAll('.match-image img')].map(i=>[i.naturalWidth,i.naturalHeight,i.width,i.height,getComputedStyle(i).borderRadius])""")
    tap(first+'[data-act^="lib:after"]')
    assert p.locator(second+'.match-turn small').inner_text()=='1 / 3'
    shot('switched')
    assert ev("Math.abs(document.querySelectorAll('.compare-detail')[0].getBoundingClientRect().y-document.querySelectorAll('.compare-detail')[1].getBoundingClientRect().y)<1")
    tap(second+'.match-credit');tap('#overlay [data-act^="lib:source"]')
    assert ev("ops[3][1]==='https://example.com/bird'")
    tap('#overlay [data-act=close]');tap(first+'.match-image');p.wait_for_selector('.photo-view')
    ev('back()')
    ev('bad=true');tap('.match-fetch');p.wait_for_selector('.match-retry')
    assert p.locator(first+'.match-turn small').inner_text()=='2 / 4'
    ev("bad=false;window.hold=true");tap('.match-fetch')
    ev("Library.act('drop,'+b);tacks.slice(-2).forEach(f=>f());")
    p.wait_for_timeout(100)
    assert p.locator('.compare-card').count()==1
    assert p.locator(first+'.match-retry').count()==0
    ev("Library.act('add,'+b);Library.act('add,'+BirdIndex.find('普通翠鸟').i)")
    p.wait_for_timeout(120);p.screenshot(path=out/f"{w}-three.png")
    assert ev("[...document.querySelectorAll('.compare-card')].every(x=>x.scrollWidth<=x.clientWidth+1)")
    assert ev("document.querySelector('.match-rail').scrollWidth<=document.querySelector('.match-rail').clientWidth+1")
    assert ev("[...document.querySelectorAll('.match-turn')].every(x=>x.offsetHeight>=44)")
    assert not errors,errors
    print(w,'species gallery, original-ratio photo, permission, credits, independent paging, tagged clip and stale reads passed',flush=True)
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for spec in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:exercise(b,*spec)
    b.close()
