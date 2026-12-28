"""Exercise the real media list and both native export paths on a private fixture."""
from playwright.sync_api import sync_playwright
from fixtures import mock,handler,assets
from field_samples import account,seed
from observations import bridge
import os

out=assets.parent/'sent-media'
out.mkdir(exist_ok=True)
sent="""
() => {
 window.removed=false;window.saved=[];
 const social=Field.social,mid='gmsg_'+'d'.repeat(32),second='msg_'+'a'.repeat(32);
 Field.saveMaterial=src=>{saved.push(src);setTimeout(()=>receive('material','ok'),40);};
 Field.social=(op,v,t)=>{
  const a=JSON.parse(v);
  const ret=(result,error)=>setTimeout(()=>receive('account'+t,JSON.stringify({result,error})),25);
  if(op==='sentMedia')return ret({items:a.offset?[{owned:true,available:false,count:0,id:'msg_'+'c'.repeat(32)}]:
    [{owned:true,available:!removed,id:mid,created:'2026-12-02T16:31:00Z',count:3,kinds:['photo','video','audio']},
     {owned:true,available:true,id:second,count:1}],more:!a.offset});
  if(op==='withdrawMedia'){
   if(window.failed)return ret(null,409);
   removed=true;return ret({withdrawn:true,id:a.id});
  }
  if(op==='mediaInfo')return ret({owned:true,items:['photo','video','audio'].map((kind,position)=>({
    kind,target:mid,position,bytes:50000*(position+1),duration:8,sha256:'6'.repeat(64),
    path:'/api/v1/community/media-studio/messages/'+mid+'/items/'+position+'/media'
  }))});
  return social(op,v,t);
 };
}
"""
def intercept(route):
    if '/local/' in route.request.url or '/items/' in route.request.url:
        route.fulfill(path=assets/'mandarin-water.jpg', content_type='image/jpeg')
    else:handler(route)

def run(p,w,h,dark):
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(mock);p.route('**/*',intercept)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed);ev(account);ev(bridge);ev(sent)
    if dark:ev('patch({dark:true});render()')
    def tap(k):p.locator('[data-act="'+k+'"]:visible').last.tap()
    def shot(name):
        p.wait_for_timeout(350)
        assert not errors,errors
        assert ev("""()=>[...document.querySelectorAll('.sent-media:not([hidden]) .field-scroll,.sheet,.sent-part')].every(e=>e.scrollWidth<=e.clientWidth+1)"""),name
        p.screenshot(path=out/f'{w}-{name}.png')
    tap('user');tap('asset:open')
    assert not p.locator('.sent-entry').count()
    tap('asset:select,0');tap('asset:export');tap('close')
    assert not ev('saved.length')
    tap('asset:select,0');tap('asset:export');tap('asset:confirmExport')
    assert ev("saved[0].startsWith('local/')")
    tap('back');tap('so:account');p.fill('#loginID','bird@example.org');p.fill('#loginPass','Synthetic123');tap('so:pair')
    p.wait_for_selector('.linked-profile')
    tap('asset:open');shot('entry');tap('sm:list');p.wait_for_selector('[data-act="sm:view,0"]')
    tap('sm:more');p.wait_for_selector('.sent-gone');shot('list')
    tap('sm:view,1');p.wait_for_selector('[data-act="sm:retry"]')
    assert not p.locator('.sent-part').count()
    tap('fp:back');tap('sm:view,0');p.wait_for_selector('.sent-part');shot('parts')
    tap('sm:save,0');p.wait_for_selector('text=再次保存')
    assert ev("JSON.parse(saved[1]).kind==='photo'&&!('path' in JSON.parse(saved[1]))")
    tap('sm:save,2');p.locator('text=再次保存').nth(1).wait_for()
    assert ev("JSON.parse(saved[2]).kind==='audio'")
    tap('sm:ask');shot('ask');tap('close');assert not ev('removed')
    ev('window.failed=true');tap('sm:ask');tap('sm:withdraw')
    p.wait_for_selector('text=内容有变化');assert not ev('removed')
    ev('window.failed=false');tap('sm:ask');tap('sm:withdraw')
    p.locator('.sent-gone').nth(1).wait_for()
    assert ev('removed')
    ev('SocialUI.reset()');assert not p.locator('.sent-media').count()
    assert not errors,errors
    print(w,'access, local export, owned list, pagination, tamper, photo/audio export, withdrawal and logout passed',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for w,h,dark in [(393,852,False),(320,568,True),(812,375,True),(673,833,False)]:
            p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
            run(p,w,h,dark);p.close()
        b.close()
