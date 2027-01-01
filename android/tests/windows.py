"""Secondary routes on the built Android interface. No external traffic or production data."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

screens = assets.parent/'windows'
screens.mkdir(exist_ok=True)
# Synthetic CSS sizes to exercise text, viewport, fold and keyboard constraints.
sizes = [(320, 568), (360, 780), (393, 852), (412, 915), (540, 720),
         (673, 791), (840, 720), (812, 375), (640, 320), (1024, 768)]
seed = """
() => {
 const make=(id,name,date,photo,latin)=>({id,name,date,photo,latin,theme:0,place:'荷塘西岸',note:'沿着湖边走了一圈，刚好遇见它。'});
 const rows=[make('1','鸳鸯','2026-12-19','mandarin-water.jpg','Aix galericulata'),
 make('2','普通翠鸟','2026-12-20','common-kingfisher.jpg','Alcedo atthis'),
 make('3','鸳鸯','2026-12-22','','Aix galericulata'),make('4','待辨认','2026-12-23','',''),
 make('5','鸳鸯幼鸟','2026-12-11','','')];
 patch({nick:'清华园观鸟人',records:rows,stars:[892,166,567]});
 Field.query=(k,o,i)=>{window.query=[k,o,i]};
}
"""
posts = """
() => {
 const id='post_'+'b'.repeat(32);
 const post={id,title:'傍晚，在湖边遇见鸳鸯',publicName:'湖畔观鸟人',date:'2026-12-22',
  image:'/api/v1/community/publications/'+id+'/photo',body:'日落前的最后一点光，落在了它的羽毛上。',replyCount:1,
  replies:[{publicName:'林间',body:'水面的倒影真漂亮。',status:'approved'},{status:'pending',body:'not-public'}]};
 const loc=(speciesName,longitude,latitude,placeName)=>({speciesName,date:'2026-12-21',placeName,displayLocation:{latitude,longitude}});
 window.fixture={post,items:[post],map:{items:[loc('鸳鸯',116.31,40,'湖心岛'),loc('苍鹭',116.31,40,'荷塘'),
 loc('普通翠鸟',116.38,40.05,'校园东侧'),loc('黑天鹅',116.43,40.02,'北湖'),loc('bad',181,12,'Invalid')]}};
 window.respond=d=>receive('net'+query[2],JSON.stringify(d));
}
"""

def run(browser,w,h):
    errors=[]
    p=browser.new_page(viewport={'width':w,'height':h},locale='zh-CN',is_mobile=True,has_touch=True,
                       reduced_motion='reduce' if w in (320,640) else 'no-preference')
    p.set_default_timeout(6200)
    p.on('pageerror',lambda msg:errors.append(str(msg)))
    p.route('**/*',handler)
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    def press(key, parent=''):
        p.locator(parent+' [data-act="'+key+'"]').first.click()
    def shot(key):
        p.wait_for_timeout(45)
        assert not errors, errors
        bad=ev("""() => {
           const cuts=[];
           if(document.documentElement.scrollWidth>innerWidth)cuts.push('page');
           const sel=overlay.childElementCount?'.sheet button':'#root button,nav button,#root input:not([type=checkbox]),#root label.row,summary';
           document.querySelectorAll(sel).forEach(b=>{
             const r=b.getBoundingClientRect();if(!r.width)return;
             // A parked slide lives outside the viewport. Its containing track
             // must clip it, and the selected slide still has to fit.
             const track=b.closest('.guide-film');
             const parked=track && b.closest('[aria-hidden=true]') && b.tabIndex===-1 &&
               track.scrollWidth>track.clientWidth && getComputedStyle(track).overflowX==='auto' &&
               track.getBoundingClientRect().left>=-.5 && track.getBoundingClientRect().right<=innerWidth+.5;
             if((!parked && (r.x<-.5 || r.right>innerWidth+.5)) || r.height<43.5 || r.width<43.5 || b.scrollWidth>b.clientWidth+2)
              cuts.push([b.dataset.act||b.nodeName,r.x,r.width,r.height,b.scrollWidth,b.clientWidth]);
           });return cuts
        }""")
        assert not bad,(w,key,bad)
        p.screenshot(path=screens/f'{w}-{key}.png',animations="disabled")
    press('user');press('seen');shot('empty');press('back')
    ev(seed);ev(posts);ev('render()');shot('profile')
    press('seen');shot('life')
    assert p.locator('.cell').count()==3
    press('lib:sort,1');assert p.locator('.cell').first.get_attribute('data-act')=='speciesRecords:3'
    press('lib:findList');p.fill('#life-search','翠鸟')
    assert p.locator('.cell').count()==1
    p.fill('#life-search','找不到');press('lib:resetList')
    assert p.locator('.cell').count()==3
    press('speciesRecords:3');shot('filtered')
    assert p.locator('#items .cell').count()==2
    press('open:1');press('export');p.wait_for_selector('#journal[data-ready]');shot('share')
    assert not p.is_checked('#includePlace')
    press('back');press('back');press('back');press('back')
    assert ev("page==='user'")
    press('switch');shot('covers');press('cover:1');press('dark')
    assert ev("darkBar && data.cover===1")
    ev('window.scrollTo(0,0)');shot('dark')
    press('nickname');p.fill('#nick','北方观鸟爱好者的第一个长名字测试')
    p.set_viewport_size({'width':w,'height':max(260,h-300)})
    press('nickSave');p.set_viewport_size({'width':w,'height':h})
    ev("window.scrollTo(0,0)");shot('long')
    press('credits');p.locator('.credit summary').first.click()
    shot('attribution')
    p.locator('.sources summary').first.click();p.wait_for_function("document.querySelector('#license').textContent.includes('Apache License')")
    p.locator(".sources summary").last.click();p.wait_for_function("document.querySelector('#fonts').textContent.includes('YujiBrush')")
    press('back');press('privacy');shot('privacy')
    press('wipe');shot('confirm');ev("window.back()")
    assert ev("data.records.length===5 && page==='privacy'")
    press('back');press('dark');press('home')
    assert ev("!darkBar && document.querySelector('.hero>img').src.endsWith('common-kingfisher.jpg')")
    press('guide');p.fill('#search','zzzzzzz');shot('no-results');press('clearSearch')
    p.fill('#search','鸳鸯');shot('results');press('bird:166')
    ev("act('star');act('star');act('star')")
    assert ev("!data.stars.includes(166)&&document.querySelector('.bar [data-act=star]').getAttribute('aria-pressed')==='false'")
    press('star');p.wait_for_timeout(460)
    assert ev("data.stars.filter(i=>i===166).length===1 && document.querySelector('.bookmarked span').textContent==='已收藏'")
    shot('star')
    # Promote the previously off-screen photo and repeat every size check.
    p.locator('.guide-choices button').nth(1).click()
    p.wait_for_function('''()=>{
      const film=document.querySelector('.guide-film');
      const slide=film.children[1],button=slide.querySelector('button');
      const r=button.getBoundingClientRect();
      return film.index===1 && Math.abs(film.scrollLeft-film.clientWidth)<=1 &&
        slide.getAttribute('aria-hidden')==='false' && button.tabIndex===0 &&
        r.left>=-.5 && r.right<=innerWidth+.5 && slide.querySelector('img').naturalWidth>0;
    }''')
    shot('star-next')
    press('back');press('back');press('plan')
    p.fill('#where','圆明园 · 福海西岸');p.fill('#goal','黑天鹅和鸳鸯')
    for j in [0,2]:p.locator('.task').nth(j).check()
    ev("scrollTo(0,0)");shot('plan')
    prior=p.viewport_size
    p.set_viewport_size({'width':740 if w<600 else 320,'height':520})
    assert p.input_value('#where')=='圆明园 · 福海西岸' and p.locator('.progress .filled').count()==2
    ev('back()');shot('resize');press('close')
    p.set_viewport_size(prior)
    ev("window.fail=true;back()");press('savePlan','.sheet')
    assert ev("page==='plan' && !data.plan && changedPlan()")
    ev("window.fail=false;back()");press('savePlan','.sheet')
    press('plan');assert not ev('changedPlan()')
    p.fill('#where','改了但不保存');press('back');press('leavePlan')
    assert ev("data.plan.where==='圆明园 · 福海西岸'")
    press('chat');press('connect')
    ev("respond({items:fixture.items,hasMore:true})");shot('feed')
    press('post:0');ev('respond(fixture.post)');shot('post')
    assert p.locator('.reply').count()==1 and not p.locator('text=not-public').count()
    press('back');press('map');ev("respond(fixture.map)");shot('map')
    # On a short landscape map, the eastern pair fits a single 49 px touch cluster.
    assert p.locator('.map-dot').count()==(2 if w==640 else 3)
    assert ev("Array.from(document.querySelectorAll('.map-dot b')).reduce((s,e)=>s+Number(e.textContent),0)===4")
    p.locator('[data-act="geo:pin,0,1"]').click()
    assert p.locator('.atlas-item b').evaluate_all('els=>els.map(el=>el.firstChild.textContent)')==['鸳鸯','苍鹭']
    shot('cluster')
    press('geo:record,1');assert '苍鹭' in p.locator('.sighting-body').inner_text()
    press('fp:back');press('geo:regional')
    press('geo:record,3');assert '黑天鹅' in p.locator('.sighting-body').inner_text()
    press('fp:back');press('geo:focus,3')
    assert p.locator('.atlas-item.picked b').evaluate('el=>el.firstChild.textContent')=='黑天鹅'
    press('geo:preview')
    press('geo:layers');press('geo:retry');ev('receive("net"+query[2],"bad-data")');shot('retry')
    assert ev('failed')
    press('geo:layers');press('geo:retry');ev('window.stale=query[2]');press('back')
    ev("receive('net'+stale,JSON.stringify(fixture.map))")
    assert ev("page==='chat' && document.querySelectorAll('.card').length===1")
    press('morePosts');ev('respond({items:[]})');press('prevPosts');assert ev('query[1]===0')
    press('user');press('privacy');press('offline')
    ev("respond({items:fixture.items})");assert ev("!permission && !online && !network.posts")
    press('back');press('stars');shot('collection')
    press('lib:sort,3');press('lib:sort,3')
    press('back');press('lib:calendar')
    press('lib:jump');press('lib:jumpTo,2026-12','.sheet')
    shot('month')
    press('lib:date,2026-12-22')
    assert p.locator('.month-list .cell').count()==1
    press('lib:month');press('back');press('stars')
    press('back');press('nickname');p.fill('#nick','湖畔观鸟人');press('nickSave')
    # Synthetic 130% text stress. This does not emulate Android's text renderer.
    ev("""() => {
       for(const e of document.querySelectorAll('h1,h2,b,small,.body,nav span'))
        e.style.fontSize=(parseFloat(getComputedStyle(e).fontSize)*1.3)+'px';
       scrollTo(0,0)
    }""")
    shot('larger-text')
    assert not errors,errors
    p.close()
    print(w,h,'passed',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROME","/usr/bin/chromium"),
            args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
        for w,h in sizes:
            run(browser,w,h)
        browser.close()
