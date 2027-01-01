"""Portable backup review with generated IDs and a synthetic native file map."""
from fixtures import handler, mock
from field_samples import seed
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox"])
    p=b.new_page(viewport=dict(width=393,height=852),is_mobile=True,has_touch=True,locale="zh-CN",reduced_motion="reduce")
    errors=[]
    p.on("pageerror",lambda e:errors.append(e.stack))
    p.set_default_timeout(3200);p.add_init_script(mock);p.route("**/*",handler)
    p.goto("https://appassets.androidplatform.net/index.html")
    p.wait_for_selector(".hero");ev=p.evaluate;ev(seed)
    ev("go('journal',true)");p.wait_for_selector(".front[data-ready=yes]")
    assert ev("""()=>{
  const P=PaperKit;
  const journals=Array.from({length:12},(_,i)=>{
    const a=PaperKit.copy(Deck.current());a.id='wx-test-'+i;a.title='我的观鸟手帐';
    for(const t of P.journalMedia(a)){t.src='bird-backup:media-'+i;t.persisted=true}
    return a;
  });
  const files={},media=journals.map((a,i)=>{const id='media-'+i;files['bird-backup:'+id]='local/'+String(i).padStart(36,'0')+'.jpg';return {id,extension:'.jpg'}});
  const m={kind:'bird-assistant-local-backup',version:7,places:[],journals,posts:[{id:'test'}],notes:[],observations:[],media};
  window.flags=[];window.commits=0;Field.shelfRead=()=>'null';Field.archivePick=()=>receive('archiveReady','nonce');
  Field.archiveRead=(n,paths)=>JSON.stringify(paths?files:m);
  Field.archiveCancel=n=>flags.push('cancel');
  Field.archiveCommit=(n,s)=>{commits++;return Field.save(s)};
  window.rawTest=m;window.fileTest=files;
  const out=BackupFormat.project(m,files);
  let a=P.copy(m);a.media[6].extension='.heic';
  const bad=BackupFormat.project(a,files);
  const converted=BackupFormat.project(a,{...files,'bird-backup:media-6':files['bird-backup:media-6'].replace('.jpg','.png')});
  return P.validJournalCollection(journals)&&out.books.length===12&&bad.books.length===11&&
   bad.excluded.length===1&&converted.books.length===12&&converted.converted===1
 }""")
    def tap(k):p.locator('[data-act="'+k+'"]:visible').last.click()
    def choose():
        ev("closeSheet();go('storage',true)")
        tap("shelf:panel");tap("shelf:import");tap("shelf:pickZip")
    ev("rawTest.media[6].extension='.heic';window.before=JSON.stringify(data)")
    choose()
    assert "第 7 本" in p.locator(".creek-warning").inner_text()
    assert p.locator('[data-act="shelf:adopt"]').is_disabled()
    ev("Transfer.accept()")
    assert ev("!commits&&before===JSON.stringify(data)")
    p.check("#partial-ack")
    assert p.locator('[data-act="shelf:adopt"]').is_enabled()
    tap("close")
    assert ev("!commits&&before===JSON.stringify(data)")
    ev("rawTest.media[6].extension='.jpg'")
    choose();tap("shelf:adopt")
    assert ev("""commits===1&&data.books.length===12&&new Set(data.books.map(b=>b.id)).size===12&&
        data.books.every(d=>d.title==='我的观鸟手帐')&&PaperKit.validJournalCollection(data.books)""")
    choose()
    assert "跳过 12" in p.locator(".sheet").inner_text() and ev("commits===1")
    assert ev("""()=>{
        const dates=[['2026-10-01','05:21'],['2026-10-02',''],['','']];
        const records=dates.map(([date,observedTime],i)=>({...fresh(),date,observedTime,name:'模拟',id:'rec'+i,photo:'mandarin-water.jpg'}));
        const v=BackupFormat.pack({records,books:[],memos:[],stars:[],trips:[],places:[]}).manifest;
        if(v.observations[0].observedAt!=='2026-10-01T05:21:00+08:00'||v.observations[1].observedAt!==null||v.observations[2].timePrecision!=='unknown')return false;
        delete v.android;
        return JSON.stringify(BackupFormat.project(v,fileTest).records.map(r=>[r.date,r.observedTime]))===JSON.stringify(dates);
    }""")
    assert not errors,errors
    print("12 same-title distinct IDs, partial block + cancel, converted copy, reimport and observation date precision passed")
    b.close()
