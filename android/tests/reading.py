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
    p.set_default_navigation_timeout(18000)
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
        if k in ('offer','online'):
            geometry=ev("""()=>[...document.querySelectorAll('.sheet .book-options>.cell')].map(b=>{
              const bounds=b.getBoundingClientRect(),label=b.querySelector('.body');
              return [bounds.top,bounds.bottom,label.offsetWidth,bounds.width,b.closest('.book-options').clientWidth];
            })""")
            assert len(geometry)>=2 and all(width>=150 and x>=parent-1 for _,_,width,x,parent in geometry),(w,k,geometry)
            assert all(a[1]<=b[0]+1 for a,b in zip(geometry,geometry[1:])),(w,k,geometry)
        assert ev('document.documentElement.scrollWidth<=innerWidth') and ev('innerWidth')==w,(w,k)
    def book(k):tap('bk:'+k)
    ev("""()=>{
     window.realOwn=SocialUI.own;window.realId=SocialUI.memberId;window.realCall=SocialUI.call;window.realBook=Field.book;
     online=true;SocialUI.own=()=>true;SocialUI.memberId=()=>'local-owner';
     window.version={title:'荷塘手记',id:'sync_'+'a'.repeat(32),document:'syncdoc_'+'c'.repeat(32),state:'ready',revision:1,pages:2,bytes:101353,created:'2026-12-27T01:00:00Z'};
     SocialUI.call=async(op,p)=>{
       if(op==='places')return {revision:1,places:[{name:'荷塘',latitude:40,longitude:116},{name:'水木清华',latitude:40.12,longitude:116.4}]};
       if(op==='savePlaces'){window.sent=p;return {...p,revision:2};}
       if(op==='originals'||op==='versions')return {items:[version]};
       throw 403;
     };
     Field.book=(op,arg)=>{
       if(op==='syncUp'){window.backup=JSON.parse(arg);receive('bookSynced',JSON.stringify(version));}
       if(op==='syncDown')receive('bookRestored',JSON.stringify({owner:'local-owner',manifest:backup.manifest,links:{'media-0':'local/'+'c'.repeat(36)+'.jpg'}}));
     };
     patch({places:[{name:'本机荷塘',p:[40,116]}]});
     go('storage',true);
    }""")
    tap('vault:open');shot('vault');tap('vault:offer,0');tap('vault:upload,0')
    assert ev('backup.expectedRevision===0&&!!data.syncLinks[docs[0].id]')
    assert ev('!JSON.stringify(backup.manifest).includes("bird-readonly")')
    if w==393 and not dark:(out/'original.json').write_text(json.dumps(ev('backup'),ensure_ascii=False))
    tap('vault:offer,0');tap('vault:upload,0')
    assert ev('backup.expectedRevision===1&&backup.document===version.document')
    tap('vault:cloud');tap('vault:history,0');shot('versions')
    tap('vault:restore,0');tap('vault:down,0')
    assert ev("data.books.length===4&&data.books[0].id!==docs[0].id&&PaperKit.journalMedia(data.books[0])[0].src.startsWith('local/')")
    tap('vault:points');shot('locations');tap('vault:merge');tap('vault:confirm')
    assert ev('data.places.length===2&&data.places[0].name==="本机荷塘"')
    tap('vault:send');assert ev('!window.sent');tap('vault:put');assert ev('sent.revision===1&&sent.places.length===2')
    ev("""()=>{
     SocialUI.own=realOwn;SocialUI.call=realCall;SocialUI.memberId=realId;Field.book=realBook;online=false;
     patch({books:docs});Deck.select(docs[0].id);go('journal',true);
    }""")
    shot('deck')
    tap('sd:offer');p.wait_for_selector('#send-preview[data-ready=yes]');shot('sheet')
    book('share');shot('offer');book('file');shot('file');book('send')
    assert ev('packet.manifest.document.pages.length')==2
    assert ev('packet.paths.includes("common-kingfisher.jpg") && !JSON.stringify(packet.manifest).includes("common-kingfisher.jpg")')
    assert ev("""() => {const pack=newRO(docs[0],0);pack.manifest.document.pages[0].elements.find(a=>a.type==='photo').src='/bad.jpg';try{ Reading.unpack(pack);return false;}catch{return true;}}""")
    if w==393 and not dark:(out/'packet.json').write_text(json.dumps(ev('packet'),ensure_ascii=False))
    # Route a second, ranged video through the actual author and recipient codecs.
    if w==393 and not dark:
        ev("""()=>{
         const P=PaperKit,clip=P.element('video',{src:'local/'+'f'.repeat(36)+'.mp4',persisted:true,w:264,h:144,
           media:{version:1,duration:8,start:1.6,end:6.1,loop:true,muted:true,format:'mp4',title:'水面上的风'}});
         clip.x=40;clip.y=50;
         docs[0].pages[0].elements.push(clip);
         window.Field.playSegment=(...args)=>window.receivedPlay=args;
         const outgoing=Reading.pack(docs[0],'林间拾羽');
         if(!outgoing.paths.some(p=>p.endsWith('.mp4')))throw Error('missing clip');
        }""")
    book('shelf');book('pick')
    for i in (1,2):ev(f"receive('bookImport',JSON.stringify(newRO(docs[{i}],{i})))")
    assert ev('data.received.length===3 && data.books.length===3')
    shot('shelf')
    first='1'*36
    book('search');p.locator('#read-query input').fill('荷塘')
    assert p.locator('.received-row').count()==1
    book('open,'+first);p.wait_for_selector('#reading-paper[data-ready=yes]');shot('reader')
    if w==393 and not dark:
        p.locator('[data-act^="bk:play,"]').first.tap()
        assert ev("receivedPlay[0].startsWith('reader/')&&receivedPlay[0].endsWith('.mp4')&&receivedPlay.slice(1).join(',')==='true,1600,6100,true,true'")
    book('next');p.wait_for_selector('#reading-paper[data-ready=yes]');book('mark');book('contents')
    shot('toc');tap('close');book('zoom');book('zoom');tap('back')
    assert ev('data.received[2].at===1 && data.received[2].marks[0]===1')
    book('options,'+first);book('trashIt,'+first);book('trash')
    book('options,'+first);book('restore,'+first);book('local')
    book('open,'+first);p.wait_for_selector('#reading-paper[data-ready=yes]');tap('back')
    assert ev('data.received[2].at===1')
    book('online')
    ev("""() => {window.remote={id:'book_'+'a'.repeat(32),title:'荷塘手记',ownerName:'林间拾羽',owned:true,pages:2,available:true,sha256:'c'.repeat(64),publication:{status:'approved'}};
      online=true;SocialUI.own=()=>true;SocialUI.memberId=()=>'local-owner';SocialUI.call=async op=>op==='bookList'?{items:[remote]}:remote;OnlineBooks.refresh();}""")
    tap('netbook:select,0');shot('online')
    assert not p.locator('[data-act="netbook:save"]').count()
    tap('netbook:read');p.wait_for_selector('#reading-paper[data-ready=yes]');tap('back')
    assert ev('data.received.length===3')
    if w==393 and not dark:
        ev("""()=>{
         window.api=[];
         SocialUI.call=async(op,a)=>{
          api.push([op,a]);
          if(op==='inbox')return {items:[{profile:{nickname:'林间拾羽'},peer:'peer'}]};
          if(op==='friends')return {items:[]};
          if(op==='groups')return {items:[{state:'joined',id:'group',name:'湖畔观鸟小组'}]};
          if(op==='bookAction'&&a.action==='web')return {...remote,url:'https://example.org/reading/'+remote.id};
          if(op==='bookAction'&&a.action==='webPair')return {authorized:true};
          if(op==='bookList')return {items:[remote]};
          if(op==='preview')return {id:'preview_'+'c'.repeat(32)};
          return remote;
         };OnlineBooks.manage(remote);
        }""")
        tap('netbook:people');shot('people');tap('netbook:recipient,1')
        assert ev("!api.some(x=>x[0]==='send')")
        tap('netbook:send,1');assert ev("api.some(([op,a])=>op==='send'&&a.id==='group'&&a.book===remote.id)")
        ev("OnlineBooks.manage(remote)");tap('netbook:web');p.fill('#webcode','ABCD-2345');shot('web');tap('netbook:approve')
        assert ev("api.some(([op,a])=>op==='bookAction'&&a.action==='webPair'&&a.code==='ABCD2345')")
        ev("OnlineBooks.manage(remote)");tap('netbook:post');p.fill('#book-body','荷塘清晨的两页记录');shot('post');tap('netbook:preview')
        assert ev("!api.some(x=>x[0]==='publish')")
        tap('netbook:publish');assert ev("api.some(([op,a])=>op==='publish'&&a.preview==='preview_'+'c'.repeat(32))")
        ev("remote.owned=false;OnlineBooks.manage(remote)");tap('netbook:collect')
        assert ev("api.some(([op,a])=>op==='bookAction'&&a.action==='collect')")
        ev("remote.owned=true;OnlineBooks.manage(remote)");tap('netbook:withdraw')
        assert ev("!api.some(([op,a])=>a&&a.action==='withdraw')")
        tap('netbook:yes,withdraw');assert ev("api.some(([op,a])=>op==='bookAction'&&a.action==='withdraw')")
    assert not errors,errors
    p.close()
 b.close()
print('Received journal tests passed across five layouts')
