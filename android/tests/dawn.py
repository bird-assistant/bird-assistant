"""Observe route scoping, identification coverage and account recovery without any network."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI

def check(browser,w,h,dark,motion):
    ui=FieldUI(browser,'dawn',w,h,dark,motion)
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    p.set_default_timeout(8000)
    ev("""()=>{
      const r=(id,date,name,fav=false,photo='')=>({...fresh(),date,id,name,fav,photo,width:1200,height:800});
      patch({records:[r('a','2026-12-17','鸳鸯',true,'mandarin-water.jpg'),
       r('b','2026-11-12','鸳鸯',false,'mandarin-water.jpg'),r('c','2026-12-05','普通翠鸟',false,'common-kingfisher.jpg'),
       r('d','2026-12-05','普通翠鸟'),r('e','2026-12-02','待辨认'),r('bad','2026-02-30','白鹭',true)]});
      go('user',true);window.original=JSON.stringify(records());
    }""")
    def ratio(holder):
        assert ev("""holder=>{const c=document.querySelector(holder+' .rail-scene circle');
          const r=c.getBoundingClientRect();return r.width>20&&Math.abs(r.width-r.height)<.05}""",holder)
    ratio('.rail-pass')
    tap('rail:ride')
    assert p.locator('.rail-stops button').count()==3
    ratio('.rail-window')
    if motion=='reduce':
        assert ev("getComputedStyle($('.rail-engine')).animationName==='none'")
    tap('rail:line,1')
    assert p.locator('.rail-stops button').count()==1
    assert '普通翠鸟' in p.inner_text('.rail-stops') and '2 条' in p.inner_text('.rail-stops')
    assert '鸳鸯' not in p.inner_text('.rail-stops')
    p.select_option('.rail-month select','2026-11')
    assert ev("$('.rail-lines [aria-pressed=true]').textContent.includes('金羽')")
    assert '鸳鸯' in p.inner_text('.rail-stops')
    shot('gold')
    tap('rail:line,2')
    assert '鸳鸯' in p.inner_text('.rail-stops') and '普通翠鸟' not in p.inner_text('.rail-stops')
    assert ev("$('.rail-month select').options.length===1")
    shot('stars')
    tap('rail:print')
    p.wait_for_selector('.rail-print img')
    assert '星野号' in p.inner_text('#sheetTitle')
    tap('rail:ride')
    assert ev("$('.rail-lines [aria-pressed=true]').textContent.includes('星野')&&JSON.stringify(records())===original")
    tap('close')
    tap('focus');tap('rec:range')
    p.fill('#range-name','Alcedo atthis')
    assert '可离线比对' in p.inner_text('.range-list')
    tap('close')
    ev("""receive('photo', JSON.stringify({photo:'mandarin-water.jpg',width:1200,height:900,located:true,
        targets:[],ranks:[[166,245],[567,4]]}))""")
    assert '待辨认' in p.inner_text('.rec-heading')
    assert not p.locator('[data-act="pick:166"]').is_visible()
    tap('rec:range')
    p.fill('#range-name','<i>no such species</i>')
    assert not p.locator('.range-list button').count()
    p.fill('#range-name',ev('birds[964][1]'))
    assert p.locator('[data-act="rec:lookup,964"]').is_visible()
    shot('coverage')
    tap('rec:lookup,964')
    assert ev("page==='bird'&&chosen===964&&!data.draft.name")
    tap('pick:964')
    assert ev("page==='edit'&&data.draft.name===birds[964][0]&&JSON.stringify(records())===original")
    ui.close()

def binding(browser):
    ui=FieldUI(browser,'dawn',360,720)
    p,tap,ev,shot=ui.page,ui.tap,ui.ev,ui.shot
    ev("""()=>{
      window.sent=[];Field.permission=()=>{};
      Field.social=(op,s,id)=>{sent.push(op);setTimeout(()=>receive('account'+id,JSON.stringify({error:window.problem})),20)};
    }""")
    tap('user');tap('so:account');tap('so:auth,register');tap('so:auth,adopt')
    p.fill('#loginID','Testing')
    for problem,expected in [(401,'绑定码无效'),(409,'用户名或邮箱'),(0,'未收到绑定确认'),(404,'绑定服务暂不可用')]:
        ev("window.problem="+str(problem))
        p.fill('#loginPass','Test-form-only')
        p.fill('#pairCode','2345 6789 ABCD')
        tap('so:pair')
        p.wait_for_function("s=>$('.pair-note').textContent.includes(s)",arg=expected)
        assert ev("!$('#pairCode').value&&!$('#loginPass').value")
    shot('binding')
    p.locator('.pair-note button').click()
    assert ev("$('.sign-in').dataset.mode==='pair'&&!$('#pairCode').value&&sent.join()==='adopt,adopt,adopt,adopt'")
    ui.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(320,568,True,'reduce'),(360,696,False,'reduce'),(393,852,False,'reduce'),(412,850,False,'no-preference'),(812,375,False,'reduce')]:
        check(b,*size)
        print('Pass',size,flush=True)
    binding(b);print('Recovery messages and explicit temporary connection passed')
    b.close()
