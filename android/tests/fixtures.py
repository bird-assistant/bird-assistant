"""Offline UI tests. Android bridge fixtures are synthetic and never packaged."""
from pathlib import Path
import mimetypes


assets=Path(__file__).resolve().parents[1]/'.build/assets'
out=assets.parent/'previews'
out.mkdir(exist_ok=True)
def handler(route):
    url=route.request.url
    if '/api/v1/community/' in url and url.endswith('/photo'):
        route.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
        return
    f=assets/url.split('/')[-1]
    if not f.is_file():
        route.abort()
    else: route.fulfill(path=f,content_type=mimetypes.guess_type(f.name)[0] or 'text/plain')

mock="""
window.Field={
 load:()=>localStorage.data||'{}',
 save:s=>{if(window.fail)return false;localStorage.data=s;return true;},
 start:()=>{},appearance:b=>window.darkBar=b,permission:b=>window.permission=b,
 photo:k=>{
    window.selection=k;
    if(k==='finder'||k==='system')return window.receive(window.behaviour||'cancel','');
    window.receive('photo',JSON.stringify({photo:'mandarin-water.jpg',ranks:[[166,252]]}))},
 query:(k,o,i)=>setTimeout(()=>{
 const post={id:'post_'+'a'.repeat(32),title:'<b>鸳鸯</b>',body:'湖面上的光',publicName:'匿名鸟友',replyCount:1,
  replies:[{publicName:'鸟友',body:'冬天也有！',status:'approved'},{body:'hidden',status:'pending'}]};
 const map={speciesName:'苍鹭',date:'2026-12-24',placeName:'公开示例',displayLocation:{latitude:40,longitude:116}};
 receive('net'+i,JSON.stringify(k==='map'?{items:[map]}:k==='posts'?{items:[post]}:post));
 },1),
 remove:()=>{},clearExports:()=>{},send:(x,s)=>window.sent=[x.length,s]
}
"""


def assert_uncropped(page, selector, limit):
    """Check the photo's own box, including the landscape height constraint."""
    photo = page.locator(selector + ':visible').last
    photo.evaluate('img => img.decode()')
    w, h, iw, ih, ceiling, fill, radius = photo.evaluate("""img=>{
      const s=getComputedStyle(img);
      return [img.offsetWidth,img.offsetHeight,img.naturalWidth,img.naturalHeight,
              innerHeight,s.backgroundColor,s.borderTopLeftRadius];
    }""")
    assert iw and ih and w and h
    assert abs(w - iw*h/ih) <= 2 and h <= ceiling*limit+1, (selector, w, h, iw, ih, ceiling)
    assert fill == 'rgba(0, 0, 0, 0)' and radius == '0px', (selector, fill, radius)
