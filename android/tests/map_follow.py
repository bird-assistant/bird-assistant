"""Replay the 0.5.21 area/lock issue with deterministic, reorderable responses."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out=assets.parent/'map-follow'
out.mkdir(exist_ok=True)
setup="""()=>{
 window.historyCalls=[];
 Field.streets=()=>{};
 Field.observations=Field.fieldRead=(op,v,id)=>historyCalls.push({op,s:JSON.parse(v),id});
 window.recent=()=>historyCalls.filter(c=>c.op==='records').pop();
 Field.mapRequest=(op,v,id)=>{
   const t=JSON.parse(v),c=document.createElement('canvas');
   c.width=t.width;c.height=t.height;const ctx=c.getContext('2d');
   ctx.fillStyle='#e8efdc';ctx.fillRect(0,0,c.width,c.height);
   ctx.fillStyle='#aecfde';ctx.beginPath();ctx.ellipse(c.width/2,c.height/2,c.width*.36,c.height*.38,-.1,0,7);ctx.fill();
   ctx.fillStyle='#253c33';ctx.fillText('模拟底图',10,c.height-12);
   receive('mapReq'+id,JSON.stringify({result:{image:c.toDataURL()}}));
 };
 window.reply=(name,count=1,ref=recent())=>{
  const {north,south,east,west}=ref.s;
  const items=Array.from({length:count},(_,i)=>({id:'gbif_'+(800+i),channel:'map',visibility:'public',status:'approved',
    speciesName:i===0&&count>1?'白鹭':name,source:'iNaturalist · GBIF',placeName:'水岸 '+(i+1),date:'2026-12-16',
    displayLocation:{latitude:(north+south)/2,longitude:(east+west)/2+(east-west)*(i===0&&count>1?.28:i*.002)},
    image:'/api/v1/community/publications/gbif_'+(800+i)+'/photo',sourcePhoto:{license:'CC BY 2.0'}}));
  receive('mapReq'+ref.id,JSON.stringify({result:{items,total:items.length}}));
 };
 Atlas.enter();
}"""
def run(browser,w,h):
    page=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    page.route('**/*',handler)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(mock)
    page.set_default_timeout(5000)
    page.goto('https://appassets.androidplatform.net/index.html')
    page.wait_for_selector('.hero')
    page.evaluate(setup)
    ev=page.evaluate
    def tap(action):
        page.locator('[data-act="geo:'+action+'"]:visible').first.tap()
    def shot(label):
        page.wait_for_timeout(340)
        assert ev("document.documentElement.scrollWidth<=innerWidth")
        page.screenshot(path=out/f'{w}-{label}.png')
    def pan(blocked=False):
        # Touch within the exposed map, clear of both the pins and the toolbar.
        ev("window.earlier=recent()")
        x=min(w*.38,166)
        y=ev("$('.atlas-head').getBoundingClientRect().bottom+43")
        t=page.context.new_cdp_session(page)
        for i in range(7):
            t.send('Input.dispatchTouchEvent',dict(type='touchMove' if i else 'touchStart',
                touchPoints=[{'x':x-11*i,'y':y}]))
        t.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        t.detach()
        if blocked:
            page.wait_for_timeout(400)
            assert ev('recent().id===earlier.id'), 'gesture moved a map behind its drawer'
        else:
            page.wait_for_function("()=>recent().id!==earlier.id")
    tap('tiles');tap('enable');page.wait_for_function('()=>!!recent()')
    assert '正在读取' in page.locator('.no-sites').inner_text()
    ev("reply('鸳鸯',3)")
    shot('start')
    pan()
    assert page.locator('.atlas-item button').first.is_enabled(), 'overlapping in-view record must still open during the refresh'
    ev("reply('黑天鹅',3)")
    shot('center')
    assert '黑天鹅' in page.locator('.atlas-item b').inner_text()
    assert page.locator('.atlas-item').count()==1
    tap('list');page.wait_for_timeout(300)
    tap('focus,0');page.wait_for_timeout(480)
    assert '已锁定' in page.locator('.view-total').inner_text()
    covered=ev("$('.atlas-dock').offsetWidth >= $('.atlas').clientWidth-1")
    if covered:
        pan(blocked=True)
        assert '已锁定' in page.locator('.view-total').inner_text()
        tap('preview');page.wait_for_timeout(320)
    pan()
    ev("reply('鸳鸯');reply('迟到的旧数据',4,earlier)")
    if covered:tap('list')
    shot('one')
    assert '已锁定' not in page.locator('.view-total').inner_text()
    assert page.locator('.atlas-list .atlas-item').count()==1
    assert '鸳鸯' in page.locator('.atlas-list').inner_text()
    assert page.locator('.map-dot').count()==1, 'the map toolbar must leave the centre free'
    if w<760:assert ev("$('.atlas-dock').offsetHeight<190")
    if covered:tap('preview');page.wait_for_timeout(320)
    pan();ev("reply('',0)")
    if covered:ev("Atlas.act('list')")
    shot('empty')
    assert not page.locator('.atlas-list .atlas-item').count()
    if w<760:assert ev("$('.atlas-dock').offsetHeight<215")
    if covered:tap('preview');page.wait_for_timeout(320)
    pan();ev("reply('鸳鸯',18)")
    if covered:ev("Atlas.act('list')")
    shot('many')
    assert page.locator('.atlas-item').count()==18
    queued=page.locator('.atlas-item [data-thumb]').count()
    assert 0<queued<18, (w,queued)
    print(w,'active images before scrolling',18-queued,'of 18')
    ev("$('.atlas-list').scrollTop=9999")
    page.wait_for_function("()=>!!document.querySelector('.atlas-item:last-child img[src]')")
    ev("$('.atlas-list').scrollTop=0")
    assert ev("$('.atlas-list').scrollHeight>$('.atlas-list').clientHeight")
    assert ev('''()=>{
        const a=$('.atlas-tools').getBoundingClientRect(),b=$('.tile-toggle').getBoundingClientRect();
        return !a.width||a.bottom<=b.top||a.right<=b.left||a.top>=b.bottom;
    }'''), 'zoom and layer controls overlap'
    # Locate the preview, then read its species before the area call returns.
    # A different camera must not turn a just-tapped row into a dead button.
    tap('preview')
    page.wait_for_timeout(350)
    ev("window.beforeLocate=recent().id;Atlas.act('focus,0')")
    page.wait_for_function("()=>recent().id!==beforeLocate")
    assert '白鹭' in page.locator('.atlas-item').inner_text()
    page.locator('.atlas-item [data-act^="geo:record,"]').tap()
    page.locator('[data-act="fp:guide"]').tap()
    page.wait_for_function("()=>!!FieldPages.current()")
    assert ev("FieldPages.current().b.name==='白鹭'")
    ev("reply('黑天鹅',2)")
    page.wait_for_timeout(90)
    assert ev("FieldPages.current().b.name==='白鹭'")
    ev("FieldPages.pop(true,true);FieldPages.pop(true,true)")
    assert not errors,errors
    print(w, 'pan, nearest preview, ordered list, release lock, ignore late result, short and long drawers passed')
    page.close()

def burst(browser):
    """Long inter-gesture gaps on a busy phone should not launch every lookup."""
    page=browser.new_page(viewport={'width':393,'height':853},is_mobile=True,has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',handler)
    page.add_init_script(mock)
    page.clock.install(time=1700000000)
    page.goto('https://appassets.androidplatform.net/index.html')
    page.wait_for_selector('.hero')
    page.evaluate(setup)
    page.evaluate("""()=>{
        window.draws=0;
        const paint=Field.mapRequest;
        Field.mapRequest=(op,v,id)=>{if(op==='viewport')draws++;return paint(op,v,id)};
        Atlas.act('tiles');Atlas.act('enable');
    }""")
    page.wait_for_function("()=>!!recent()&&draws>0")
    page.evaluate("reply('鸳鸯',1)")
    page.wait_for_timeout(360)
    page.clock.pause_at(1700000060)
    page.evaluate("""()=>{
        window.draws=0; historyCalls.length=0;
        const s=$('.atlas-surface');
        window.dragStart=()=>{
            s.onmousedown({clientX:140,clientY:240});
            s.onmousemove({clientX:106,clientY:250,buttons:1});
        };
        window.dropMap=()=>s.onmouseup({type:'mouseup'});
    }""")
    # A new gesture is already underway when the old 120 ms timer would fire.
    page.evaluate("dragStart();dropMap()")
    page.clock.run_for(70)
    page.evaluate('dragStart()')
    page.clock.run_for(320)
    assert page.evaluate('historyCalls.length')==0, 'previous viewport requested while dragging'
    page.evaluate('dropMap()')
    for _ in range(8):
        page.clock.run_for(108)
        page.evaluate("dragStart();dropMap()")
    page.clock.run_for(240)
    totals=page.evaluate("[draws, ...['records','cells'].map(k=>historyCalls.filter(c=>c.op===k).length)]")
    assert 1<=totals[0]<=2 and totals[1:]==[1,1],totals
    page.evaluate("reply('白鹭',1)")
    page.clock.run_for(350)
    assert '白鹭' in page.locator('.atlas-item').inner_text()
    assert not errors,errors
    print('Interrupted pan and eight 108 ms gestures: map, record, cluster requests', totals,flush=True)
    page.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    burst(b)
    for w,h in [(393,890),(320,568),(812,375),(673,791)]:run(b,w,h)
    b.close()
