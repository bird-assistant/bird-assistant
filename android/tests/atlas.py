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
    p.set_default_navigation_timeout(18000)
    p.set_default_timeout(3500);p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',fixtures.handler);p.add_init_script(fixtures.mock)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate
    if dark:ev('patch({dark:true});render()')
    def tap(a):
        prefix='.sheet ' if p.locator('#overlay .sheet').count() else ''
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
        assert ev("$('.atlas-dock').dataset.open==='0'")
        flick('.dock-grip',0,-83)
        assert ev("$('.atlas-dock').dataset.open==='2'")
        tap('geo:preview');p.wait_for_timeout(260)
        flick('.atlas-item button',-78,0)
        assert ev("$('.atlas-item b').firstChild.textContent==='苍鹭'&&$('.site-origin').textContent==='羽迹'&&$('.map-dot.selected')&&!overlay.firstChild")
        flick('.dock-grip',0,-94)
        assert ev("$('.atlas-dock').dataset.open==='2'")
    tap('geo:record,1');shot('record')
    tap('fp:exit');tap('geo:minus');tap('geo:plus')
    # Open the field through the same tap path as a touch keyboard.
    query=p.locator('#place-search')
    query.tap()
    p.keyboard.insert_text('鸳鸯')
    assert query.input_value()=='鸳鸯'
    p.locator('#place-search').blur();shot('find')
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
    tap('geo:locate');assert not p.locator('#overlay .sheet').count()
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
        # Verify 1:1 logical pixel alignment (no CSS stretching) and stale slow response cannot overwrite newer viewport.
        assert ev("""()=>{
          const img=$('.atlas-tiles img'),last=mapCalls.filter(([op])=>op==='viewport').pop()[1];
          return parseInt(img.style.width,10)===last.width&&parseInt(img.style.height,10)===last.height;
        }""")
        ev("""()=>{
          window.pendingMap=[];
          Field.mapRequest=(op,args,ticket)=>{if(op==='viewport')window.pendingMap.push([JSON.parse(args),ticket]);};
          Atlas.act('plus');
        }""")
        p.wait_for_timeout(240)
        ev("Atlas.act('minus')")
        p.wait_for_timeout(240)
        ev("""()=>{
          const [first,second]=window.pendingMap;
          const mk=(spec,color)=>{const c=document.createElement('canvas');c.width=spec.width;c.height=spec.height;const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,c.width,c.height);return c.toDataURL();};
          window.newerUrl=mk(second[0],'#123456');
          receive('mapReq'+second[1],JSON.stringify({result:{image:window.newerUrl,scale:1,maptype:'hybrid'}}));
          receive('mapReq'+first[1],JSON.stringify({result:{image:mk(first[0],'#abcdef'),scale:1,maptype:'hybrid'}}));
        }""")
        p.wait_for_timeout(120)
        assert ev("$('.atlas-tiles img').src===window.newerUrl")
        # Verify distinct error states (429 quota, 401 disconnected, timeout, bad image) + retry + preserving pins.
        for code,expected in [(429,'配额'),(401,'断开'),(408,'超时')]:
            ev(f"Field.mapRequest=(op,args,t)=>receive('mapReq'+t,JSON.stringify({{error:{code}}}))")
            tap('geo:retryTiles') if p.locator('.atlas-no:visible').count() else ev("Atlas.act('plus')")
            p.wait_for_timeout(240)
            assert expected in p.locator('.atlas-no').inner_text() and p.locator('.map-dot').count()>0
        ev("Field.mapRequest=(op,args,t)=>receive('mapReq'+t,JSON.stringify({result:{image:'data:image/png;base64,AA=='}}))")
        tap('geo:retryTiles')
        p.wait_for_timeout(120)
        assert '图像异常' in p.locator('.atlas-no').inner_text()
        # 10 rapid consecutive drags must coalesce viewport requests.
        ev("""()=>{
          window.dragCalls=0;
          Field.mapRequest=(op,args,t)=>{if(op==='viewport'){window.dragCalls++;const s=JSON.parse(args),c=document.createElement('canvas');c.width=s.width;c.height=s.height;receive('mapReq'+t,JSON.stringify({result:{image:c.toDataURL(),scale:1,maptype:'hybrid'}}));}};
        }""")
        c=p.context.new_cdp_session(p)
        for step in range(10):
            x0,y0=200,300
            c.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(x=x0,y=y0)]))
            c.send('Input.dispatchTouchEvent',dict(type='touchMove',touchPoints=[dict(x=x0-24,y=y0+10)]))
            c.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
            p.wait_for_timeout(35)
        p.wait_for_timeout(260)
        assert ev("window.dragCalls>=1&&window.dragCalls<=3"),ev("window.dragCalls")
        print('Coalesced 10 rapid drags into',ev("window.dragCalls"),'viewport request(s)',flush=True)
        # Multi-suggestion place lookup + search history single-item delete.
        ev("""()=>{
          Field.mapRequest=(op,args,ticket)=>{
            if(op==='place')receive('mapReq'+ticket,JSON.stringify({result:{available:true,title:'颐和园',areaLabel:'北京市 · 海淀区',latitude:39.99299,longitude:116.272362,
              items:[{title:'颐和园',areaLabel:'北京市 · 海淀区',latitude:39.99299,longitude:116.272362},
                     {title:'颐和园-北宫门',areaLabel:'北京市 · 海淀区',latitude:40.001,longitude:116.277}]}}));
          };
        }""")
        tap('geo:places')
        p.fill('#place-finder','颐和园')
        tap('geo:look')
        assert p.locator('#geo-answer .cell').count()==2 and ev("data.placeHistory[0]==='颐和园'")
        p.locator('#geo-answer .cell').first.tap()
        tap('geo:places')
        assert p.locator('[data-act="geo:dropHistory,0"]').count()==1
        tap('geo:dropHistory,0')
        assert ev("!data.placeHistory.length")
        tap('close')
        tap('geo:tiles');tap('geo:hide')
        ev("delete Field.mapRequest")
    tap('geo:layers');tap('geo:watchPicker')
    p.locator('[data-taxon]').nth(0).tap();p.locator('[data-taxon]').nth(1).tap()
    shot('finder');tap('geo:watch')
    assert p.locator('.atlas-watch [data-act="geo:watchPicker"]').count()==2
    tap('geo:clearWatch')
    ev('''Field.nearby=(s,n,w,e,t,cursor)=>{window.sentCursor=cursor;
      receive('area'+t,JSON.stringify({items:network.map.items,nextCursor:cursor?'':'v2|recent|date',total:14}));}''')
    tap('geo:layers');tap('geo:area');tap('geo:bounds');tap('geo:expand');tap('geo:more')
    assert ev("window.sentCursor==='v2|recent|date' && !document.querySelector('[data-act=\"geo:more\"]')")
    # Batch 3: shared place picker across Observation (edit), Note (memo), and Trip (plan) — cancel, confirm, reload persistence.
    ev("go('home',true);start('manual')");p.fill('#note','保持草稿');p.fill('#place','原观察点')
    tap('geo:pickEdit');tap('back')
    assert p.input_value('#place')=='原观察点' and ev("!data.draft.point")
    tap('geo:pickEdit');tap('geo:use');assert p.input_value('#note')=='保持草稿' and ev('data.draft.point.length===2')
    ev("go('plan',true)");p.fill('#where','原目的地');p.fill('#goal','看鸟')
    tap('geo:pickPlan');tap('back')
    assert p.input_value('#where')=='原目的地' and ev("!planPoint")
    tap('geo:pickPlan');tap('geo:use')
    assert p.input_value('#goal')=='看鸟' and ev('planForm().point.length===2')
    tap('savePlan')
    if w==393:
        # Note (随手记) shared picker: cancel preserves original, confirm saves, reload persists all.
        ev("act('user');act('lib:notes')")
        p.locator('[data-act="memo:new"]').first.tap()
        p.fill('#memoTitle','圆明园随记')
        p.fill('#memoBody','南门湖边见到鸳鸯')
        p.wait_for_timeout(450)
        tap('memo:point');tap('back')
        assert ev("!data.memos[0].location")
        tap('memo:point');tap('geo:use')
        assert ev("data.memos[0].location.point.length===2")
        p.reload();p.wait_for_selector('.hero')
        assert ev("data.draft.point.length===2&&data.plan.point.length===2&&data.memos[0].location.point.length===2")
        ev("act('offline')")
        assert ev("!online&&data.places[0].name==='荷塘东岸'")
    assert not errors,errors
    print(w,'passed',flush=True);p.close()
 b.close()
