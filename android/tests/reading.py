"""Exercise the same projection, gesture and permissions UI with a synthetic document picker."""
import os, json
from playwright.sync_api import sync_playwright
from fixtures import assets,handler,mock

out=assets.parent/'reading'
out.mkdir(exist_ok=True)
seed="""() => {
 const P=PaperKit;
 const make=(title,photo,label)=>{
   const d=P.makeJournal([{src:photo,label,width:1200,height:800,persisted:true}],title);
   P.composePage(d,{},true);
   d.paper='plain';
   return P.addJournalPage(d,true);
 };
 const docs=[make('荷塘手记','common-kingfisher.jpg','普通翠鸟'),make('冬日水岸','mandarin-water.jpg','鸳鸯'),make('初夏的风','honghu-lotus.jpg','荷塘')];
 patch({books:docs,nick:'林间拾羽',quiet:true});
 window.docs=docs;
 window.sandbox=new Map();
 window.newRO=(d,i)=>{
  const packed=Reading.pack(d,['林间拾羽','湖畔观鸟人','周野'][i]);
  const o={id:String(i+1).repeat(36),manifest:packed.manifest};
  sandbox.set(o.id,o);return o;
 };
 window.Field.book=(op,arg)=>{
  if(op==='send'||op==='save'){window.packet=JSON.parse(arg);receive('cancel','');}
  if(op==='pick')receive('bookImport',JSON.stringify(newRO(docs[0],0)));
  if(op==='commit')receive('bookStored',arg);
  if(op==='open')receive('bookOpened',JSON.stringify(sandbox.get(arg)));
  if(op==='delete')sandbox.delete(arg);
  if(op==='read')receive('bookOnline',JSON.stringify({...newRO(docs[0],0),remote:window.remote}));
 };
 go('journal');
}"""
def serve(r):
    if '/reader/' in r.request.url:
        name=['common-kingfisher.jpg','mandarin-water.jpg','honghu-lotus.jpg'][int(r.request.url.split('/reader/')[1][0])-1]
        return r.fulfill(path=assets/name,content_type='image/jpeg')
    return handler(r)

with sync_playwright() as engine:
 b=engine.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 for w,h,dark in [(393,852,False),(320,568,True),(393,852,True),(812,375,False),(673,791,False)]:
    p=b.new_page(viewport=dict(width=w,height=h),locale='zh-CN',is_mobile=True,has_touch=True)
    p.set_default_timeout(3800)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',serve);p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate
    if dark:ev('patch({dark:true})')
    ev(seed)
    def tap(k):
        assert not errors,errors
        p.locator('[data-act="'+k+'"]').first.tap()
    def shot(k):
        p.wait_for_timeout(265)
        p.screenshot(path=out/(str(w)+('-dark' if dark else '')+'-'+k+'.png'))
        assert not errors,errors
        assert ev('document.documentElement.scrollWidth<=innerWidth'),k
    def book(k):tap('bk:'+k)
    shot('deck')
    tap('sd:offer');p.wait_for_selector('#send-preview[data-ready=yes]');shot('sheet')
    book('share');shot('offer');book('file');shot('file');book('send')
    assert ev('packet.manifest.document.pages.length')==2
    assert ev('packet.paths.includes("common-kingfisher.jpg") && !JSON.stringify(packet.manifest).includes("common-kingfisher.jpg")')
    assert ev("""() => {const pack=newRO(docs[0],0);pack.manifest.document.pages[0].elements.find(a=>a.type==='photo').src='/bad.jpg';try{ Reading.unpack(pack);return false;}catch{return true;}}""")
    if w==393 and not dark:(out/'packet.json').write_text(json.dumps(ev('packet'),ensure_ascii=False))
    book('shelf');book('pick')
    for i in (1,2):ev(f"receive('bookImport',JSON.stringify(newRO(docs[{i}],{i})))")
    assert ev('data.received.length===3 && data.books.length===3')
    shot('shelf')
    first='1'*36
    book('search');p.locator('#read-query input').fill('荷塘')
    assert p.locator('.received-row').count()==1
    book('open,'+first);p.wait_for_selector('#reading-paper[data-ready=yes]');shot('reader')
    book('next');p.wait_for_selector('#reading-paper[data-ready=yes]');book('mark');book('contents')
    shot('toc');tap('close');book('zoom');book('zoom');tap('back')
    assert ev('data.received[2].at===1 && data.received[2].marks[0]===1')
    book('options,'+first);book('trashIt,'+first);book('trash')
    book('options,'+first);book('restore,'+first);book('local')
    book('open,'+first);p.wait_for_selector('#reading-paper[data-ready=yes]');tap('back')
    assert ev('data.received[2].at===1')
    book('online')
    ev("""() => {window.remote={id:'book_'+'a'.repeat(32),title:'荷塘手记',ownerName:'林间拾羽',owned:true,pages:2,available:true,sha256:'c'.repeat(64),publication:{status:'approved'}};
      online=true;SocialUI.own=()=>true;SocialUI.call=async op=>op==='bookList'?{items:[remote]}:remote;OnlineBooks.refresh();}""")
    tap('netbook:select,0');shot('online')
    assert not p.locator('[data-act="netbook:save"]').count()
    tap('netbook:read');p.wait_for_selector('#reading-paper[data-ready=yes]');tap('back')
    assert ev('data.received.length===3')
    assert not errors,errors
    p.close()
 b.close()
print('Received journal tests passed across five layouts')
