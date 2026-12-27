"""Packaged client, real pointer gestures, local shelf and simulated account quiz."""
import os
from playwright.sync_api import sync_playwright
import fixtures

out=fixtures.assets.parent/'notebook'
out.mkdir(exist_ok=True)
sample="""()=>{
 const example=(name,photo,latin,id)=>({id,name,date:dateNow(),latin,note:'三只在湖面觅食，两只在岸边休息。',place:'荷塘西岸',photo:photo+'.jpg',theme:0,point:[39.99,116.32]});
 patch({nick:'清华园观鸟人',cover:0,records:[example('鸳鸯','mandarin-water','Aix galericulata','1'),example('普通翠鸟','common-kingfisher','Alcedo atthis','2')]});render()
}"""
with sync_playwright() as engine:
 b=engine.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 for w,h,dark in [(393,852,False),(320,568,False),(412,900,True),(812,375,True),(680,760,False)]:
    p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN',timezone_id='Asia/Shanghai')
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_navigation_timeout(18000)
    p.set_default_timeout(3600);p.route('**/*',fixtures.handler);p.add_init_script(fixtures.mock)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate;ev(sample)
    def tap(a):p.locator('[data-act="'+a+'"]').first.tap()
    def shot(n):
        p.wait_for_timeout(290)
        assert not errors,errors
        assert ev('document.documentElement.scrollWidth<=innerWidth+1'),(w,n)
        p.screenshot(path=out/(str(w)+'-'+n+'.png'))
    if dark:ev('patch({dark:true});render()')
    shot('home');tap('plan');p.fill('#where','荷塘');tap('goalBird:0')
    assert p.input_value('#goal')=='鸳鸯'
    tap('trip:evidence');shot('evidence');tap('trip:choose,1')
    assert '普通翠鸟' in p.input_value('#goal')
    tap('trip:choose,1');tap('close')
    tap('trip:find');p.fill('#targetSearch','翠鸟');tap('trip:choose,0')
    assert '翠鸟' in p.input_value('#goal')
    tap('close')
    p.locator('.task').first.check();ev('scrollTo(0,0)');shot('trip');tap('savePlan')
    tap('plan');p.fill('#where','新地点');tap('trip:history');tap('trip:again,0');tap('trip:use,0')
    assert p.input_value('#where')=='荷塘' and not p.locator('.task').first.is_checked()
    tap('savePlan');assert ev('data.trips.length===1')
    tap('user');tap('lib:notes')
    assert not p.is_visible('#warbler')
    tap('memo:new');p.fill('#memoTitle','冬季水鸟小记');p.fill('#memoTags','水鸟、越冬')
    p.fill('#memoBody','沿着西岸往北，鸳鸯在芦苇旁休息。\n明天带望远镜再来看看。')
    p.select_option('#memoLink','1');tap('memo:pin');shot('editing')
    if w==393:
        tap('memo:point');tap('back')
        assert p.input_value('#memoTitle')=='冬季水鸟小记' and ev('!data.memos[0].location')
        tap('memo:point');tap('geo:use')
        assert ev('data.memos[0].location.point.length===2')
        assert p.input_value('#memoTitle')=='冬季水鸟小记'
    tap('memo:close');assert ev('data.memos.length===1 && data.memos[0].pin')
    tap('memo:new');p.fill('#memoBody','周末去荷塘\n记得带相机和备用电池。')
    ev('window.fail=true');tap('memo:close');assert p.is_visible('#memoBody')
    ev('window.fail=false');tap('memo:close');tap('memo:toggle');shot('notes')
    tap('memo:tag,0')
    assert p.locator('.field-note').count()==1
    p.locator('.memo-more').first.tap();p.locator('.revealed [data-act^="memo:share,"]').tap()
    p.wait_for_selector('#memoPrint[data-ready=yes] img')
    shot('share')
    assert ev("!$('#memoPrint img').alt.includes('越冬')&&!$('#memoPrint img').alt.includes('荷塘西岸')&&!$('#memoPrint img').alt.includes('39.99')")
    ev("Field.copyText=v=>window.copiedNote=v;Field.send=(v,s)=>window.printed=[v.length,s];true")
    p.locator('[data-act^="memo:copy,"]').tap();assert ev("copiedNote.startsWith('冬季水鸟小记')&&!copiedNote.includes('越冬')")
    tap('memo:output');assert ev("printed[0]>12000&&!printed[1]")
    tap('close');tap('memo:tag,0')
    if w==393:
        ev("window.keep=data.memos[1].body;data.memos[1].body='岸边观鸟。\\n'.repeat(21)+'最后一行'")
        p.locator('.memo-more').first.tap();p.locator('.revealed [data-act^="memo:share,"]').tap()
        p.locator('[data-act^="memo:next,"]').tap()
        p.wait_for_selector('#memoPrint[data-ready=yes] img')
        assert ev("$('#memoPrint img').alt.includes('最后一行')")
        tap('close');ev("data.memos[1].body=keep")
    p.fill('#memoFind','周末');assert p.locator('.field-note').count()==1
    p.locator('.memo-card').first.tap();tap('memo:remove');tap('lib:bin')
    p.locator('.memo-card').first.tap();p.locator('.sheet [data-act^="memo:restore,"]').tap()
    assert ev('!data.memos.some(n=>n.removed)')
    tap('lib:all');p.fill('#memoFind','');p.locator('.memo-card').first.tap();tap('memo:close')
    tap('back');tap('home');p.locator('#warbler').tap()
    assert p.input_value('#memoTitle')=='冬季水鸟小记'
    if w==393:
        original=p.locator('.memo-pad').bounding_box()
        p.focus('#memoBody')
        p.set_viewport_size({'width':393,'height':396})
        p.fill('#memoBody','在湖边记录飞行轨迹。\n'*18+'最后一行')
        shot('typing')
        assert ev("document.activeElement.id==='memoBody'&&document.activeElement.value.endsWith('最后一行')")
        p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(300)
        assert p.locator('.memo-pad').bounding_box()==original
        assert ev("document.activeElement.id==='memoBody'&&$('#memoBody').value.endsWith('最后一行')")
        shot('restored')
        for height in (470,412,394,465,h):
            p.set_viewport_size(dict(width=w,height=height))
            p.wait_for_timeout(110)
        assert p.locator('.memo-pad').bounding_box()==original
        def drag(selector,x,y):
            r=p.locator(selector).bounding_box()
            p.mouse.move(r['x']+12,r['y']+14);p.mouse.down();p.mouse.move(x,y,steps=7);p.mouse.up()
        drag('.memo-size',105,659);p.wait_for_timeout(180)
        assert ev('data.memoPosition.w<355 && data.memoPosition.h>=250')
        drag('.memo-grip',370,250);p.wait_for_timeout(300)
        assert p.is_visible('#warbler') and ev("data.memoPosition.edge==='r'")
        p.locator('#warbler').tap();assert p.input_value('#memoBody').endswith('最后一行')
    ev('back()');tap('user');tap('so:quiz');shot('practice')
    assert not p.locator('.explanation').count()
    p.locator('.option').first.tap();p.locator('#submitDay').tap();shot('answered')
    tap('close');tap('so:quiz');assert p.is_visible('.explanation');tap('close')
    if w==393:
        ev("""()=>{Field.logout=()=>{};window.ops=[];
        Field.social=(op,s,t)=>{ops.push(op);const value=op==='pair'?{id:'bird_'+'a'.repeat(32),profile:{nickname:'小林'}}:
          {day:dateNow(),question:'试题',options:['甲','乙','丙','丁'],choice:op==='answerDay'?JSON.parse(s).choice:null,answer:1,explanation:'解析'};
          setTimeout(()=>receive('account'+t,JSON.stringify({result:value})),10)};}""")
        tap('chat');tap('connect');tap('so:inbox');p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','A3B4C5D6E7F8');tap('so:pair');p.wait_for_selector('.avatar-entry')
        tap('user');tap('so:quiz');p.locator('.option').nth(1).tap();p.locator('#submitDay').tap()
        p.wait_for_selector('.explanation');assert ev("ops.includes('answerDay')&&data.practice.choice===0")
    p.reload();p.wait_for_selector('.hero');assert ev('data.memos.length===2&&data.floatMemo')
    print(w,'passed',flush=True);p.close()
 b.close()
