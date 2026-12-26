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
     Field.shelfExport=()=>window.gave=true;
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
    tap('shelf:export');assert not ev('!!window.gave');tap('shelf:zip');assert ev('gave')
    ev("patch({records:[{id:'one',name:'鹭',photo:'mandarin-water.jpg',note:'湖边'}],books:[PaperKit.copy(Deck.current())],memos:[{id:'old',title:'修改后',body:'较新'}],records:[],books:[]})")
    tap('shelf:panel');tap('shelf:merge');tap('shelf:restore')
    assert ev("data.books.length===1&&data.records.length===1&&data.memos[0].title==='修改后'")
    tap('shelf:panel');tap('shelf:merge');assert not p.locator('[data-act="shelf:restore"]').count()
    tap('close');tap('shelf:scan');shot('scan');tap('shelf:recover,0')
    assert ev("page==='edit'&&data.draft.photo==='mandarin-water.jpg'")
    ev("go('storage',true)");tap('shelf:scan');tap('shelf:recover,0');assert ev("page==='storage'")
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
