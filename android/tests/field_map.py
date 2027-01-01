"""Full mobile gestures and navigation over a reproducible bridge. No credentials."""
import os
from playwright.sync_api import sync_playwright
from fixtures import mock,assets,handler

out=assets.parent/'field-map'
out.mkdir(exist_ok=True)
bridge="""()=>{
 const center=[39.996,116.305],names=['鸳鸯','苍鹭','大山雀','普通翠鸟','白鹭','喜鹊'];
 window.target=names.map(n=>BirdIndex.find(n));
 window.rawRows=target.map((b,i)=>({id:'map_'+String(i+1).repeat(32),channel:'map',status:'approved',visibility:'public',
   speciesName:names[i],speciesId:b.id,displayLocation:{latitude:center[0]+i*.002,longitude:center[1]+i*.002},date:dateNow(),
   placeName:['荷花池','圆明园','万泉河','未名湖','福海','近春园'][i],source:i%2?'社区':'iNaturalist · GBIF'}));
 window.requests=[];window.waitingReads=[];
 window.fixturePlaces=(species,v)=>{
  const first=target.findIndex(b=>b.id===species),base=v.latitude||40,lon=v.longitude||116;
  return {placeCount:2,items:[{id:'p0',displayLocation:{latitude:base+.003,longitude:lon+.004},records:6,km:.48,latest:dateNow(),placeName:'荷花池'},
   {id:'p1',displayLocation:{latitude:base+.015+first*.006,longitude:lon-.004},records:3,km:2+first,latest:dateNow(),placeName:'水岸 '+(1+first)}]};
 };
 Field.fieldRead=(op,json,id)=>{
  const v=JSON.parse(json),send=result=>receive('mapReq'+id,JSON.stringify({result}));
  requests.push([op,v]);
  if(op==='occurrences'&&window.hold){waitingReads.push(()=>send(fixturePlaces(v.id,v)));return;}
  if(op==='occurrences')return send(fixturePlaces(v.id,v));
  if(op==='bird')return send({...BirdIndex.find(v.id),records:rawRows});
  if(op==='sighting')return send({...rawRows.find(r=>r.id===v.id),text:'水面有一对成鸟，在树荫下休息。'});
  if(op==='taxa'||op==='catalogue')return send({items:[]});
  send({});
 };
 network.map={items:rawRows};online=true;netPage='map';Atlas.enter();
}"""
def check(p,w,h,dark):
    err=[]
    p.add_init_script(mock)
    p.route('**/*',handler)
    p.on('pageerror',lambda e:err.append(str(e)))
    p.set_default_timeout(4000)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero',timeout=15000)
    ev=p.evaluate
    if dark:ev('patch({dark:true});render()')
    ev(bridge)
    def hit(k):
        assert not err,err
        p.locator('[data-act="'+k+'"]:visible').first.tap()
    def shot(n):
        p.wait_for_timeout(260)
        assert not err,err
        assert ev("document.documentElement.scrollWidth<=innerWidth+1")
        p.screenshot(path=out/f'{w}-{n}.png')
    hit('geo:expand');shot('list')
    def inspect():
        if w>=760 or (w>=600 and w>h):return
        assert ev('''()=>{
            const f=FieldPages.current(),pane=f.el.firstChild.getBoundingClientRect();
            return pane.height<=innerHeight*.72+1 && Math.abs(innerHeight-pane.bottom)<=1 &&
                   f.body.clientHeight>0 && f.el.scrollHeight<=f.el.clientHeight+1;
        }'''),(w,h)
    hit('geo:record,1');shot('record');inspect()
    hit('fp:guide');shot('bird')
    assert ev("FieldPages.current().el.matches('.species-page') && FieldPages.current().el.firstChild.clientHeight===innerHeight")
    assert ev("document.querySelector('.field-screen.inspector').hidden")
    hit('fp:tab,1');shot('places')
    assert p.locator('[data-act="fp:place,1"]').count()
    hit('fp:tab,2');shot('related')
    hit('fp:back');p.wait_for_timeout(330);inspect();hit('fp:back')
    assert ev("$('.atlas-dock').dataset.open==='2'")
    hit('geo:preview');p.wait_for_timeout(300)
    if not p.locator('[data-act="geo:finder"]:visible').count():hit('geo:layers')
    hit('geo:finder');shot('search')
    assert p.locator('#ft-apply').is_disabled()
    for name in ['鸳鸯','苍鹭','大山雀','普通翠鸟','白鹭','喜鹊']:
        p.fill('#find-bird',name)
        p.locator('[data-option]').first.tap()
    assert p.locator('[data-remove]').count()==5
    p.tap('#ft-apply');shot('found')
    assert p.locator('.bf-row').count()==6, (err,ev('requests'))
    assert not p.locator('.atlas-filters').is_visible()
    if w==393:
        # Android 9's portrait content area. Returning from the keyboard can
        # leave three map controls in a four-slot layout.
        p.set_viewport_size(dict(width=360,height=600))
        shot('compact-tools')
        assert ev("""()=>{
          const group=document.querySelector('.atlas.short-map.seeking .atlas-tools');
          if(!group)return false;
          const buttons=[...group.querySelectorAll('button')].filter(el=>el.offsetWidth);
          const rects=buttons.map(b=>b.getBoundingClientRect());
          return buttons.length===3 && group.offsetWidth===132 && rects.every((r,i)=>
            r.width>=44 && r.height>=44 && r.top===rects[0].top &&
            buttons[i].contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)));
        }""")
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(280)
    assert '全部 5 种' in p.locator('.bf-row').first.inner_text()
    assert '命中 1 种' in p.locator('.bf-row').last.inner_text()
    hit('bf:legend')
    assert '本次比较 5 种' in p.locator('[role=dialog]').inner_text()
    hit('bf:legendOptions')
    p.tap('.bf-schedule summary')
    p.fill('#ft-time','07:20')
    p.tap('.bf-schedule summary')
    hit('bf:apply')
    hit('bf:allBirds')
    assert p.locator('.bf-row').count()==1
    hit('bf:options')
    assert p.locator('#ft-time').input_value()=='07:20'
    p.select_option('#bf-days','7');p.select_option('#bf-km','10')
    hit('bf:apply');shot('filtered')
    assert ev("requests.filter(r=>r[0]==='occurrences').pop()[1].startDate")
    hit('bf:heat');hit('bf:site,0');shot('detail')
    hit('bf:all');hit('bf:allBirds');hit('bf:fold');shot('fold')
    assert p.locator('.bf-dot').count()
    hit('bf:fold')
    ev("""()=>{
       window.plans=[];
       SocialUI.own=()=>true;SocialUI.memberId=()=>'member-a';
       SocialUI.call=async(op,v)=>{
        plans.push({op,v});
        if(op==='findContext')return {version:1,species:v.speciesIds.map(id=>({id,habitat:'湖泊与水岸',history:{records:3,months:[1,0,1,0,0,0,0,0,1,0,0,0]}})),places:[]};
        if(op==='findAdvice')return {version:1,origin:{latitude:v.latitude,longitude:v.longitude},departure:v.date+'T'+String(v.startHour).padStart(2,'0')+':'+String(v.startMinute).padStart(2,'0')+':00+08:00',
          summary:'沿岸观察，留意水面。',items:[{name:'湖畔',id:'P1',reason:'可观察浅水区。',timing:'日出后',uncertainty:'留意当日开放时间。',speciesIds:v.speciesIds,sourceIds:['S1'],latitude:v.latitude,longitude:v.longitude,pointSource:'catalogue'}],
          sources:[{id:'S1',title:'公开记录示例',url:'https://www.gbif.org/'}]};
        if(op==='tripPlan'){
         if(window.slow)return new Promise(ok=>{window.resolvePlan=ok;});
         return {turn:'e'.repeat(32),engine:'public-records',answer:'先到水边，沿步道向北走。',brief:{headline:'从水岸出发',reasons:['沿岸步道视野较好。'],watchFor:['观察水面和芦苇。'],preparation:['携带望远镜。'],uncertainty:['记录不能保证遇见。']},
          stages:[{time:'06:30',action:'到达湖畔'},{time:'07:30',action:'沿岸观察'}],visits:[{destination:'P1',why:'靠近观察点。'}],
          referenceMap:[{id:'P1',name:'湖畔',km:2,point:{latitude:40,longitude:116.3},precisionLabel:'公共地点示意'}],
          stops:[{id:'P1',name:'湖畔',km:2,count:6,latest:dateNow(),seasonal:3,point:{latitude:40,longitude:116.3},birds:[{name:'鸳鸯',id:target[0].id,count:2,record:rawRows[0].id}]}],
          targetCoverage:v.speciesIds.map(id=>({id,name:BirdIndex.find(id).name,hasRecords:true})),
          sources:[{id:'S1',label:'公开记录示例',url:'https://www.gbif.org/'}],
          weatherCards:[{area:'出发地',available:true,hours:[{hour:'06:00',temp:8,wind:1}]}]};
        }
        throw 503;
       };
    }""")
    hit('bf:insight');shot('insight')
    hit('ins:context');shot('habitat')
    assert p.locator('.ai-months').count()==5,(err,p.locator('.ai-state').inner_text())
    hit('ins:advice');shot('advice')
    assert p.locator('[data-act="ins:place,0"]').count()==1,(err,p.locator('.ai-state').inner_text())
    hit('ins:place,0');p.wait_for_timeout(450)
    assert ev('BirdFinder.active()')
    hit('bf:insight');assert p.locator('[data-act="ins:place,0"]').count()
    hit('fp:back')
    ev('window.hold=true')
    hit('bf:origin');hit('bf:here')
    assert ev('waitingReads.length===5')
    hit('bf:exit');ev('waitingReads.forEach(fn=>fn())')
    assert not p.locator('.bf-head').count()
    assert p.locator('.atlas-query').is_visible()
    hit('geo:advisor');shot('trip')
    ev("document.getElementById('ft-date').value=FieldKit.finderDates().lastDay")
    hit('ad:prompt,0')
    p.set_viewport_size(dict(width=w,height=max(300,h-315)))
    p.fill('.ad-input textarea','如何沿水边寻找鸟类？' * 12)
    p.locator('.ad-input textarea').press('End')
    shot('keyboard')
    assert ev("document.activeElement.matches('textarea') && document.activeElement.getBoundingClientRect().bottom<=innerHeight+1")
    p.set_viewport_size(dict(width=w,height=h))
    p.fill('.ad-input textarea','第一次来，沿水边怎么走？')
    hit('ad:ask');shot('answer')
    assert p.locator('.ad-turn').count()==1,(err,p.locator('.ad-state').inner_text())
    hit('ad:prompt,1');hit('ad:ask')
    assert ev("plans[plans.length-1].v.parentTurn==='e'.repeat(32)")
    hit('ad:history');hit('ad:load,0')
    assert p.locator('.ad-turn').count()==2
    ev("window.slow=true")
    hit('ad:prompt,1');hit('ad:ask');hit('ad:stop')
    ev("resolvePlan({turn:'f'.repeat(32),answer:'延迟返回'})")
    assert p.locator('.ad-turn').count()==2
    hit('fp:back')
    ev("window.slow=window.hold=false;Advisor.open({point:Atlas.origin().p,where:'湖畔',birds:target.slice(0,2)})")
    hit('ad:nearby')
    assert p.locator('.ad-near-group').count()==2,err
    p.locator('.ad-near-group summary').first.click()
    p.locator('.ad-near-group').first.scroll_into_view_if_needed()
    shot('nearby')
    hit('ad:prompt,0');hit('ad:ask')
    assert ev("plans.slice(-1)[0].v.species==='' && plans.slice(-1)[0].v.speciesIds.length===2")
    p.locator('.ad-stop summary').first.click()
    hit('ad:record,0')
    assert '鸳鸯' in p.locator('.sighting-body').inner_text()
    hit('fp:back')
    hit('ad:toggle');hit('ad:compare')
    assert ev("BirdFinder.active()")
    hit('bf:exit')
    ev("Advisor.open({point:Atlas.origin().p,goal:'鸳鸯'})")
    hit('ad:prompt,0');hit('ad:ask')
    assert ev("plans.slice(-1)[0].v.species===target[0].id")
    hit('fp:back')
    ev("SocialUI.memberId=()=>'member-b'")
    hit('geo:advisor');hit('ad:history');assert not p.locator('.ad-history').count()
    hit('close');hit('fp:back')
    assert not err,err
    print(w,'field navigation, five targets, filters, late response passed',flush=True)
if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for w,h,dark in [(393,890,False),(320,568,True),(812,375,False),(680,791,True)]:
            p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
            check(p,w,h,dark);p.close()
        b.close()
