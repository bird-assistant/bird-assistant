"""Check year and date navigation, anonymous artwork, and consent to export."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser, w, h, dark, motion):
    ui = FieldUI(browser, 'annual', w, h, dark, motion)
    p, ev, tap, shot = ui.page, ui.ev, ui.tap, ui.shot
    ev("""()=>{
      const rows=[],add=(date,name='PRIVATE-BIRD')=>rows.push({...fresh(),date,name,id:'id-'+rows.length,
                      location:'SECRET-PLACE',note:'SECRET-NOTE',photo:''});
      add('2024-02-29');add('2024-02-29','待辨认');add('2024-02-29',' PRIVATE-BIRD ');
      add('2025-02-29');add('2024-02-30');add('invalid');add('');add('2023-01-31');add('2026-06-31');
      [3,6,1,7,11,6,15,8,4,10,3,5].forEach((n,m)=>{
        for(let i=0;i<n;i++)add('2026-'+String(m+1).padStart(2,'0')+'-'+String(i+1).padStart(2,'0'),'私密鸟名'+i);
      });
      patch({records:rows});go('user',true);
      window.sent=[];Field.send=(s,f)=>sent.push([s.length,f]);
      const ctx=CanvasRenderingContext2D.prototype,draw=ctx.fillText;
      window.labels=[];ctx.fillText=function(t,...args){if(this.canvas.width===1200)labels.push(String(t));return draw.call(this,t,...args);};
    }""")
    tap('rail:ride')
    shot('window')
    tap('rail:year,2026-12')
    p.wait_for_timeout(400)
    shot('feathers')
    assert ev("$('.annual-bar select').options.length===3&&$('.annual-frame canvas').getAttribute('aria-label').includes('79 天')")
    assert ev("$('.annual-months [aria-pressed=true]').getAttribute('data-act')==='year:month,11'")
    assert ev("""()=>{const rect=$('.annual-frame').getBoundingClientRect();
       return Array.from(document.querySelectorAll('.annual-months button')).every((b,i)=>{
         const r=b.getBoundingClientRect(),x=(r.left+r.width/2-rect.left)/rect.width;
         return r.right<rect.right&&r.left>rect.left&&Math.abs(x-(120+i%6*192)/1200)<.003;
       })}""")
    tap('year:month,6')
    shot('july')
    assert p.locator('.annual-days>div button').count()==15
    tap('year:print')
    p.wait_for_selector('.annual-proof img')
    assert ev("$('.annual-proof img').naturalWidth===1200&&sent.length===0")
    shot('proof')
    tap('year:save')
    tap('year:share')
    assert ev("sent.length===2&&!sent[0][1]&&sent[1][1]&&sent[0][0]>5000")
    ev('back()')
    p.select_option('.annual-bar select','2024')
    assert ev("$('.annual-frame canvas').getAttribute('aria-label')==='2024 年观察 1 天，记录 1 个鸟名，共 3 条'")
    assert p.locator('.annual-months button:disabled').count()==11
    assert ev("!(/SECRET|PRIVATE|私密|2024-|2026-/.test(labels.join(' ')))")
    shot('leap')
    tap('year:day,2024-02-29')
    assert ev("page==='calendar'&&!FieldPages.active()")
    ev("go('user',true)")
    tap('rail:ride')
    tap('rail:year,2026-12')
    p.select_option('.annual-bar select','2023')
    ev("back()")
    assert ev("$('.rail-month select').value==='2023-01'")
    assert p.locator('.rail-stops button').count()==1
    ui.close()
    print(w,'annual print, dates, privacy, month selection and back passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(393,852,False,'no-preference'),(320,568,True,'reduce'),(812,375,False,'reduce')]:
        check(b,*size)
    b.close()
