"""The production map with controlled, unordered public callbacks. No network, no tokens."""
import os
from playwright.sync_api import sync_playwright
from fixtures import mock,assets,handler

out=assets.parent/'regions'
out.mkdir(exist_ok=True)
bridge="""()=>{
 window.calls=[];window.loaded=false;
 Field.streets=on=>window.loaded=on;
 Field.observations=(op,json,id)=>calls.push({op,id,args:JSON.parse(json)});
 Field.mapRequest=(op,json,id)=>calls.push({op,id,args:JSON.parse(json)});
 window.last=op=>calls.filter(r=>r.op===op).slice(-1)[0];
 window.deliver=(op,result,id=last(op).id)=>receive('mapReq'+id,JSON.stringify({result}));
 window.frame=()=>{const v=last('viewport').args,c=document.createElement('canvas');c.width=v.width;c.height=v.height;
  deliver('viewport',{image:c.toDataURL(),scale:1});};
 window.demo=()=>{
  const {latitude,longitude}=last('viewport').args;
  const groups=[[-.01,-.022,23],[.042,.045,200],[.023,-.073,51],[-.046,.055,7],[-.068,-.056,8],[.11,-.025,14]];
  deliver('cells',{total:303,clusters:groups.map(([a,b,count])=>({latitude:latitude+a,longitude:longitude+b,visibility:'public',count}))});
  const sources=['iNaturalist · GBIF','羽迹社区','Birda · GBIF'];
  const names=['普通翠鸟','白鹭','大山雀','鸳鸯','灰喜鹊','白头鹎'];
  deliver('records',{total:303,nextCursor:'next',items:groups.map(([a,b],i)=>({speciesName:names[i],displayLocation:{latitude:latitude+a,longitude:longitude+b},visibility:'public',status:'approved',channel:'map',id:i%3===1?'map_'+String(i+1).repeat(32):'gbif_'+i,source:sources[i%3],date:'2026-12-14',placeName:'海淀区'}))});
 };
 Atlas.enter();
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False)]:
        p=b.new_page(viewport={'width':w,'height':h},locale='zh-CN',has_touch=True,is_mobile=True)
        p.add_init_script(mock);p.route('**/*',handler)
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.set_default_timeout(6000)
        p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
        p.wait_for_selector('.hero')
        ev=p.evaluate
        if dark:ev("patch({dark:true});render()")
        ev(bridge)
        p.wait_for_timeout(300)
        assert ev('!calls.length&&!loaded')
        def tap(k):p.locator('[data-act="geo:'+k+'"]:visible').first.click()
        def shot(name):
            p.wait_for_timeout(320)
            p.screenshot(path=out/f'{w}-{name}.png')
            assert ev("document.documentElement.scrollWidth<=innerWidth")
            assert not err,err
        tap('tiles');tap('enable');p.wait_for_timeout(380)
        assert ev("loaded&&calls.length===3&&last('records').args.south<last('records').args.north"),(err,ev('calls'))
        ev("frame();demo()")
        shot('map')
        assert ev("$('.view-total').textContent.includes('303') && $('.site-origin').textContent==='iNaturalist'&&!!$('.cell-dot')"),(w,err,ev("$('.view-total').textContent"))
        assert ev("calls.filter(x=>x.op==='records').length===1")
        tap('expand');shot('list')
        assert ev("document.body.innerText.includes('Birda')&&document.body.innerText.includes('羽迹')")
        tap('more')
        assert ev("last('records').args.cursor==='next'")
        ev("""deliver('records',{total:303,nextCursor:'',items:[{visibility:'private',id:'gbif_23',speciesName:'forbidden',displayLocation:{latitude:40,longitude:116.3},channel:'map',status:'approved'}]})""")
        assert ev("!document.body.innerText.includes('forbidden')&&document.querySelectorAll('.atlas-item').length===6")
        tap('expand');tap('scope');tap('setScope,external')
        p.wait_for_timeout(340)
        assert ev("last('cells').args.origin==='external'&&last('records').args.cursor===''")
        ev("window.old=last('records').id;act('geo:plus');act('geo:plus');act('geo:plus')")
        p.wait_for_timeout(350)
        assert ev("$('.atlas-tiles').hidden && last('records').id!==old")
        ev("frame();demo();deliver('records',{items:[],total:0},old)")
        p.wait_for_timeout(240)
        assert ev("$('.view-total').textContent.includes('303')&&!$('.atlas-tiles').hidden")
        tap('time');tap('setTime,30');p.wait_for_timeout(380)
        assert ev("last('cells').args.startDate&&last('records').args.endDate")
        ev("frame();demo()")
        tap('tiles');tap('hide')
        ev("window.n=calls.length;act('geo:plus')")
        p.wait_for_timeout(340)
        assert ev('calls.length===n&&!loaded')
        assert not err,err
        print(w,'public cells, sources, pagination, stale results, bounded zoom and opt-out passed')
        p.close()
    b.close()
