"""Local two-sighting comparison and reversible composition. Synthetic observations only."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'duet',w,h,dark)
    ev,tap,shot,p=ui.ev,ui.tap,ui.shot,ui.page
    # Fixtures use the guide's licensed bird image as a local observation for tests only.
    # Any screenshot containing it must carry the source and credit from birds.json.
    ev("""()=>{
      const a={...fresh(),name:'普通翠鸟',latin:'Alcedo atthis',id:'first',date:'2024-02-29',photo:'common-kingfisher.jpg',
          note:'PRIVATE-NOTE',point:[39.1,117.4],place:'PRIVATE-LAND',width:1200,height:800};
      const b={...a,date:'2024-03-01',id:'second',photo:'guide-9505e03d.jpg'};
      patch({records:[a,{...a,id:'duplicate'}]});
      act('speciesRecords:first');
      if($('.duet-entry'))throw Error('same photo');
      patch({records:[a,b,{...a,id:'zero',date:'2025-02-30',photo:'mandarin-water.jpg'},
                      {...a,id:'unknown',name:'待辨认',photo:'no.jpg'}]});
      render();window.before=JSON.stringify(data.records);
    }""")
    tap('duet:open')
    p.wait_for_selector('[data-act="duet:preview"]:enabled')
    assert ev("$('.duet-title span').textContent==='相隔 1 天'")
    shot('slide')
    box=p.locator('.duet-photos').bounding_box()
    x=box['x']+box['width']/2
    y=box['y']+box['height']/2
    p.mouse.move(x,y)
    p.mouse.down()
    p.mouse.move(x+box['width']*.31,y,steps=10)
    p.mouse.up()
    assert ev("FieldPages.current().duet.percent>74")
    p.locator('.duet-photos input').press('Home')
    assert ev("FieldPages.current().duet.percent===0")
    tap('duet:swap')
    assert ev("FieldPages.current().duet.percent===100")
    tap('duet:mode')
    assert p.locator('.duet-photos input').is_disabled()
    shot('pair')
    tap('duet:choose,0')
    assert p.locator('.duet-pick button').count()==3
    tap('duet:take,2')
    assert ev("$('.duet-title span').textContent==='按记录对照'")
    tap('duet:choose,0')
    tap('duet:take,1')
    tap('duet:preview')
    p.wait_for_selector('[data-act="duet:save"]:enabled')
    assert ev("""()=>{const d=FieldPages.current().duet.proof;
        return !/PRIVATE|"point"|"latitude"|"longitude"|2024-/.test(JSON.stringify(d))&&d.elements.filter(e=>e.type==='photo').every(e=>
              Math.abs(e.w/e.h-e.iw/e.ih)<.0001 && e.x>=0&&e.x+e.w<=d.width&&e.y>=0&&e.y+e.h<=d.height)}""")
    p.check('.duet-showday input')
    p.wait_for_selector('[data-act="duet:save"]:enabled')
    shot('proof')
    assert ev("JSON.stringify(FieldPages.current().duet.proof).includes('2024-02-29')")
    ev('window.fail=true')
    tap('duet:save')
    assert ev("!data.books&&!!$('.duet-proof')&&FieldPages.active()")
    ev('window.fail=false')
    tap('duet:save')
    assert ev("""page==='studio'&&data.books.length===1&&PaperKit.validJournal(data.books[0])&&
       JSON.stringify(data.records)===before&&!FieldPages.active()&&!overlay.firstChild""")
    ev("""()=>{Studio.finish();go('journal',true);act('open:first');}""")
    tap('duet:open')
    assert ev("FieldPages.current().duet.pair.some(r=>r.id==='first')")
    ev('back()')
    assert ev("page==='record'&&current==='first'")
    # Stale width metadata must not crop a portrait or change the aspect ratio.
    ev("""()=>{patch({records:data.records.map(r=>r.id==='second'?{...r,photo:'guide-219d942f.jpg'}:r)});
        render();}""")
    tap('duet:open')
    p.wait_for_selector('[data-act="duet:preview"]:enabled')
    tap('duet:preview')
    p.wait_for_selector('[data-act="duet:save"]:enabled')
    assert ev("""()=>{
       const d=FieldPages.current().duet.proof;
       const [a,b]=d.elements.filter(e=>e.type==='photo').sort((a,b)=>a.iw/a.ih-b.iw/b.ih);
       return Math.abs(a.w/a.h-.75)<1e-4&&Math.abs(b.w/b.h-1.5)<1e-4&&
          (a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
    }""")
    shot('mixed')
    ui.close()
    print(w,'Duet slider, swap, gallery, date consent and original preservation passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
