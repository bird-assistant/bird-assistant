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
 const names=['鸳鸯','黄腰柳莺','白鹭','普通翠鸟','戴胜','小䴙䴘','苍鹭','夜鹭'];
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
def serve(route):
    photos=['mandarin-water','guide-943e36ca','guide-f2858f9f','common-kingfisher',
            'guide-fa2f9125','guide-215fea89','guide-6429024d','guide-6bb94d7e']
    url=route.request.url
    if 'publications/gbif_' in url:
        j=int(url.split('gbif_')[1].split('/')[0])-1000
        route.fulfill(path=assets/(photos[j%len(photos)]+'.jpg'),content_type='image/jpeg')
    else:handler(route)

def run(browser,w,h,dark,reduce):
    p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN',
                       reduced_motion='reduce' if reduce else 'no-preference')
    p.add_init_script(mock)
    p.route('**/*',serve)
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
    fast=w in (393,812) and not before
    if not before:
        # The same row can come back from a new viewport as a new JS object.
        # An earlier index must not be used after reordering the public results.
        session=p.context.new_cdp_session(p)
        def swipe():
            r=p.locator('.atlas-item button').first.bounding_box()
            seq=ev("calls.filter(c=>c.op==='records').length")
            for t in range(6):
                session.send('Input.dispatchTouchEvent',dict(type='touchMove' if t else 'touchStart',
                  touchPoints=[dict(x=r['x']+r['width']*(.84-.119*t),y=r['y']+r['height']/2)]))
                p.wait_for_timeout(15)
            session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
            for _ in range(28):
                if ev("calls.filter(c=>c.op==='records').length")!=seq:break
                p.wait_for_timeout(32)
            else:raise AssertionError(('missing viewport',name,ev('title()'),errors))
        swipe()
        ev('''()=>{
          const r=recordsForMap.slice();r.unshift(r.splice(2,1)[0]);
          send('records',{items:r,total:36})
        }''')
        p.wait_for_timeout(200)
        assert ev('''!FieldPages.active()&&document.querySelector('.atlas-item.picked [data-act="geo:record,2"]')!=null'''),name
        swipe()
        if fast:
            hit('expand')
            p.wait_for_timeout(235)
        ev("send('records',{items:recordsForMap,total:36})")
        session.detach()
        p.wait_for_timeout(290)
        assert ev('''!!document.querySelector('.atlas-item.picked [data-act="geo:record,3"]')''')
    if not fast:hit('expand')
    p.wait_for_timeout(435)
    if not before:
        assert ev("list().children[3].classList.contains('picked')&&Math.abs(topDiff())<1.1")
        ev("list().scrollTop=0")
        p.wait_for_timeout(60)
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
    # Touching and releasing without dragging must leave the flight uninterrupted.
    # A fresh drag takes the interpolated point over immediately, before another frame.
    test=ev("""()=>{
      const a=Atlas.origin(),surface=document.querySelector('.atlas-surface');
      const pts=(type,w=0,x=150,y=185)=>{
       const e=new Event(type,{cancelable:true,bubbles:true});
       e.touches=type==='touchend'||type==='touchcancel'?[]:w?
        [{clientX:x-w/2,clientY:y},{clientX:x+w/2,clientY:y}]:[{clientX:x,clientY:y}];
       surface.dispatchEvent(e);
      };
      const shift=()=>new DOMMatrix(getComputedStyle(document.querySelector('.atlas-pins')).transform).m41;
      Atlas.focusPoint([a.p[0],a.p[1]+360*56/(256*2**a.level)]);
      const before=shift();pts('touchstart');pts('touchend');const after=shift();
      pts('touchstart');pts('touchmove',0,149,166);
      const travelled=Math.abs(Atlas.origin().p[1]-a.p[1])*256*2**a.level/360;
      pts('touchend');
      const base=Atlas.origin().level;
      pts('touchstart',80);const frames=[];
      for(let i=0;i<4;i++){
       pts('touchmove',160);
       const m=new DOMMatrix(getComputedStyle(surface).transform);
       frames.push([m.a,m.e,m.f]);
      }
      pts('touchend');
      return {before,after,travelled,frames,zoom:Atlas.origin().level-base};
    }""")
    if not reduce:
        assert abs(test['before'])>42 and abs(test['before']-test['after'])<.5 and test['travelled']<2,test
    assert all(a==test['frames'][0] for a in test['frames']) and test['zoom']==1,test
    assert not errors,errors
    p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for spec in [(360,644,False,False),(393,852,False,False),(320,568,True,False),(812,375,False,False),(360,780,True,True)]:
            run(b,*spec)
        b.close()
