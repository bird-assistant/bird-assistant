"""Compare first-open work on packaged galleries. Local fixture, no device FPS claims."""
import json
import os
from pathlib import Path
import statistics
import sys
import tempfile
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import fixtures

stress = """()=>{
 const base={...fresh(),photo:'common-kingfisher.jpg',name:'普通翠鸟',width:1200,height:800};
 const records=Array.from({length:800},(_,i)=>({...base,id:'r'+i}));
 const books=Array.from({length:12},(_,i)=>PaperKit.makeJournal([{src:base.photo,width:1200,height:800,label:'',persisted:true}],'手记 '+i,'3:4','nature'));
 patch({quiet:true,records,books,draft:{...base,ranks:[[166,230]]}});
 go('journal',true);
}"""
sample = """()=>{
 const at=performance.now();
 Studio.act('new');
 const height=$('.sheet').scrollHeight;
 const ms=performance.now()-at;
 const count=document.querySelectorAll('[data-act^="sd:check."]').length;
 closeSheet();
 return {count,ms,height};
}"""
def measure(browser,apk):
    errors=[]
    with tempfile.TemporaryDirectory() as folder,ZipFile(apk) as z:
        for path in z.namelist():
            if path.startswith('assets/'):
                z.extract(path,folder)
        fixtures.assets=Path(folder)/'assets'
        p=browser.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN')
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script(fixtures.mock)
        p.route('**/*',fixtures.handler)
        p.goto('https://appassets.androidplatform.net/index.html')
        p.wait_for_selector('.hero')
        p.evaluate(stress)
        p.wait_for_function("()=>data.books.length===12&&data.records.length===800")
        p.evaluate(sample)
        samples=[]
        for _ in range(9):
            p.wait_for_timeout(45)
            samples.append(p.evaluate(sample))
        assert not errors,errors
        p.close()
    assert len({s['count'] for s in samples})==1
    return {'apk':Path(apk).name,'buttons':samples[0]['count'],'median_ms':round(statistics.median(s['ms'] for s in samples),2),
            'runs_ms':[round(s['ms'],2) for s in samples]}

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        results=[measure(browser,path) for path in sys.argv[1:]]
        print(json.dumps(results),flush=True)
        assert results[-1]['buttons']==16
        browser.close()
