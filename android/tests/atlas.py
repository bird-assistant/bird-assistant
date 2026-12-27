"""Exercise the shipped map, with simulated Tencent responses, permissions and native location."""
import os
from playwright.sync_api import sync_playwright
import fixtures

out=fixtures.assets.parent/'atlas';out.mkdir(exist_ok=True)
example="""()=>{
 const spots=[['鸳鸯',39.994,116.303],['苍鹭',40.002,116.313],['大山雀',40.002,116.313],['白鹭',39.993,116.313],['燕雀',40.001,116.3],['普通翠鸟',39.996,116.298],['绿头鸭',39.991,116.31]];
 network.map={items:spots.map(([speciesName,latitude,longitude],i)=>({speciesName,placeName:'圆明园',displayLocation:{latitude,longitude},date:dateNow(),source:'样例',id:'map_'+String(i+1).repeat(32),image:i?'':'/api/v1/community/publications/map_'+'1'.repeat(32)+'/photo'}))};
 Field.locate=()=>setTimeout(()=>receive('fix','[39.993,116.30,40]'),40);
 window.tilePermission=false;Field.streets=b=>window.tilePermission=b;
 Field.nearby=(s,n,w,e,t)=>{window.bounds=[s,n,w,e];receive('area'+t,JSON.stringify(network.map));};
 online=true;netPage='map';Atlas.enter();
}"""
with sync_playwright() as engine:
 b=engine.chromium.launch(executable_path=os.environ["CHROME"],args=['--no-sandbox'])
 for w,h,dark in ([(393,852,False),(320,568,True),(812,375,False),(680,791,True)]):
    errors=[];p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    p.set_default_timeout(3500);p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',fixtures.handler);p.add_init_script(fixtures.mock)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate
    if dark:ev('patch({dark:true});render()')
    def tap(a):
        prefix='.sheet ' if p.locator('.sheet').count() else ''
        p.locator(prefix+'[data-act="'+a+'"]:visible').first.tap()
    def shot(n):
        p.wait_for_timeout(270)
        assert ev("document.documentElement.scrollWidth<=innerWidth+1"),n
        assert not errors, errors
        p.screenshot(path=out/(str(w)+('-dark-' if dark else '-')+n+'.png'))
    ev("Atlas.enter()");shot('start')
    assert not ev("!!document.querySelector('.atlas-tiles img')")
    ev(example);shot('offline')
    assert ev("!window.tilePermission && !document.querySelector('.atlas-tiles img')")
    assert ev('Atlas.distance(Atlas.inverse(Atlas.gcj([39.97,116.3])),[39.97,116.3])<0.0001')
    assert ev('Atlas.distance(Atlas.unproject(Atlas.project([-40,179.999])),[-40,179.999])<0.0001')
    assert ev('Atlas.distance(Atlas.gcj([39.99,116.3]),[39.99126376334438,116.30608416468297])<0.0001')
    assert p.locator('.map-dot').count()>0
    tap('geo:tiles')
    assert p.locator('[data-act="geo:mapPair"]').count()
    tap('close')
    ev("""()=>{
      SocialUI.own=()=>true;
      SocialUI.call=async (op,args)=>{
        if(op==='district')return {available:true,label:'北京市 · 海淀区'};
        if(op==='geocode')return {available:true,title:args.name,areaLabel:'海淀区',latitude:39.996,longitude:116.31};
        window.lastRequest=args;
        if(!window.readyMap)throw 503;
        const canvas=document.createElement('canvas');canvas.width=args.width;canvas.height=args.height;
        return {image:canvas.toDataURL()};
      };
    }""")
    tap('geo:tiles');tap('geo:enable');p.wait_for_timeout(450)
    p.wait_for_load_state('networkidle',timeout=60000);shot('street')
    assert p.is_visible('.atlas-no')
    if w==393:
        ev("window.readyMap=true")
        tap('geo:tiles');tap('geo:enable')
        p.wait_for_selector('.atlas-tiles img')
        assert ev("lastRequest.width===393&&lastRequest.zoom>2&&tilePermission")
        tap('geo:places')
        p.fill('#place-finder','颐和园')
        tap('geo:look')
        assert '颐和园' in p.locator('#geo-answer').inner_text()
        tap('close')
        tap('geo:places');tap('geo:markCenter');tap('geo:reverse')
        tap('geo:district');assert '海淀区' in p.input_value('#place-label')
        tap('close')
    tap('geo:tiles');tap('geo:hide')
    assert not ev("tilePermission")
    p.locator('.map-dot').first.tap()
    assert p.locator('.map-dot.selected.echo').count()
    shot('ripple')
    tap('geo:fit') if p.locator('[data-act="geo:fit"]').count() else ev("Atlas.act('fit')")
    p.locator('[data-act^="geo:save,"]').first.tap();assert ev('data.siteMarks.length===1')
    tap('geo:expand');shot('expanded')
    assert p.locator('.map-dot').count()>0,w
    assert ev('''()=>{
      const xs=Array.from(document.querySelectorAll('.atlas-item img'),v=>v.getBoundingClientRect().left);
      return Math.max(...xs)-Math.min(...xs)<1&&$('.view-total').textContent.includes('共 7 条')
    }''')
    if w==393:
        def flick(sel,dx,dy):
            r=p.locator(sel).first.bounding_box()
            x,y=r['x']+r['width']/2,r['y']+r['height']/2
            for kind,t in [('Start',0),('Move',.48),('Move',1),('End',1)]:
                c.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[] if kind=='End' else [dict(x=x+t*dx,y=y+t*dy)]))
            p.wait_for_timeout(285)
        c=p.context.new_cdp_session(p)
        flick('.dock-grip',0,76)
        assert ev("$('.atlas-dock').dataset.open==='1'")
        flick('.atlas-item button',-78,0)
        assert ev("$('.atlas-item b').textContent==='苍鹭'&&$('.map-dot.selected')&&!overlay.firstChild")
        flick('.dock-grip',0,-94)
        assert ev("$('.atlas-dock').dataset.open==='2'")
    tap('geo:record,1');tap('geo:record,1');shot('record')
    tap('close');tap('geo:minus');tap('geo:plus')
    p.fill('#place-search','鸳鸯');p.locator('#place-search').blur();shot('find')
    assert p.locator('.map-dot').count()==1
    if w==393:
        p.focus('#place-search');ev('window.origSearch=$("#place-search")')
        p.set_viewport_size(dict(width=w,height=359))
        p.fill('#place-search','圆明园');shot('keyboard')
        assert ev("origSearch===document.activeElement&&origSearch.value==='圆明园'&&origSearch.getBoundingClientRect().top>0")
        p.locator('#place-search').blur();p.set_viewport_size(dict(width=w,height=h))
        ev("window.oldLocate=Field.locate;Field.locate=()=>receive('fix','denied')")
        tap('geo:locate');tap('geo:fix,1')
        assert not p.locator('.geo-me').count()
        ev('Field.locate=oldLocate')
    p.fill('#place-search','');tap('geo:locate');tap('geo:fix,0');p.wait_for_selector('.geo-me')
    tap('geo:layers');tap('geo:radius');tap('geo:setRadius,5');tap('geo:layers');tap('geo:area');tap('geo:bounds')
    assert ev('bounds[0]<bounds[1] && bounds[2]<bounds[3]')
    assert not p.locator('.dock-grip svg').count()
    tap('geo:layers');tap('geo:forgetFix')
    tap('geo:layers');tap('geo:radius');tap('geo:setRadius,5');tap('geo:fix,0')
    p.wait_for_selector('.geo-me');assert '5 km' in p.locator('.atlas-watch').inner_text()
    tap('geo:locate');assert not p.locator('.sheet').count()
    tap('geo:clearWatch');ev("Atlas.act('fit')");p.locator('[data-act^="geo:focus,"]').first.tap()
    shot('position')
    tap('geo:places');tap('geo:markCenter')
    p.fill('#place-label','荷塘东岸');tap('geo:savePlace');tap('geo:places');shot('places')
    assert ev("data.places[0].name==='荷塘东岸'")
    tap('geo:place,0')
    assert p.locator('.map-bookmark').count()>=1
    tap('geo:layers');tap('geo:toggleBookmarks')
    assert p.locator('.map-bookmark').count()==0
    tap('geo:layers');tap('geo:toggleBookmarks')
    assert p.locator('.map-bookmark').count()>=1
    # Guest Tencent map bridge (no WeChat pairing required): hybrid satellite + multi-suggestion place lookup.
    if w==393:
        ev("""()=>{
          SocialUI.own=()=>false;
          window.mapCalls=[];
          Field.mapRequest=(op,args,ticket)=>{
            const spec=JSON.parse(args);
            window.mapCalls.push([op,spec]);
            if(op==='viewport'){
              const s=spec.scale||1,c=document.createElement('canvas');
              c.width=spec.width*s;c.height=spec.height*s;
              receive('mapReq'+ticket,JSON.stringify({result:{image:c.toDataURL(),scale:s,maptype:spec.maptype||'roadmap'}}));
            }else if(op==='place'){
              receive('mapReq'+ticket,JSON.stringify({result:{available:true,title:'颐和园',areaLabel:'北京市 · 海淀区',latitude:39.99299,longitude:116.272362,
                items:[{title:'颐和园',areaLabel:'北京市 · 海淀区',latitude:39.99299,longitude:116.272362},
                       {title:'颐和园-北宫门',areaLabel:'北京市 · 海淀区',latitude:40.001,longitude:116.277}]}}));
            }
          };
        }""")
        tap('geo:tiles')
        assert p.locator('[data-act="geo:enableHybrid"]').count()==1
        tap('geo:enableHybrid')
        p.wait_for_selector('.atlas-tiles img')
        assert ev("mapCalls.some(([op,s])=>op==='viewport'&&s.maptype==='hybrid')&&$('.tile-toggle').textContent==='卫星混合'")
        tap('geo:places')
        p.fill('#place-finder','颐和园')
        tap('geo:look')
        assert p.locator('#geo-answer .cell').count()==2
        p.locator('#geo-answer .cell').first.tap()
        tap('geo:tiles');tap('geo:hide')
        ev("delete Field.mapRequest")
    tap('geo:layers');tap('geo:finder')
    p.locator('[data-taxon]').nth(0).tap();p.locator('[data-taxon]').nth(1).tap()
    shot('finder');tap('geo:watch')
    assert p.locator('.atlas-watch [data-act="geo:finder"]').count()==2
    tap('geo:clearWatch')
    ev('''Field.nearby=(s,n,w,e,t,cursor)=>{window.sentCursor=cursor;
      receive('area'+t,JSON.stringify({items:network.map.items,nextCursor:cursor?'':'v2|recent|date',total:14}));}''')
    tap('geo:layers');tap('geo:area');tap('geo:bounds');tap('geo:expand');tap('geo:more')
    assert ev("window.sentCursor==='v2|recent|date' && !document.querySelector('[data-act=\"geo:more\"]')")
    ev("go('home',true);start('manual')");p.fill('#note','保持草稿')
    tap('geo:pickEdit');tap('geo:use');assert p.input_value('#note')=='保持草稿' and ev('data.draft.point.length===2')
    ev("go('plan',true)");p.fill('#goal','看鸟');tap('geo:pickPlan');tap('geo:use')
    assert p.input_value('#goal')=='看鸟' and ev('planForm().point.length===2')
    assert not errors,errors
    print(w,'passed',flush=True);p.close()
 b.close()
