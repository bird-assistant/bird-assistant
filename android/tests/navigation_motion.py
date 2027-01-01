"""Sample actual Web Animations and input targets before and after reversal."""
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets
import os

out=assets.parent/'travel'
out.mkdir(exist_ok=True)
setup="""()=>{
 window.rail=()=>document.querySelector('.field-screen .rail')||document.querySelector('main .rail');
 window.fixed=()=>getComputedStyle(root).transform==='none'&&document.documentElement.scrollWidth<=innerWidth;
 window.boxes=()=>{
  const r=rail(),box=r.getBoundingClientRect(),track=r.parentNode.getBoundingClientRect();
  const tab=r.parentNode.querySelector('[aria-pressed=true],.current').getBoundingClientRect();
  return [box.left-track.left,track.right-box.right,box.width,(tab.left+tab.right-box.left-box.right)/2];
 };
 window.vertical=()=>Array.from(root.children).map(e=>e.getAnimations()[0]).filter(Boolean)
  .map(a=>a.effect.getKeyframes()[0].transform).filter(t=>t&&t.includes('translate3d'));
 window.stepMotion=(a,f)=>{a.pause();a.currentTime=f*a.effect.getTiming().duration;};
 window.inspectMotion=()=>{
  const a=rail().flight, poses=[];
  if(!a)throw Error('missing travel '+rail().parentNode.className);
  for(let i=0;i<=32;i++){
   stepMotion(a,i/32);
   poses.push(boxes());
  }
  return poses;
 };
}"""
def page(b,w,h):
    p=b.new_page(viewport={'width':w,'height':h},locale='zh-CN',has_touch=True,is_mobile=True)
    p.set_default_timeout(7500)
    p.route('**/*',handler)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(setup)
    def wait_until(js):
        for _ in range(60):
            if ev(js):return
            p.wait_for_timeout(30)
        raise AssertionError((w,js))
    def shot(name):
        p.screenshot(path=out/f'{w}-{name}.png')
        assert ev('fixed()'),name
        assert not errors,errors
    def verify_rail(name):
        poses=ev('inspectMotion()')
        assert min(min(p[:2]) for p in poses)>-1,poses
        first=poses[0][2]
        assert max(p[2] for p in poses)>first+10 and min(p[2] for p in poses)>=first-2,(name,poses)
        assert abs(poses[-1][-1])<1.4,(name,poses[-1])
        for f in [.0,.34,1.0]:
            ev('stepMotion(rail().flight,'+str(f)+')')
            if w==360:shot(name+str(int(f*100)))
        ev('rail().flight.finish()')
    assert ev("""()=>{go('guide');return fixed()&&vertical().some(t=>!/,-/.test(t));}""")
    p.wait_for_selector('.gl-tools .rail')
    p.wait_for_timeout(320)
    p.wait_for_selector('.gl-layout aside .rail')
    ev("""()=>{
     window.side=()=>document.querySelector('.gl-layout aside');
     window.sideMark=()=>side().querySelector('.rail');
     window.sideGap=()=>{const a=sideMark().getBoundingClientRect(),b=side().querySelector('[aria-current=true]').getBoundingClientRect();
       return Math.max(Math.abs(a.y-b.y),Math.abs(a.height-b.height))};
     const target=document.querySelectorAll('.gl-group')[2];
     scrollTo(0,target.offsetTop-document.querySelector('.gl-tools').offsetHeight-3)
    }""")
    wait_until('sideMark().dataset.index==="2"')
    assert ev("""()=>{
     const a=sideMark().flight;if(!a)return false;
     const mark=sideMark(),height=side().querySelector('button').offsetHeight;
     let max=0;
     for(let i=0;i<=16;i++){
      stepMotion(a,i/16);
      const frame=mark.getBoundingClientRect();
      const sample=FieldKit.sampleLibraryJelly(mark.path,mark.path.at+FieldKit.LIBRARY_JELLY_MS*i/16);
      if(Math.abs(frame.height-height*sample.span)>1.1||frame.width>side().clientWidth+1)return false;
      if(Math.abs(frame.top-side().getBoundingClientRect().top+side().scrollTop-height*sample.position)>1.1)return false;
      max=Math.max(frame.height,max);
     }
     a.finish();return max>height+4&&max<=height*1.5+1;
    }""")
    p.wait_for_timeout(100)
    assert ev('sideGap()')<1.1
    assert ev('''()=>{
      const b=document.querySelector('#search').getBoundingClientRect();
      return [0.2,0.5,0.8].every(f=>document.elementFromPoint(b.x+f*b.width,b.y+b.height/2).id==='search');
    }''')
    if w==360:shot('taxonomy')
    ev("scrollTo(0,document.documentElement.scrollHeight)")
    wait_until("side().querySelector('button:last-of-type').getAttribute('aria-current')==='true'")
    wait_until('sideMark().flight.playState==="finished"')
    assert ev("sideGap()<1.1&&sideMark().getBoundingClientRect().bottom<=side().getBoundingClientRect().bottom+1")
    ev('scrollTo(0,0)')
    p.wait_for_timeout(150)
    ev("act('gl:tab,recent')")
    p.wait_for_selector('.gl-tools .rail[data-index="2"]')
    verify_rail('library')
    ev("act('gl:tab,catalogue')")
    p.wait_for_selector('.gl-tools .rail[data-index="0"]')
    ev("act('gl:tab,saved')")
    p.wait_for_selector('.gl-tools .rail[data-index="1"]')
    p.wait_for_timeout(460)
    assert abs(ev('boxes()[3]'))<1.1
    ev("FieldPages.bird(BirdIndex.find('鸳鸯'))")
    p.wait_for_timeout(420)
    ev("act('fp:tab,2')")
    verify_rail('species')
    ev("act('fp:tab,0');act('fp:tab,1')")
    p.wait_for_timeout(440)
    assert abs(ev('boxes()[3]'))<1.1
    # A full species page exits synchronously. Only the read-only observation
    # sheet may leave a transient, inert copy on the screen.
    assert ev("""()=>{
        const full=FieldPages.current().el;
        if(!full.matches('.species-page')||full.firstChild.clientHeight!==innerHeight)return false;
        back();
        return !FieldPages.active()&&!full.isConnected&&!document.querySelector('.field-departing')&&!root.hasAttribute('inert');
    }""")
    ev("""FieldPages.record({key:'demo',name:'鸳鸯',date:'2026-12-28',mine:true,
        r:{speciesName:'鸳鸯',title:'湖上的鸳鸯'}},'',true,true)""")
    assert ev("FieldPages.current().el.matches('.inspector')&&root.hasAttribute('inert')")
    assert ev("""()=>{back();const v=document.querySelector('.field-departing');return !FieldPages.active()&&v?.hasAttribute('inert')&&
       getComputedStyle(v).pointerEvents==='none'&&!v.querySelector('[data-act],[id]');}""")
    ev("FieldPages.bird(BirdIndex.find('普通翠鸟'))")
    assert not p.locator('.field-departing').count()
    ev('back()')
    p.wait_for_timeout(320)
    assert not p.locator('.field-departing').count()
    assert ev("""()=>{back();return fixed()&&vertical().some(t=>/, *-/.test(t));}"""),ev('vertical()')
    ev("online=true;network.posts={items:[]};go('chat',true)")
    p.wait_for_selector('[data-track=forum] .rail')
    p.wait_for_timeout(330)
    ev("act('so:bookmarks')")
    p.wait_for_selector('[data-track=forum] .rail[data-index="2"]')
    verify_rail('forum')
    ev("act('so:mine');act('so:latest');act('so:mine')")
    p.wait_for_timeout(400)
    assert abs(ev('boxes()[3]'))<1.1
    ev("data.quiet=true;act('so:bookmarks')")
    p.wait_for_selector('.rail[data-index="2"]')
    assert ev('!rail().flight&&Math.abs(boxes()[3])<1.1')
    ev("FieldPages.bird(BirdIndex.find('鸳鸯'));act('fp:tab,2')")
    assert ev('!rail().flight&&!document.querySelector(".field-pane").travel')
    ev('back()')
    assert not p.locator('.field-departing').count()
    assert not errors,errors
    print(w,'33 poses per track, interrupted reversals, directions, view reuse, inert exit and quiet mode passed')
    p.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ["CHROME"],args=['--no-sandbox','--disable-gpu'])
        for spec in [(360,700),(320,568),(812,375),(673,791)]:
            page(b,*spec)
        b.close()
