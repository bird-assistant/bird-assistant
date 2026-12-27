"""Exercise separate preview and list states, gestures, repeated focus and interruption."""
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
import os

out=assets.parent/'sighting-motion'
out.mkdir(exist_ok=True)
before=os.getenv('RECORD_BASELINE')=='1'

setup="""()=>{
  window.calls=[];
  Field.streets=x=>{};
  Field.observations=Field.fieldRead=Field.mapRequest=(op,v,id)=>calls.push({id,op,s:JSON.parse(v)});
  window.last=op=>calls.filter(k=>op===k.op).pop();
  window.send=(op,result)=>receive('mapReq'+last(op).id,JSON.stringify({result}));
  window.list=()=>document.querySelector('.atlas-list');
  window.title=()=>document.querySelector('.dock-grip b').textContent;
  window.topDiff=()=>{const box=list(),el=box.querySelector('.picked');return el.getBoundingClientRect().top-box.getBoundingClientRect().top;};
  window.samples=[];
  window.follow=()=>{
    const box=list();window.samples=[];const start=performance.now();
    function tick(now){
      if(!box.isConnected)return;
      samples.push([Math.round(now-start),Math.round(box.scrollTop)]);
      if(now-start<490)requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  };
  Atlas.enter();
}"""
populate="""()=>{
 const c=document.createElement('canvas'),{latitude,longitude,width,height}=last('viewport').s;
 c.width=width;c.height=height;
 send('viewport',{image:c.toDataURL(),scale:1});
 const names=['黑天鹅','灰蓝山雀','白鹭','普通翠鸟','鸳鸯','小䴙䴘','苍鹭','大山雀'];
 window.recordsForMap=Array.from({length:36},(_,i)=>({
   speciesName:names[i%names.length],placeName:['所选公开位置','约十公里范围','荷塘西岸'][i%3],
   id:'gbif_'+(1000+i),date:'2026-11-'+(29-i%14),channel:'map',status:'approved',
   visibility:'public',source:i%4===2?'Birda · GBIF':'iNaturalist · GBIF',
   image:'/api/v1/community/publications/gbif_'+(1000+i)+'/photo',
   sourcePhoto:{credit:'示例',license:'CC BY 2.0'},
   displayLocation:{latitude:latitude+i*.001,longitude:longitude+(i%3-1)*.008}
 }));
 send('cells',{clusters:[],total:36});send('records',{items:recordsForMap,total:36});
}"""
def run(browser,w,h,dark,reduce):
    p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN',
                       reduced_motion='reduce' if reduce else 'no-preference')
    p.add_init_script(mock)
    p.route('**/*',handler)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(7500)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
    p.wait_for_selector('.hero')
    ev=p.evaluate
    name=str(w)+('-dark' if dark else '-light')+('-reduce' if reduce else '')
    def shot(tag):
        p.screenshot(path=out/(name+'-'+tag+'.png'))
        assert not errors,errors
    def hit(key):
        p.locator('[data-act="geo:'+key+'"]:visible').first.tap()
    if dark:ev('patch({dark:true});render()')
    ev(setup)
    hit('tiles');hit('enable')
    for _ in range(70):
        if ev("last('records')&&last('cells')&&last('viewport')"):break
        p.wait_for_timeout(80)
    else:raise AssertionError("No settled viewport")
    ev(populate)
    p.wait_for_timeout(340)
    shot('preview')
    assert ev("title()==='本区域鸟讯'&&document.querySelectorAll('.atlas-item').length===1")
    hit('expand')
    p.wait_for_timeout(360)
    shot('expanded')
    ev("window.oldList=list();window.oldFirst=list().firstElementChild;follow()")
    hit('focus,1')
    p.wait_for_timeout(530)
    shot('focus')
    print(name,ev('[title(),Math.round(topDiff()),samples.slice(0,7)]'),flush=True)
    if before:
        p.close()
        return
    assert ev("title()==='本区域观察'&&Math.abs(topDiff())<=1&&list()===oldList&&oldFirst.isConnected")
    assert ev("""()=>{
      const row=list().querySelector('.picked'),style=getComputedStyle(row);
      const focus=row.querySelector('[data-act^="geo:focus"]');
      const fill=style.backgroundImage+' '+getComputedStyle(row,'::before').backgroundImage;
      return style.borderTopLeftRadius==='0px'&&fill.includes('linear-gradient')&&
       focus.getAttribute('aria-pressed')==='true'&&list().querySelectorAll('[aria-pressed=true][data-act^="geo:focus"]').length===1
    }""")
    ev("follow(); Atlas.act('focus,5')")
    if reduce:assert ev('Math.abs(topDiff())<1')
    p.wait_for_timeout(515)
    samples=ev('samples.map(a=>a[1])')
    assert ev('Math.abs(topDiff())<=1 && oldFirst.isConnected')
    assert samples==sorted(samples),samples
    if not reduce:assert len(set(samples))>=3,samples
    # A queued viewport response must neither unlock the frozen list nor rewind a glide.
    ev("Atlas.act('focus,9')")
    p.wait_for_timeout(70)
    ev("Atlas.act('focus,3');send('records',{items:[],total:0})")
    p.wait_for_timeout(450)
    assert ev("""Math.abs(topDiff())<1&&list()===oldList&&list().children[3].classList.contains('picked')""")
    ev("Atlas.act('focus,12')")
    p.wait_for_timeout(60)
    ev("list().dispatchEvent(new Event('touchstart'));list().scrollTop=119")
    p.wait_for_timeout(410)
    assert ev("Math.abs(list().scrollTop-119)<=1")
    ev("Atlas.act('focus,35')")
    p.wait_for_timeout(470)
    assert ev("Math.abs(list().scrollTop+list().clientHeight-list().scrollHeight)<2")
    assert ev("document.documentElement.scrollWidth<=innerWidth")
    # A new cluster never inherits the previous region's deep scroll anchor.
    ev("Atlas.act('pin,'+Array.from({length:16},(_,i)=>i).join(','))")
    p.wait_for_timeout(375)
    assert ev("title()==='此位置观察'&&list().scrollTop===0&&list().children[0].classList.contains('picked')")
    hit('preview');p.wait_for_timeout(330)
    assert ev("title()==='本区域鸟讯'&&!list()&&document.querySelectorAll('.atlas-item').length<=1")
    assert not errors,errors
    p.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for spec in [(360,644,False,False),(393,852,False,False),(320,568,True,False),(812,375,False,False),(360,780,True,True)]:
        run(b,*spec)
    b.close()
