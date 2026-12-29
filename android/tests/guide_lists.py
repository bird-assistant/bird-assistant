"""The species list, paging and inspector must resist out-of-order network responses."""
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets
from field_map import bridge

def run(p, width):
    errors=[]
    p.add_init_script(mock)
    p.route('**/*',handler)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.set_default_timeout(4000)
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(bridge)
    ev("""()=>{
      const read=Field.fieldRead;window.later=[];
      Field.fieldRead=(op,args,key)=>{
       const q=JSON.parse(args),send=result=>receive('mapReq'+key,JSON.stringify({result}));
       if(op==='sighting')return later.push(()=>send({...rawRows.find(v=>v.id===q.id),title:'补全 '+q.id.slice(-1)}));
       if(op==='bird')return send({...BirdIndex.find(q.id),features:{speciesPosts:true},records:rawRows});
       if(op==='speciesPosts'){
        const post=(n,visibility='public')=>({title:'讨论 '+n,id:'post_'+(''+n).repeat(32),channel:'post',status:'approved',visibility});
        return send({items:q.offset?[post(2),post(3)]:[post(1),post(2),post(8,'private')],hasMore:!q.offset});
       }
       if(op==='occurrences'){
        requests.push([op,q]);
        const part=q.offset>0;
        const item={displayLocation:{latitude:40,longitude:116},placeName:q.origin==='external'?'外部来源':'湖区',km:1.23,latest:'2026-11-12',records:4};
        const items=part?[{...item,id:'1'},{...item,id:'2'}]:[{...item,id:'0'},{...item,id:'1'}];
        return later.push(fail=>fail?receive('mapReq'+key,'{"error":503}'):send({items,placeCount:4,recordCount:12}));
       }
       read(op,args,key);
      };
    }""")
    if width==320:ev("document.body.classList.add('dark')")
    def hit(action):
        assert not errors,errors
        p.locator(f'[data-act="{action}"]:visible').first.tap()
    def shot(name):
        p.wait_for_timeout(230)
        assert ev("FieldPages.current().body.scrollWidth<=FieldPages.current().body.clientWidth+1"),errors
        p.screenshot(path=assets.parent/'field-map'/f'{width}-{name}.png')
    hit('geo:expand')
    p.wait_for_timeout(350)
    ev("window.oldRow=$('.atlas-item');window.pos=$('.atlas-list').scrollTop")
    hit('geo:record,0')
    assert p.locator('[data-act="fp:step,-1"]').is_disabled()
    hit('fp:step,1')
    ev("later.pop()();later.pop()()")
    assert '补全 2' in p.locator('.sighting-body').inner_text()
    p.keyboard.press('ArrowRight')
    assert '大山雀' in p.locator('.sighting-body').inner_text()
    p.keyboard.press('ArrowLeft')
    ev('later.splice(0).forEach(f=>f())')
    shot('record-step')
    hit('fp:guide');hit('fp:tab,1')
    assert not ev("requests.at(-1)[1].latitude")
    hit('fp:sort,distance')
    assert ev('requests.at(-1)[1].latitude>0')
    ev('later.pop()();later.pop()()')
    assert '1.2 公里' in p.locator('.species-tab').inner_text()
    assert '湖区 · 区域 1' in p.locator('.species-tab').inner_text()
    assert '1 / 2' not in p.locator('.species-tab').inner_text()
    hit('fp:more')
    assert ev("requests.at(-1)[1].offset===2")
    ev('later.pop()()')
    assert p.locator('[data-act^="fp:place,"]').count()==3
    p.select_option('.place-controls select','external')
    ev('later.pop()(true)')
    assert '湖区' in p.locator('.species-tab').inner_text()
    hit('fp:retryPlaces')
    assert ev("requests.at(-1)[1].offset===0&&requests.at(-1)[1].origin==='external'")
    ev('later.pop()()')
    assert '外部来源' in p.locator('.species-tab').inner_text()
    shot('places-order')
    hit('fp:tab,2')
    hit('fp:posts')
    assert p.locator('.species-tab').inner_text().count('讨论 2')==1
    assert '讨论 3' in p.locator('.species-tab').inner_text() and '讨论 8' not in p.locator('.species-tab').inner_text()
    hit('fp:tab,1');assert '外部来源' in p.locator('.species-tab').inner_text()
    hit('fp:sort,recent');hit('fp:tab,0')
    ev('later.pop()()')
    assert not p.locator('.place-controls').count()
    hit('fp:back');hit('fp:back')
    assert ev("oldRow.isConnected && Math.abs(pos-$('.atlas-list').scrollTop)<2")
    assert not errors,errors
    print(width,'inspector navigation, stale responses, paging, source and sort passed',flush=True)

if __name__=='__main__':
    (assets.parent/'field-map').mkdir(exist_ok=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for w,h in [(393,852),(320,568),(812,375)]:
            p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
            run(p,w);p.close()
        b.close()
