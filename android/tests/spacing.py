"""Check alignment inside real packaged controls, including scrolled forms and reduced height."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'spacing',w,h,dark)
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    p.set_default_timeout(12000)
    ev("""()=>{
      const row=(id,date,name,photo)=>({...fresh(),id,date,name,photo,fav:true,width:1200,height:800});
      patch({records:[row('a','2026-12-17','鸳鸯','mandarin-water.jpg'),
                      row('b','2026-12-11','普通翠鸟','common-kingfisher.jpg')]});
      go('user',true);
    }""")
    original=ev("JSON.stringify(records())")
    tap('rail:ride')
    for line in range(3):
        tap('rail:line,'+str(line))
        assert ev("""()=>{
           const print=$('[data-act="rail:print"]'),dismiss=$('.sheet-dismiss'),active=$('.rail-lines [aria-pressed=true]');
           const fill=e=>getComputedStyle(e).backgroundColor;
           const month=$('.rail-month'), tools=$('.trail-pair');
           const gap=tools.getBoundingClientRect().top-month.getBoundingClientRect().bottom;
           return fill(active)===fill(print)&&fill(print)!==fill(dismiss)&&gap>=8&&gap<=16&&
               [print,dismiss,...document.querySelectorAll('.rail-lines button')].every(b=>b.offsetHeight>=44);
        }"""), (w,line)
    shot('ticket')
    tap('rail:book,2026-12,2')
    for index in (0,1):
        fold=p.locator('details.creek-filter').nth(index)
        summary=fold.locator('summary')
        summary.scroll_into_view_if_needed()
        # The line box was stuck at the top of the 48px disclosure.
        assert summary.evaluate("""s=>{
           const r=document.createRange();r.selectNodeContents(s);
           const b=s.getBoundingClientRect(),t=r.getBoundingClientRect();
           return b.height>=44&&b.height<=58&&Math.abs((b.top+b.bottom-t.top-t.bottom)/2)<2.5;
        }"""),(w,index)
        summary.click()
        assert fold.evaluate("n=>n.open")
        shot('expanded-'+str(index))
        summary.click()
    ev("$('.sheet').scrollTop=0")
    shot('journal')
    tap('close')
    tap('so:account')
    tap('so:auth,register')
    tap('so:auth,adopt')
    p.locator('#pairCode').focus()
    p.set_viewport_size({'width':w,'height':max(275,int(h*.62))})
    for target in ('#pairCode','#loginID','#loginEmail','#loginPass','#pairCode'):
        p.locator(target).focus()
        p.wait_for_function("""s=>{
           const node=document.querySelector(s),b=node.getBoundingClientRect(),box=$('.sheet').getBoundingClientRect();
           return document.activeElement===node && b.top>=box.top-1 && b.bottom<=box.bottom+1 &&
              document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===node;
        }""",arg=target)
    shot('short-form')
    p.set_viewport_size({'width':w,'height':h})
    p.locator('#pairCode').blur()
    p.wait_for_timeout(200)
    ev("$('.sheet').scrollTop=$('.sheet').scrollHeight")
    shot('binding')
    tap('close')
    tap('focus')
    assert ev("""()=>{
      const buttons=[...document.querySelectorAll('.rec-inputs button')];
      return buttons.length===4&&buttons.every(b=>{
       const r=b.getBoundingClientRect(), icon=b.querySelector('svg').getBoundingClientRect();
       const label=b.querySelector('span').getBoundingClientRect();
       const center=x=>x.left+x.width/2;
       return r.width>=44&&r.height>=44&&label.width<=r.width&&label.height<26&&
        (innerWidth>=560||Math.abs(center(label)-center(icon))<1&&label.top-icon.bottom>=3);
      });
    }"""),w
    shot('tools')
    assert ev('JSON.stringify(records())')==original
    ui.close()
    print(w,h,'dark' if dark else 'light','ticket, disclosures, keyboard and tools passed',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
        for size in [(320,568,False),(360,696,True),(393,852,False),(412,850,True),(812,375,False)]:
            check(b,*size)
        b.close()
