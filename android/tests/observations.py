"""Run the real view stack on an isolated transport. Never publish to the live feed."""
from playwright.sync_api import sync_playwright
from fixtures import mock,handler,assets,assert_uncropped
from field_samples import account,seed
import os

out=assets.parent/'observations'
out.mkdir(exist_ok=True)
bridge="""
() => {
 const old=Field.social;
 const owner='bird_'+'1'.repeat(32);
 const observation='obs_'+'1'.repeat(32);
 window.photos=0;
 window.db=[];
 Field.social=(op,q,t)=>{
  const v=JSON.parse(q);
  const send=value=>{
   logOps.push([op,v]);
   setTimeout(()=>receive('account'+t,JSON.stringify({result:value})),window.delay||25);
  };
  if(op==='login')return send({id:owner,renewable:true,profile:{nickname:'听风',avatar:'bird-robin',frame:'finch'}});
  if(op==='observationPhoto'){photos++;return send({id:'1'.repeat(64)});}
  if(op==='saveObservation'){
   const id='obs_'+String(db.length+1).repeat(32);
   db.unshift({...v,editVersion:'e'.repeat(64),reference:'android-'+v.reference,point:v.point?{latitude:v.point[0],longitude:v.point[1],system:'WGS84'}:null,id,speciesName:'鸳鸯'});
   return send({id});
  }
  if(op==='downloadObservation'){
    if(window.photoFailed)return setTimeout(()=>receive('account'+t,'{"error":409}'),10);
    return send({photo:'local/'+'8'.repeat(36)+'.jpg',width:1000,height:800});
  }
  if(op==='removeObservation'){
    const index=db.findIndex(r=>r.id===v.id);
    if(window.conflict||index<0||db[index].editVersion!==v.editVersion)return setTimeout(()=>receive('account'+t,'{"error":409}'),10);
    db.splice(index,1);
    return send({ok:true});
  }
  if(op==='editObservation'){
   const row=db.find(x=>x.id===v.id&&x.reference===v.reference);
   if(!row||row.note!==v.beforeNote||row.place!==v.beforePlace)throw Error("bad update");
   if(v.editVersion!==row.editVersion)throw Error('version missing');
   Object.assign(row,{note:v.note,place:v.place,editVersion:'f'.repeat(64)});
   return send({id:row.id,editVersion:row.editVersion});
  }
  if(op==='batchObservation'){
   const id='obs_'+String(db.length+1).repeat(32);
   db.unshift({id,date:v.date,species:v.species,speciesName:'鸳鸯',reference:'android-'+String(db.length+1).repeat(32)});
   return send({id});
  }
  if(op==='observationLibrary')return send({items:db.slice(v.offset,v.offset+40)});
  if(op==='previewObservation'){
   const d={title:v.title||'鸳鸯',body:v.body,anonymous:!v.signed,publicName:v.signed?'听风':'匿名鸟友',date:v.date?'2026-12-20':null,media:v.photo};
   const display={};
   if(v.post)display.post=window.widen?{...d,media:true}:d;
   if(v.map)display.map={...d,placeName:'约十公里范围',displayLocation:{latitude:39.9,longitude:116.3}};
   return send({id:'preview_'+'3'.repeat(32),display});
  }
  if(op==='publishObservation')return send({items:[{channel:'post'},{channel:'map'}]});
  if(op==='mine')return send({items:[{id:'map_'+'b'.repeat(32),channel:'map',status:'pending',title:'清晨的湖岸',body:'林荫下看到了鸳鸯',placeName:'约十公里范围'},publicSample]});
  return old(op,q,t);
 };
 const r={...fresh(),id:'r1',name:'鸳鸯',latin:'Aix galericulata',date:'2026-12-20',point:[39.98765,116.34567],place:'西岸木栈道',
   note:'私人记录，不公开',photo:'local/'+'1'.repeat(36)+'.jpg',width:1200,height:800};
 patch({records:[r,{...r,id:'r2',date:'2026-12-19'}]});
}
"""
def intercept(route):
    if '/local/' in route.request.url or route.request.url.endswith('/photo'):
        route.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg')
    else:handler(route)

def run(p,w,h,dark):
    p.set_default_timeout(5400)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
    p.add_init_script(mock);p.route('**/*',intercept)
    p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed);ev(account);ev(bridge)
    if dark:ev('patch({dark:true});render()')
    def shot(name):
        p.wait_for_timeout(320)
        assert not errors,errors
        assert ev("""()=>[...document.querySelectorAll('.field-screen:not([hidden]) .field-scroll')].every(el=>el.scrollWidth<=el.clientWidth+1)"""),name
        p.screenshot(path=out/f'{w}-{"dark" if dark else "light"}-{name}.png')
    def tap(key):
        assert not errors,errors
        p.locator(f'[data-act="{key}"]:visible').last.tap()
    def obs(key):tap('obs:'+key)
    def check(key):p.locator('.obs-page:not([hidden]) input[name="'+key+'"]').check()
    def calls(op):return ev("logOps.filter(v=>v[0]==='"+op+"').map(v=>v[1])")
    tap('user')
    assert not p.locator('[data-act="obs:library"]').count()
    tap('so:account');p.fill('#loginID','bird@example.org');p.fill('#loginPass','Synthetic123');tap('so:pair')
    p.wait_for_selector('.linked-profile')
    obs('library');p.wait_for_selector('.obs-list .empty');shot('empty');tap('fp:back')
    ev("act('open:r1')");obs('save');shot('save')
    assert not calls('saveObservation') and not calls('observationPhoto')
    obs('confirmSave');p.wait_for_selector('[data-act="obs:publish"]')
    assert set(calls('saveObservation')[0])=={'owner','date','species','reference'},calls('saveObservation')
    tap('fp:back');obs('save');check('place');check('image');check('note')
    obs('confirmSave');p.wait_for_selector('[data-act="obs:publish"]');shot('saved')
    assert len(calls('observationPhoto'))==1 and len(calls('saveObservation'))==2
    assert 'note' in calls('saveObservation')[-1] and 'media' in calls('saveObservation')[-1]
    obs('library');p.wait_for_selector('.obs-list .cell');shot('library');obs('view,0');shot('record')
    assert_uncropped(p, ".obs-image", .42)
    obs('revise')
    assert p.locator('[data-act="obs:update"]').is_disabled()
    p.fill('.obs-copy input','清晨的西岸')
    p.fill('.obs-copy textarea','私人记录 · 西岸有两只。')
    shot('revise');obs('update')
    p.locator('.obs-page:visible .wrap').filter(has_text='私人记录 · 西岸').wait_for()
    assert len(calls('editObservation'))==1 and ev("byId('r1').place==='西岸木栈道'&&db[0].point&&!!db[0].media")
    tap('fp:back')
    assert '清晨的西岸' in p.locator('.obs-list .cell').first.inner_text()
    obs('view,0')
    obs('publish');shot('options')
    check('map');check('exact')
    p.locator('[name=map]').uncheck()
    assert not p.locator('[name=exact]').is_checked()
    check('map');p.fill('.obs-copy textarea','清晨的湖岸，鸳鸯从芦苇后游出来。')
    p.set_viewport_size({'width':w,'height':max(295,h-280)})
    p.fill('.obs-copy textarea','湖边的清晨。'*90)
    p.wait_for_timeout(220)
    bounds=ev("""()=>{const el=document.querySelector('.obs-copy textarea'),r=el.getBoundingClientRect();
        return [r.height,r.top,r.bottom,innerHeight,el.offsetHeight+el.scrollTop-el.scrollHeight]}""")
    assert bounds[0]<=193 and bounds[1]>=45 and bounds[2]<=bounds[3]+1 and bounds[4]>=-4,bounds
    p.fill('.obs-copy textarea','清晨的湖岸，鸳鸯从芦苇后游出来。');shot('typing')
    p.set_viewport_size({'width':w,'height':h})
    p.locator('.obs-tags summary').tap();p.fill('.obs-tags input','喜鹊')
    obs('tag,0');shot('tags')
    ev("window.widen=true");obs('preview')
    p.locator('.obs-page:not([hidden]) .obs-state').filter(has_text='不一致').wait_for()
    assert not p.locator('[data-act="obs:submit"]').count()
    ev("window.widen=false");obs('preview');p.wait_for_selector('[data-act="obs:submit"]');shot('preview')
    v=calls('previewObservation')[-1]
    assert not any(v[k] for k in ('exact','signed','photo','date','camera'))
    assert 'note' not in v and 'point' not in v and v['post'] and v['map'] and len(v['tags'])==1
    assert '私人记录' not in p.locator('.obs-page:not([hidden])').inner_text()
    assert not calls('publishObservation')
    obs('edit');assert p.input_value('.obs-copy textarea').startswith('清晨')
    tap('fp:back');p.wait_for_selector('#sheetTitle');tap('close')
    obs('preview');obs('submit');p.wait_for_selector('[data-act="obs:mine"]');shot('sent')
    assert len(calls('publishObservation'))==1
    obs('mine');p.wait_for_selector('.obs-submission');shot('mine')
    tap('so:myMap,0');shot('status');tap('fp:back')
    tap('user');obs('library');p.wait_for_selector('.obs-list .cell')
    obs('batch')
    assert p.locator('[data-act="obs:import"]').is_disabled()
    check('r0');check('r1');shot('batch')
    ev('window.delay=660')
    obs('import');obs('stop')
    p.locator('.obs-state:visible').filter(has_text='仍选中').wait_for()
    assert len(calls('batchObservation'))==1 and p.locator('.obs-picker input:checked').count()==1
    ev('window.delay=25')
    obs('import');p.wait_for_selector('.obs-list .cell:visible')
    ops=calls('batchObservation')
    assert len(ops)==2 and {v['localId'] for v in ops}=={'r1','r2'}
    assert all(set(v)=={'owner','localId','species','date'} for v in ops)
    assert p.locator('.obs-list .cell').count()==4
    obs('pull');check('pull0');check('pull1');shot('take-home')
    obs('collect');p.wait_for_selector('text=已取回 2 条');tap('fp:back')
    assert ev('db.slice(0,2).every(r=>byId(r.id)&&!byId(r.id).photo)')
    obs('view,2');obs('pull')
    assert not p.locator('[name=locations]:visible').is_checked()
    ev("window.photoFailed=true");obs('collect')
    p.locator('.obs-state:visible').filter(has_text='未保存').wait_for()
    assert ev('!byId(db[2].id)')
    ev("window.photoFailed=false");obs('collect');obs('return')
    assert ev('byId(db[2].id).photo.startsWith("local/")&&!byId(db[2].id).point&&!byId(db[2].id).place')
    obs('pull');p.locator('text=没有可新增的观察').wait_for();tap('fp:back')
    assert len(calls('downloadObservation'))==1
    obs('remove');shot('remove');tap('close')
    assert not calls('removeObservation')
    ev("window.conflict=true");obs('remove');obs('erase')
    p.locator('.obs-state:visible').filter(has_text='记录已变化').wait_for()
    assert ev("db.length===4")
    ev("window.conflict=false;window.keepID=db[2].id");obs('remove');obs('erase')
    p.wait_for_selector('.obs-list .cell:visible')
    assert ev('db.length===3&&!!byId(keepID)')
    obs('view,0');obs('publish')
    ev("SocialUI.reset()")
    assert not ev('FieldPages.active()') and not p.locator('.obs-page').count()
    assert not errors,errors
    print(w,h,dark,'private save, consent, tagged preview, edit, submission, moderation and cleanup passed')

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for w,h,dark in [(393,852,False),(320,568,True),(361,644,False),(812,375,True),(680,790,True)]:
            p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
            run(p,w,h,dark);p.close()
        b.close()
