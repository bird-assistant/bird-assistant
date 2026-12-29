"""Dense, repeatable map workload. Run once on the previous assets and once on this build."""
import hashlib
import json
import os
from playwright.sync_api import sync_playwright
from fixtures import mock, handler, assets

# The test hook only exists in the synthetic browser. Render the actual production map.
probe = """
 window.benchMap=(seed,n)=>{
   streets=true;scope='mine';center=project([40,116]);z=14;
   const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
   shown=Array.from({length:n},(_,i)=>({mine:true,p:[40+(rand()-.5)*.043,116+(rand()-.5)*.046],key:'k'+i,name:'鸟种'+i}));
   const result=[],bench=[];
   // Verify the spatial lookup against the old first-match rule, including a
   // group that moves across a cell boundary when its active member changes.
   const ref=[],index=typeof pinIndex==='function'?pinIndex(49):null;
   if(index){
    for(let i=0;i<n;i++){
     const x=rand()*width,y=rand()*h;
     const near=ref.find(a=>Math.hypot(x-a.x,y-a.y)<49);
     const fresh=index.find(x,y);
     if((near||null)!==fresh)throw Error('different group '+i);
     if(!near){const dot={x,y};index.insert(dot,ref.length);ref.push(dot);}
     else if(i%4===0)index.move(near,x,y);
    }
   }

   const snap=()=>Array.from(document.querySelectorAll('.map-dot')).map(b=>[b.dataset.act,b.style.left,b.style.top,b.getAttribute('aria-label')]);
   for(const i of [0,20,33,57,249,999,1600,2017,3700]){
    picked=shown[i];activeKey=picked.key;draw(true);result.push(snap());
   }
   const first=document.querySelector('.map-dot');
   for(let i=0;i<31;i++){
     const begin=performance.now();draw(true);bench.push(performance.now()-begin);
   }
   const kept=first===document.querySelector('.map-dot');
   const old=xy(shown[0].p);
   shown[0].p[0]+=1;draw(true);
   const moved=old[1]!==xy(shown[0].p)[1];
   streets=false;draw(true);result.push(snap());
   return {result,kept,moved,median:bench.sort((a,b)=>a-b)[15]};
 };
"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for width,height in [(360,800),(812,375),(673,791)]:
        p=b.new_page(viewport=dict(width=width,height=height),is_mobile=True,has_touch=True)
        p.add_init_script(mock)
        p.route('**/*',handler)
        src=(assets/'atlas.js').read_text()
        p.route('**/atlas.js*',lambda route:route.fulfill(body=src.replace(' return {previewDock,',probe+' return {previewDock,'),content_type='text/javascript'))
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        p.evaluate('Atlas.enter()')
        p.wait_for_timeout(600)
        r=p.evaluate('benchMap(2048,4000)')
        digest=hashlib.sha256(json.dumps(r['result']).encode()).hexdigest()
        print(width,digest,round(r['median'],2),r['kept'],[len(g) for g in r['result']],flush=True)
        assert r['result'][0]
        if not os.getenv('BASELINE'):
            assert r['kept'] and r['moved']
        p.close()
    b.close()
