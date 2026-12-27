"""Catch regional paging regressions past 1,600 rows using only offline data."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    p=b.new_page(viewport={'width':393,'height':852},locale='zh-CN',has_touch=True,is_mobile=True)
    p.add_init_script(mock)
    p.route('**/*', handler)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(8000)
    p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
    p.wait_for_selector('.hero')
    ev=p.evaluate

    def hit(k):
        assert not errors,errors
        p.locator('[data-act="'+k+'"]:visible').first.tap()

    def until(condition, arg=None):
        for _ in range(65):
            if ev(condition, arg):
                return
            assert not errors, errors
            p.wait_for_timeout(85)
        raise AssertionError((condition, arg, errors))

    ev("""()=>{
      window.calls=[];
      Field.streets=x=>{};
      Field.observations=Field.fieldRead=Field.mapRequest=(op,v,id)=>calls.push({id,op,s:JSON.parse(v)});
      window.last=op=>calls.filter(k=>op===k.op).pop();
      window.send=(op,result)=>receive('mapReq'+last(op).id,JSON.stringify({result}));
      Atlas.enter();
    }""")
    hit('geo:tiles')
    hit('geo:enable')
    until("last('viewport') && last('cells') && last('records')")
    ev("""()=>{
      const c=document.createElement('canvas');
      c.width=393;c.height=852;
      send('viewport',{image:c.toDataURL(),scale:1});
      const {latitude,longitude}=last('viewport').s;
      send('cells',{total:1663,clusters:[{latitude,longitude,visibility:'public',count:1663}]});
      window.mockBatch=n=>send('records',{
        total:1663,nextCursor:n<20?'after'+(n+1):'',
        items:Array.from({length:n===20?63:80},(_,i)=>({
          speciesName:'白鹭',placeName:'第'+(n*80+i+1)+'条',id:'gbif_'+(300000+n*80+i),
          date:'2026-12-12',channel:'map',status:'approved',visibility:'public',
          source:'iNaturalist · GBIF',displayLocation:{latitude:latitude+i*.00002,longitude:longitude+i*.00002}
        }))
      });
      mockBatch(0);
    }""")
    hit('geo:expand')
    p.wait_for_selector('.atlas-list .atlas-item')
    ev("window.firstRow=$('.atlas-list .atlas-item')")

    # Scrolling appends visible rows before it requests the next cursor.
    for n in range(1,21):
        until("""n=>{
          const list=$('.atlas-list');
          list.scrollTop=list.scrollHeight;
          return calls.filter(k=>k.op==='records').length>n;
        }""", arg=n)
        assert ev("calls.filter(k=>k.op==='records').length")==n+1
        assert ev("last('records').s.cursor")=='after'+str(n)
        ev('n=>mockBatch(n)',n)
    until("""()=>{
      const list=$('.atlas-list');
      list.scrollTop=list.scrollHeight;
      return list.querySelectorAll('.atlas-item').length===1663;
    }""")
    ev("window.oldTop=$('.atlas-list').scrollTop")
    assert ev("oldTop>0 && firstRow.isConnected")
    hit('geo:record,1662')
    p.locator('.field-info').get_by_text('第1663条',exact=True).wait_for(state='visible')
    hit('fp:back')
    hit('geo:focus,1662')
    until("$('.view-total').innerText.includes('已锁定')")
    p.wait_for_timeout(450)  # allow the locate animation to finish
    assert ev("firstRow.isConnected && Math.abs(oldTop-$('.atlas-list').scrollTop)<2")
    assert not errors,errors
    print('21 batches, 1663 records, scroll before and after',ev("[oldTop,$('.atlas-list').scrollTop]"))
    b.close()
