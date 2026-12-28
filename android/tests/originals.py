"""Reversible deletion of editable originals, filters, conflict recovery and media ownership."""
from fixtures import mock, handler, assets
from playwright.sync_api import sync_playwright
import os

out = assets.parent / 'originals'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False)]:
        p=browser.new_page(viewport=dict(width=w,height=h),locale='zh-CN',is_mobile=True,has_touch=True)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(6800)
        p.route('**/*',handler)
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev("""dark=>{
         const a=['mandarin-water','common-kingfisher','honghu-lotus'].map((src,i)=>{
           const title=['西岸的鸳鸯','站在水边的普通翠鸟','一池秋光'][i];
           const d=PaperKit.makeJournal([{src:src+'.jpg',label:title,width:1200,height:800,persisted:true}],title);
           d.createdAt=d.updatedAt='2026-12-2'+i+'T04:12:00.000Z';return d
         });
         window.orig=a[0];patch({books:a,dark});act('journal');
        }""",dark)
        def press(s):p.locator('[data-act="'+s+'"]').first.click()
        def shot(name):
            p.wait_for_timeout(290)
            assert ev("document.documentElement.scrollWidth===innerWidth && $('.sheet').scrollWidth<=$('.sheet').clientWidth+1")
            p.screenshot(path=out/f'{w}-{name}.png')
        def discard():
            p.wait_for_selector('.front[data-ready=yes]')
            press('sd:discard');press('sd:dropBook')
        press('sd:library');shot('library')
        p.locator('.book-dates summary').click()
        p.fill('#book-from','2026-12-21')
        assert p.locator('#matches button').count()==2
        p.fill('#book-to','2026-12-20')
        assert p.locator('#matches button').count()==0
        press('close')
        discard()
        assert ev("data.books.length===2&&data.bookBin[0].book.id===orig.id")
        p.locator('.undo-book').click()
        assert ev('!data.bookBin.length&&data.books[0].id===orig.id')
        discard();discard()
        saved=ev('localStorage.data')
        p.reload();p.wait_for_selector('.hero')
        ev("act('journal')");press('sd:library');press('orig:bin');shot('recovery')
        assert ev('localStorage.data')==saved
        item=ev('data.bookBin[0].id')
        press('orig:ask,'+item);ev('window.fail=true');press('orig:purge,'+item)
        assert ev('localStorage.data')==saved
        ev('window.fail=false');press('close');press('sd:library');press('orig:bin')
        ev("patch({books:[...data.books,PaperKit.copy(data.bookBin[0].book)]})")
        press('orig:restore,'+item);press('orig:copy,'+item)
        assert ev("data.books.length===3&&data.bookBin.length===1&&PaperKit.validJournalCollection(data.books)")
        assert not errors,errors
        p.close()
        print('Passed originals',w)
    browser.close()
