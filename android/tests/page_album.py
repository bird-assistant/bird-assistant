"""Check measured layout and both guide entry points with disposable test data."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI
from fixtures import assets


def journal(browser,w,h):
    ui=FieldUI(browser,'folio-check',w,h,w==412)
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    p.set_default_timeout(12000)
    ev("""()=>{
     const obs=(id,day,name,photo)=>({...fresh(),id,date:'2026-12-'+day,name,photo,fav:true,width:1200,height:800});
     patch({records:[obs('a',28,'鸳鸯','mandarin-water.jpg'),obs('b',21,'普通翠鸟','common-kingfisher.jpg'),
        obs('c',15,'鸳鸯','guide-e1714a09.jpg')]});
     go('user',true);
    }""")
    tap('rail:ride')
    width=ev("$('.rail-month select').offsetWidth")
    assert 96<=width<=132,width
    tap('rail:book,2026-12')
    # Explicitly include the rightmost column before measuring its outside corner.
    for b in p.locator('#grove-selection button[aria-pressed=false]').all():
        b.tap()
    ev("$('#grove-selection').scrollIntoView({block:'center'})")
    badges=ev("""()=>Array.from(document.querySelectorAll('#grove-selection [data-order]'),el=>{
     const r=el.getBoundingClientRect(),box=el.parentNode.getBoundingClientRect(),s=getComputedStyle(el,'::after');
     const px=parseFloat,h=px(s.height),w=px(s.width),x=px(s.right)+el.clientLeft+w/2,y=px(s.top)+el.clientTop+h/2;
     if(r.right-x+w/2+2>box.right+.1||r.top+y-h/2-2<box.top-.1)throw Error('clipped number');
     if(w!==h||px(s.lineHeight)!==h||s.placeItems!=='center')throw Error('number off centre');
     return [x,y];
    })""")
    assert len(badges)==3 and all(3<=x<=6 and x==y for x,y in badges),badges
    shot('corner')
    tap('sd:create')
    def ready():
        p.wait_for_selector('#artboard[data-ready=yes]')
    def page_sizes():
        sizes=ev("""()=>Array.from(document.querySelectorAll('.page-ticket,.page-blank'),e=>{
         const r=e.getBoundingClientRect();return [r.width,r.height]})""")
        assert len(sizes)>1 and len({tuple(s) for s in sizes})==1 and min(sizes[0])>=44,sizes
        return sizes[0]
    ready()
    tile=page_sizes()
    for i in range(3):
        tap('sd:quickPage');ready();page_sizes()
    shot('equal')
    tap('sd:page.1');ready()
    def index():
        tap('sd:pages')
        p.wait_for_function("()=>document.querySelectorAll('.index-leaf[data-ready=yes]').length===7")
        assert ev("""()=>{const s=$('.book-index');return s.offsetHeight<=innerHeight*.75+1&&
          $('.index-leaf[aria-current]').dataset.act==='sd:page.1'&&
          new Set(Array.from(s.querySelectorAll('canvas'),x=>x.toDataURL())).size>=4}""")
    index();shot('index')
    original=ev('data.books[0].pages.map(p=>p.id)')
    tap('sd:earlier');ready()
    assert ev('data.books[0].pages[0].id')==original[1]
    tap('sd:undo');ready();index()
    tap('sd:cover');ready()
    assert ev('data.books[0].coverPageId')==original[1]
    tap('sd:undo');ready();index()
    tap('sd:removePage')
    assert '第 2 页' in p.inner_text('#sheetTitle')
    tap('close');assert ev('data.books[0].pages.map(p=>p.id)')==original
    tap('sd:done');ready()
    tap('sd:pages')
    assert not p.locator('.index-actions,.index-current').count()
    tap('sd:page.3');ready()
    print(w,'month',width,'corner centre',badges[0],'page and add',tile,'management and reader OK')
    ui.close()


def gallery(browser,w,h):
    ui=FieldUI(browser,'folio-check',w,h,w==412)
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    p.set_default_timeout(12000)
    # Deliberately distinct credits on identical placeholders. The tests must
    # associate by source and position, never by author or filename alone.
    p.route('**/species/*/photos/*',lambda r:r.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg'))
    ev("""()=>{
      window.jobs=[];window.received='';
      Field.copyText=s=>window.received=s;
      Field.fieldRead=(op,args,key)=>{
       const {id}=JSON.parse(args);
       if(op!=='bird')throw Error('unexpected lookup');
       jobs.push(()=>receive('mapReq'+key,JSON.stringify({result:{id,name:BirdIndex.find(id).name,guide:{
         photos:[{...birds[166][4].image,id:'cover'},...Array.from({length:5},(_,i)=>({
           id:'sample'+i,credit:'来源 '+i,sourceUrl:'https://example.org/'+i}))],
         externalGallery:'https://search.macaulaylibrary.org/catalog?mediaType=photo&taxonCode=example'
       }}})));
      };
      go('focus',true);act('bird:166');
    }""")
    assert ev("jobs.length===0&&!online&&$('.guide-film').children.length===2")
    tap('fp:albumAsk');tap('close')
    assert ev("jobs.length===0&&!online")
    tap('fp:albumAsk');tap('fp:albumOnline')
    ev("window.first=$('.guide-film img'); jobs.shift()()")
    p.wait_for_function("()=>$('.guide-film').children.length===7")
    assert ev("$('.guide-film img')===first&&$('.guide-choices').children.length===7")
    p.locator('.guide-choices button').last.tap()
    p.wait_for_function("()=>$('.guide-film').index===6")
    assert ev("""()=>$('.photo-by:not([hidden])').textContent.includes('来源 4')&&
       $('.guide-choices button:last-child').getAttribute('aria-pressed')==='true'""")
    p.locator('.photo-by:visible .source-link').first.tap()
    assert ev("received==='https://example.org/4'")
    p.locator('.guide-film [aria-hidden=false] .guide-frame').tap()
    p.wait_for_selector('.photo-view');tap('close')
    tap('creek:calls,166')
    p.wait_for_selector('.creek-calls article')
    assert p.locator('.creek-calls article').count()==2
    tap('close')
    ev("FieldPages.bird(BirdIndex.all()[166])")
    assert ev("jobs.length===0&&$('.species-heading .guide-film').children.length===7")
    ev("FieldPages.pop(true,true);act('bird:567');act('bird:892');jobs.shift()()")
    assert ev("chosen===892&&$('.species-album .guide-film').children.length===2")
    assert not ui.errors,ui.errors
    print(w,'consent, seven slides, delayed response, attribution, calls, shared guide cache OK')
    ui.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
        for w,h in [(393,852),(320,568),(412,882),(812,375)]:
            journal(browser,w,h)
            gallery(browser,w,h)
        browser.close()
