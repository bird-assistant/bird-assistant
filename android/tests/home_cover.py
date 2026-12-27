"""Home must stay still during a visit. Check rotation, pairing and compact layouts."""
import os
from fixtures import assets, mock, handler
from playwright.sync_api import sync_playwright

out=assets.parent/'home'
out.mkdir(exist_ok=True)
setup=mock+"""
window.elapsed=0;
const Clock=Date;
window.Date=class extends Clock{
 constructor(...a){ super(...(a.length?a:[Date.now()])); }
 static now(){return new Clock(2026,11,27,12).getTime()+elapsed;}
};
Field.coverClock=()=>localStorage.clock||'null';
Field.rememberCover=(id,at)=>localStorage.clock=JSON.stringify({id,at});
"""
checks="""()=> {
 const r=s=>document.querySelector(s).getBoundingClientRect(),a=r('.hero'),b=r('.hero .round'),d=r('.hero .eyebrow'),t=r('.hero .change-bird'),l=r('.hero .latin');
 const errors=[];
 if(d.right>t.left||r('.hero h1').top<d.bottom-2||l.right>b.left+1||l.bottom>a.bottom+1)errors.push('caption');
 if(r('.lake-map').width<=0||document.documentElement.scrollWidth>innerWidth)errors.push('overflow');
 const anchor=document.querySelector('.hero .round'),i=Number(anchor.dataset.act.split(':')[1]),bird=birds[i];
 const src=document.querySelector('.hero img');
 if(!src.naturalWidth||src.getAttribute('src')!==birdPhoto(bird[1])||bird[0]!==document.querySelector('.hero h1').textContent||bird[1]!==document.querySelector('.hero .latin').textContent)errors.push('species');
 return errors;
}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN')
 p.set_default_timeout(8500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',handler)
 p.add_init_script(setup)
 p.goto('https://appassets.androidplatform.net/index.html')
 p.wait_for_selector('.hero')
 ev=p.evaluate
 def click(k):p.locator('[data-act="'+k+'"]').last.click()
 def name():return p.locator('.hero h1').inner_text()
 def settle():p.wait_for_function("()=>!!document.querySelector('.hero img').naturalWidth")
 def shot(k):
  p.wait_for_timeout(310)
  p.screenshot(path=out/(k+'.png'))
 def visit():
  ev("go('user',true);go('home',true)")
  settle()
 def advance():
  before=name()
  ev("act('another')")
  p.wait_for_function("s=>document.querySelector('.hero h1').textContent!==s",arg=before)
 assert name()=='鸳鸯'
 ev('elapsed+=899999');visit()
 assert name()=='鸳鸯'
 ev('elapsed+=1;render()')
 assert name()=='鸳鸯'
 visit()
 assert name()=='普通翠鸟'
 assert ev('!localStorage.data')
 p.reload();p.wait_for_selector('.hero')
 assert name()=='普通翠鸟'
 ev("elapsed+=901000;Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
 assert name()=='普通翠鸟'
 ev("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
 p.wait_for_function("()=>document.querySelector('.hero h1').textContent==='红嘴鸥'")
 click('switch');click('cycle:daily')
 ev('elapsed+=3600000');visit()
 assert name()=='红嘴鸥'
 ev('elapsed+=86400000');visit()
 assert name()=='黄腰柳莺'
 ev("act('user')")
 assert ev("document.querySelector('.scenery').getAttribute('src')===HomeCover.current().src")
 click('switch');click('cover:1');visit()
 assert name()=='普通翠鸟'
 advance()
 assert name()=='红嘴鸥'
 ev('elapsed+=90000000');visit()
 assert name()=='普通翠鸟'
 ev("localStorage.data=JSON.stringify({...data,cover:0,coverMode:undefined})")
 p.reload();p.wait_for_selector('.hero')
 assert name()=='鸳鸯' and ev("data.coverMode==='fixed'")
 click('switch');click('cycle:return')
 cdp=p.context.new_cdp_session(p)
 def touch(kind,*points):
  cdp.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[dict(x=x,y=y,id=i) for i,(x,y) in enumerate(points)]))
 touch('Start',(245,176));touch('Move',(118,180));touch('End')
 p.wait_for_function("()=>document.querySelector('.hero h1').textContent==='普通翠鸟'")
 touch('Start',(110,180));touch('Move',(180,180));touch('Cancel')
 touch('Start',(21,180));touch('Move',(171,180));touch('End')
 touch('Start',(85,190));touch('Move',(86,255));touch('End')
 p.wait_for_timeout(320)
 assert name()=='普通翠鸟'
 p.locator('.hero .round').press('ArrowLeft')
 p.wait_for_function("()=>document.querySelector('.hero h1').textContent==='鸳鸯'")
 print('Rotation, visibility, legacy preferences, swipe cancellation, system edge, scroll and keys passed')
 for w,h in [(320,568),(360,780),(412,878),(480,940),(600,360),(640,320),(812,375),(673,791),(873,1110),(353,752)]:
  p.set_viewport_size(dict(width=w,height=h))
  ev("data.dark=innerWidth===353||innerWidth===873;data.quiet=true;render()")
  settle()
  ev('document.body.style.webkitTextSizeAdjust=innerWidth===353?"130%":"100%"')
  for i in range(8):
   bad=ev(checks)
   if bad:errors.append((w,h,i,bad))
   if i in [0,2,3,5,7]:shot(str(w)+'-'+str(i))
   advance()
  click('switch')
  if w in (320,412,640,812,353):shot('picker-'+str(w))
  assert ev("Array.from(document.querySelectorAll('.calendar-settings button')).every(n=>n.clientHeight>=40&&n.offsetWidth>=44&&n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1)"),w
  click('cover:7')
  assert name()=='斑文鸟'
  click('switch');click('cover:0')
 print('Layout errors',errors)
 assert not errors
 b.close()
