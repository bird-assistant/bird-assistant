"""Isolated Android picker and player. Real note persistence, crop, recovery and IME layout."""
import os
from playwright.sync_api import sync_playwright
import fixtures
out=fixtures.assets.parent/'note-media'
out.mkdir(exist_ok=True)
setup=fixtures.mock+"""
const key=n=>'local/'+String(n).padStart(36,'a');
window.removed=[];window.played=[];
Field.remove=p=>removed.push(p);
Field.play=(p,v)=>played.push([p,v]);
Field.saveFrame=(k,bytes)=>bytes.length>800?key(4)+'.jpg':'';
Field.insert=kind=>{
 if(window.later)return;
 if(window.cancelled)return receive('cancel','');
 const slot={photo:1,video:2,audio:3}[kind];
 const a={type:kind,src:key(slot)+{photo:'.jpg',video:'.mp4',audio:'.m4a'}[kind]};
 if(slot>1)a.media={duration:slot===3?93:19,poster:slot===3?'':key(5)+'.jpg'};
 receive('insert',JSON.stringify(a));
};
"""
def serve(route):
 if '/local/' in route.request.url:
  route.fulfill(path=fixtures.assets/('common-kingfisher.jpg' if '5.jpg' in route.request.url else 'mandarin-water.jpg'),content_type='image/jpeg')
 else:fixtures.handler(route)
with sync_playwright() as engine:
 b=engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu'])
 p=b.new_page(viewport=dict(width=393,height=852),locale='zh-CN',is_mobile=True,has_touch=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(9000)
 p.route('**/*',serve);p.add_init_script(setup)
 ev=p.evaluate
 def tap(k):p.locator('[data-act="memo:'+k+'"]').last.tap()
 def shot(k):
  p.wait_for_timeout(310)
  p.screenshot(path=out/(k+'.png'))
  assert not errors,errors
  assert ev('document.documentElement.scrollWidth<=innerWidth')
 p.goto('https://appassets.androidplatform.net/index.html')
 p.wait_for_selector('.hero')
 ev("go('notes')")
 tap('new')
 ev('window.cancelled=true');tap('add,photo')
 assert ev('!busy && !data.memos')
 ev('window.cancelled=false');tap('add,photo')
 assert ev("data.memos[0].attachments.length===1 && !busy")
 tap('view,0')
 p.wait_for_selector('[data-frame=ok]:enabled')
 p.locator('[data-frame=shape2]').tap()
 p.locator('[data-frame=turn]').tap()
 p.locator('[data-frame=ok]').tap()
 p.wait_for_selector('#framer',state='detached')
 assert ev("data.memos[0].attachments[0].original.endsWith('1.jpg')&&data.memos[0].attachments[0].src.endsWith('4.jpg')")
 tap('add,video');tap('add,audio')
 tap('view,1');tap('view,2')
 assert ev("played.length===2&&played[0][1]&&!played[1][1]&&Studio.files().size===5")
 p.fill('#memoTitle','荷塘边的傍晚');p.fill('#memoBody','刚下过雨。翠鸟扎进水里，又飞回同一根树枝。')
 ev("document.activeElement.blur();document.querySelector('.memo-content').scrollTop=0")
 tap('save')
 key=ev('data.activeNote')
 shot('393-note')
 tap('unlink,1');tap('keep')
 assert ev("data.memos[0].attachments.length===3&&!removed.length")
 ev('window.fail=true');tap('unlink,0');tap('detach,0')
 assert ev("data.memos[0].attachments.length===3&&!removed.length")
 ev('window.fail=false')
 tap('close')
 tap('open,'+key)
 p.set_viewport_size(dict(width=320,height=568));shot('320-note')
 p.fill('#memoBody','轻声记录，不靠近它。\n'*25)
 p.set_viewport_size(dict(width=320,height=290));shot('320-keyboard')
 assert ev("""()=>{const t=document.querySelector('#memoBody'),r=t.getBoundingClientRect();
  return r.top>=0&&r.bottom<=innerHeight&&t.scrollHeight>t.clientHeight&&t.scrollTop+t.clientHeight>=t.scrollHeight-3}""")
 p.set_viewport_size(dict(width=812,height=375))
 tap('save');tap('close');tap('open,'+key)
 ev("document.querySelector('.memo-strip').scrollIntoView({block:'center'})")
 shot('812-note')
 tap('close');ev("act('memo:share,'+data.activeNote)")
 assert ev("!document.querySelector('#overlay [src^=\"local/\"]')&&document.querySelector('#overlay').textContent.includes('只含标题和正文')")
 ev("back()")
 tap('open,'+key);tap('remove')
 assert ev("data.memos[0].removed&&Studio.files().size===5&&!removed.length")
 ev("id=>act('memo:restore,'+id)",key)
 assert ev("!data.memos[0].removed")
 p.reload();p.wait_for_selector('.hero');ev("go('notes')")
 tap('open,'+key);tap('unlink,0');tap('detach,0')
 assert ev('Studio.files().size===3&&removed.length===2')
 tap('remove');ev("id=>act('memo:purge,'+id)",key)
 assert ev("!data.memos.length&&!Studio.files().size&&removed.length===5")
 tap('new');ev("window.later=true");tap('add,photo')
 ev("""back();receive('insert',JSON.stringify({type:'photo',src:'local/'+ '3'.repeat(36)+'.jpg'}))""")
 assert ev('!busy&&!data.memos.length&&removed.length===6')
 assert not errors,errors
 print('Passed local note photo recrop, video and audio, keyboard, privacy, purge, cancellation, save failure and late picker.')
 b.close()
