"""Check the public external field hub without GPS, sign-in or a live request."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler,assets,mock

def check(p,w):
    errors=[]
    p.add_init_script(mock)
    p.route('**/*',handler)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(4600)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev("""()=>{
     window.fetches=[];window.delayed=[];
     Field.fieldRead=(op,s,t)=>{
      const v=JSON.parse(s),send=result=>receive('mapReq'+t,JSON.stringify({result}));
      const items=Array.from({length:40},(_,i)=>{
       const id='gbif_'+(100+i+(v.offset||0)),b=BirdIndex.find(i%2?'大山雀':'鸳鸯');
       return {id,visibility:'public',status:'approved',channel:'map',speciesId:b.id,speciesName:b.name,
        displayLocation:{latitude:40,longitude:116.3},placeName:i%2?'山林':'潮汐公园',
        date:i<9?'2026-12-01':'2026-11-28',source:i%3?'iNaturalist · GBIF':'Birda · GBIF',sourcePhoto:{license:'CC0'},
        image:i%2?null:'/api/v1/community/publications/'+id+'/photo'};
      });
      if(op==='external'){
       fetches.push(v);
       items.push({...items[0],id:'gbif_1000',visibility:'private',speciesName:'不能展示'});
       return delayed.push(fail=>fail?receive('mapReq'+t,'{"error":500}'):send({items,hasMore:v.offset===0}));
      }
      if(op==='sighting')return send(items.find(r=>r.id===v.id));
      return send({items:[]});
     };
     if(innerWidth===320)patch({dark:true});
    }""")
    def tap(a):
        assert not errors,errors
        p.locator('[data-act="'+a+'"]:visible').first.tap()
    def snap(name):
        p.wait_for_timeout(270)
        assert ev("FieldPages.current().body.scrollWidth<=FieldPages.current().body.clientWidth+1")
        p.screenshot(path=assets.parent/'field-map'/f'{w}-{name}.png')
    tap('guide');tap('gl:external')
    assert not ev('fetches.length')
    tap('wild:allow');ev('delayed.shift()()')
    assert ev('fetches')==[{'offset':0}]
    assert p.locator('.wild-tile').count()==40
    assert '不能展示' not in p.locator('.wild-feed').inner_text()
    snap('public-grid')
    tap('wild:photos')
    assert p.locator('.wild-tile').count()==20
    p.select_option('.wild-filter select','Birda · GBIF')
    assert p.locator('.wild-tile').count()==7
    p.fill('.wild-filter input','不存在')
    assert not p.locator('.wild-tile').count()
    tap('wild:clear')
    p.fill('.wild-filter input','山林')
    tap('wild:view,timeline')
    assert p.locator('.wild-day').count()==2
    assert p.locator('.wild-tile').count()==20
    snap('public-dates')
    assert ev("Array.from(document.querySelectorAll('.wild-day .wild-tile')).every(el=>Math.abs(el.getBoundingClientRect().left-el.firstChild.getBoundingClientRect().left)<2)")
    tap('wild:record,1')
    assert ev('FieldPages.current().v.key')=='gbif_103'
    tap('fp:step,1')
    assert ev('FieldPages.current().v.key')=='gbif_105'
    tap('fp:back')
    assert p.locator('.wild-filter input').input_value()=='山林'
    tap('wild:page,1');ev('delayed.shift()(true)')
    assert p.locator('.wild-tile').count()==20
    tap('wild:retry,1');ev('delayed.shift()()')
    assert p.locator('[data-act="wild:page,1"]').is_disabled()
    tap('wild:page,-1');tap('fp:back');ev('delayed.shift()()')
    assert not ev('FieldPages.active()')
    assert ev('fetches')==[{'offset':i} for i in (0,40,40,0)]
    assert not errors,errors
    print(w,'public only, source, photo, search, date, pagination, recovery, stale exit passed',flush=True)

if __name__=='__main__':
    (assets.parent/'field-map').mkdir(exist_ok=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for w,h in [(320,568),(393,852),(812,375),(673,791)]:
            p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
            check(p,w);p.close()
        b.close()
