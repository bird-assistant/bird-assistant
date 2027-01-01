"""Local backup merge, acknowledgement paths and dangling-photo recovery."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import fixtures
out=fixtures.assets.parent/'shelf';out.mkdir(exist_ok=True)
seed=(Path(__file__).parent/'visual.py').read_text().split('seed = """')[1].split('"""')[0]
with sync_playwright() as engine:
    b=engine.chromium.launch(executable_path=os.environ["CHROME"],args=['--no-sandbox'])
    p=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN')
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(3800)
    p.route('**/*',fixtures.handler);p.add_init_script(fixtures.mock)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate;ev(seed);ev("go('journal',true)");p.wait_for_selector('.front[data-ready=yes]')
    ev("""()=>{
     Field.shelfRead=()=>localStorage.copy||'null';
     Field.shelfWrite=s=>{if(window.noSpace)return false;localStorage.copy=s;return true;};
     Field.shelfPlan=id=>receive('shelfPlan',id+'|'+JSON.stringify({token:'proof',parts:[{records:1,books:1,memos:1,files:0,bytes:0}]}));
     Field.shelfPart=(token,i)=>{window.gave=token==='proof'&&i===0;receive('shelfDone','saved');};
     Field.shelfScan=()=>receive('shelfScan',JSON.stringify({missing:[],photos:[{photo:'mandarin-water.jpg',width:320,height:240}]}));
     patch({records:[{id:'one',name:'鹭',photo:'mandarin-water.jpg',note:'湖边'}],books:[PaperKit.copy(Deck.current())],memos:[{id:'old',title:'旧笔记',body:'旧内容'},{id:'bin',removed:true}],draft:null});
     go('storage',true);
    }""")
    def tap(k):p.locator('[data-act="'+k+'"]').first.click()
    def shot(n):
        p.wait_for_timeout(270);assert not errors,errors
        p.screenshot(path=out/(n+'.png'))
    tap('shelf:panel');ev('window.noSpace=true');tap('shelf:write')
    assert ev('!localStorage.copy')
    ev('window.noSpace=false');tap('shelf:write');shot('copy')
    assert ev("JSON.parse(localStorage.copy).memos.length===1")
    # Transfer fresh files by nonce, keeping local edits and isolating user preferences.
    ev("""()=>{
     const key='local/11111111-1111-1111-1111-111111111111.jpg'
     const target=key.replaceAll('1','2')
     window.source=JSON.parse(localStorage.copy)
     source.records.push({id:'new',name:'鹈鹕',date:'2026-12-27',photo:key,point:[40,116]})
     const book=PaperKit.copy(source.books[0]);book.id='new-book';PaperKit.journalMedia(book)[0].src=key;source.books.push(book)
     const media={version:1,start:0,end:2,duration:2,loop:false,muted:false,title:'晨曲',format:'m4a'};
     const files={};
     for(const ext of ['jpg','mp4','m4a','png'])files[key.replace('jpg',ext)]=target.replace('jpg',ext);
     source.memos.push({id:'new-note',body:'岸边',link:'new',attachments:[
      {type:'photo',src:key,original:key.replace('jpg','png'),shape:2,crop:{angle:90,zoom:1.5,cropX:80,cropY:23,mode:'cover',rim:1,paint:0}},
      {type:'video',src:key.replace('jpg','mp4'),media:{...media,poster:key,format:'mp4'}},
      {type:'audio',src:key.replace('jpg','m4a'),media}]})
     source.dark=!data.dark;source.nick='must never be copied';source.online=true
     window.base=JSON.stringify(data)
     Field.archivePick=()=>receive('archiveReady','nonce')
     Field.archiveRead=(n,paths)=>JSON.stringify(paths?files:source)
     Field.archiveCancel=n=>window.aborted=n
     Field.archiveCommit=(n,s)=>n==='nonce'&&!window.refuse&&Field.save(s)
    }""")
    def choose():
        tap('shelf:import');tap('shelf:pickZip')
    ev("source.memos[1].attachments[1].media.poster='local/missing.jpg'")
    choose();assert ev("$('#sheetTitle').textContent==='未导入'&&JSON.stringify(data)===base");tap('close')
    ev("source.memos[1].attachments[1].media.poster=source.records[1].photo")
    tap('shelf:panel');choose();shot('zip-review')
    assert p.locator('[data-act="shelf:adopt"]').count()==1
    tap('close')
    assert ev("aborted==='nonce'&&base===JSON.stringify(data)")
    tap('shelf:panel');choose();ev('window.refuse=true');tap('shelf:adopt')
    assert ev('base===JSON.stringify(data)')
    tap('shelf:panel');choose();ev('window.refuse=false');tap('shelf:adopt')
    assert ev("""()=>{
      const r=byId('new'),d=data.books.find(b=>b.id==='new-book')
      const [a,v,m]=data.memos.find(n=>n.id==='new-note').attachments;
      return a.src===r.photo&&a.original.startsWith('local/222')&&a.crop.angle===90&&a.shape===2&&
       v.src.startsWith('local/222')&&v.media.poster===r.photo&&m.src.startsWith('local/222')&&m.media.title==='晨曲'&&
       !!r&&r.photo.startsWith('local/222')&&r.photo===PaperKit.journalMedia(d)[0].src&&
       data.nick===JSON.parse(base).nick&&data.dark===JSON.parse(base).dark&&data.memos.length===3
    }""")
    tap('shelf:panel');choose();shot('zip-repeat')
    assert not p.locator('[data-act="shelf:adopt"]').count()
    ev("window.kept=JSON.stringify(data.books);window.oldCount=data.books.length")
    p.locator('.move-books summary').click()
    tap('shelf:book,0')
    assert ev("JSON.stringify(data.books)===kept") and p.locator('[data-act="shelf:adopt"]').count()==1
    tap('shelf:book,0')
    assert not p.locator('[data-act="shelf:adopt"]').count()
    tap('shelf:book,0');tap('shelf:adopt')
    assert ev("data.books.length===oldCount+1&&JSON.stringify(data.books.slice(0,oldCount))===kept&&PaperKit.validJournalCollection(data.books)&&data.books[oldCount].title.endsWith('（恢复副本）')")
    assert p.locator('.grove-receipt').count()==1
    ev("source.records[1].photo='local/invalid.jpg'")
    tap('shelf:panel');choose()
    assert ev("$('#sheetTitle').textContent==='未导入'")
    tap('close');ev("write(JSON.parse(base));render()");tap('shelf:panel')
    tap('shelf:export');assert not ev('!!window.gave');tap('shelf:zip,0');assert ev('gave');tap('close')
    ev("patch({records:[{id:'one',name:'鹭',photo:'mandarin-water.jpg',note:'湖边'}],books:[PaperKit.copy(Deck.current())],memos:[{id:'old',title:'修改后',body:'较新'}],records:[],books:[]})")
    tap('shelf:panel');tap('shelf:merge');tap('shelf:restore')
    assert ev("data.books.length===1&&data.records.length===1&&data.memos[0].title==='修改后'")
    tap('shelf:panel');tap('shelf:merge');assert not p.locator('[data-act="shelf:restore"]').count()
    tap('close');tap('shelf:scan');shot('scan');tap('shelf:recover,0')
    assert ev("page==='edit'&&data.draft.photo==='mandarin-water.jpg'")
    ev("window.originalDraft=JSON.stringify(data.draft);go('storage',true)");tap('shelf:scan')
    assert not p.locator('[data-act="shelf:recover,0"]').count()
    tap('shelf:peek,0')
    assert not p.locator('[data-act="shelf:recover,0"]').count()
    ev("Shelf.act('recover,0')")
    assert ev("page==='storage'&&originalDraft===JSON.stringify(data.draft)")
    tap('close');tap('shelf:panel');tap('shelf:forget');tap('shelf:erase')
    assert ev('!localStorage.copy&&data.records.length===1&&data.books.length===1')
    ev("""()=>{
     Field.shelfScan=()=>receive('shelfScan',JSON.stringify({missing:['local/missing.jpg'],photos:[{photo:'mandarin-water.jpg',width:320,height:240},{photo:'common-kingfisher.jpg',width:800,height:600}]}));
     patch({draft:null,records:[{...records()[0],photo:'local/missing.jpg'}]});
    }""")
    tap('shelf:scan');tap('shelf:match,0');shot('choose');tap('shelf:attach,1');shot('relink')
    assert ev("records()[0].photo==='local/missing.jpg'")
    tap('shelf:link')
    assert ev("records()[0].photo==='common-kingfisher.jpg'&&records()[0].note==='湖边'&&records()[0].width===800")
    assert not errors,errors
    print('Snapshot, missing-ID restore, conflict preservation, scan, cancel and export consent passed')
    b.close()
