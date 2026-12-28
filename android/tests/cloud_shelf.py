"""Staged restore, folder/location conversion, explicit consent and account boundaries."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock
from field_samples import seed, account
out=assets.parent/'cloud-shelf'
out.mkdir(exist_ok=True)
def review(b,w,h,dark):
    p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(5000)
    p.add_init_script(mock);p.route('**/*',handler)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev(seed);ev(account);ev("go('journal',true)");p.wait_for_selector('.front[data-ready=yes]')
    def tap(k):
        p.locator('[data-act="'+k+'"]:visible').last.tap()
    def shot(label):
        p.wait_for_timeout(280)
        p.screenshot(path=out/f'{w}-{label}.png')
        assert not errors,errors
        assert ev('document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector(".sheet").scrollWidth<=document.querySelector(".sheet").clientWidth+1')
    def wait(k):
        p.wait_for_selector('[data-act="'+k+'"]')
    ev("""dark=>{
      patch({dark,books:[PaperKit.copy(Deck.current())],records:[{...fresh(),id:"r1",name:"白鹭",photo:"mandarin-water.jpg",place:"荷塘",point:[40,116]}],
        memos:[{id:"n1",body:"云上的笔记",title:"傍晚在西岸",date:dateNow(),time:1783740958123,rev:2,folder:"荷塘",tags:"水鸟、秋天",link:"r1",location:{point:[40,116],name:"北门"}},
        {id:"n2",title:"不上传",body:"已删除",removed:true}],places:[{name:"西岸",p:[40,116]}]});
      go('storage',true);
      const real=Field.social;
      window.list=[];window.saved=null;window.issued=[];window.cancelled=0;
      Field.stopArchive=()=>cancelled++;
      const previous=window.setInterval;
      window.setInterval=(f,t)=>{if(t===900000){window.tickNow=f;return 0}return previous(f,t)};
      Field.social=(op,args,ticket)=>{
       if(!op.startsWith("backup"))return real(op,args,ticket);
       const a=JSON.parse(args);
       issued.push(op);
       let result;
       if(op==='backupList')result={owner:a.owner,version:1,items:list};
       if(op==='backupUpload'){
        if(window.stale)return setTimeout(()=>receive('account'+ticket,'{"error":409}'),12);
        saved=a;
        list.unshift({id:'arc_'+String(list.length+1).repeat(32),sha256:'a'.repeat(64),bytes:234532,created:'2026-12-28T04:05:00Z'});
        list.splice(2);result=list[0];
       }
       if(op==='backupDelete'){list=list.filter(v=>v.id!==a.id);result={ok:true}}
       if(op==='backupRead')result={stage:"ticket"};
       setTimeout(()=>receive('account'+ticket,JSON.stringify({result})),window.slow?450:25);
      };
      Field.archiveCancel=()=>window.freed=true;
      Field.archiveRead=(t,names)=>JSON.stringify(names?Object.fromEntries(saved.manifest.media.map((a,i)=>["bird-backup:"+a.id,"local/"+String(i).repeat(36)+a.extension])):saved.manifest);
      Field.archiveCommit=(t,json)=>{window.accepted=JSON.parse(json);return true};
    }""",dark)
    tap('backup:open');wait('backup:login');assert ev("issued.length===0")
    tap('backup:login')
    tap('so:auth,pair')
    p.fill('#pairCode','A3B4C5D6E7F8');tap('so:pair')
    p.wait_for_selector('#pairCode',state='detached');assert ev('!!SocialUI.memberId()')
    ev("go('storage',true)")
    tap('backup:open');wait('backup:confirm');shot('empty')
    tap('backup:auto');shot('consent');assert ev("issued.join('')==='backupList'")
    ev('BackupFormat.pack(Shelf.snapshot()).paths');tap('backup:upload');wait('backup:read,0');shot('saved')
    assert ev("saved.manifest.notes.length===1&&!JSON.stringify(saved).includes('不上传')&&saved.manifest.observations[0].imagePath.startsWith('bird-backup:media-')&&saved.manifest.folders[0].name==='荷塘'&&!saved.signature")
    tap('close')
    ev("go('user',true);tickNow()")
    assert ev("issued.length===3")
    ev("patch({records:[{...data.records[0],id:'other'}]});tickNow();patch({records:[]});go('storage',true)")
    tap('backup:open');wait('backup:confirm')
    assert '数量减少' in p.inner_text('.cloud-shelf')
    tap('backup:disable');tap('close')
    ev("""()=>{patch({books:[],places:[],memos:[{...data.memos[0],body:"本机修改",rev:3}]})}""")
    tap('backup:open');wait('backup:read,0');tap('backup:read,0');wait('backup:copies,1')
    tap('backup:copies,1');shot('merge')
    assert not ev("!!window.accepted")
    tap('shelf:adopt')
    assert ev("data.records.length===1&&data.books.length===1&&data.memos.length===2&&data.memos[0].body==='本机修改'&&data.memos[1].body==='云上的笔记'&&data.memos[1].id!=='n1'&&data.records[0].photo.startsWith('local/')")
    # A mini-program copy has no Android extension. Keep location systems distinct.
    ev("""()=>{delete saved.manifest.android;patch({records:[],memos:[],books:[],places:[]})}""")
    tap('backup:open');wait('backup:read,0');tap('backup:read,0');wait('shelf:adopt');tap('shelf:adopt')
    assert ev("data.books.length===1&&data.memos[0].folder==='荷塘'&&Math.abs(data.places[0].p[0]-40)<.00001&&data.memos[0].link==='r1'")
    ev("window.stale=true")
    tap('backup:open');wait('backup:confirm');tap('backup:confirm');tap('backup:upload')
    p.wait_for_selector('.cloud-shelf [data-act="backup:open"]');assert '版本已变化' in p.inner_text('.sheet')
    tap('close');ev('window.slow=true');tap('backup:open');tap('close')
    p.wait_for_timeout(560);assert ev("cancelled===1&&!overlay.firstChild")
    ev('window.slow=false');tap('backup:open');wait('backup:delete,0');tap('backup:delete,0')
    assert ev('list.length===1')
    tap('backup:erase,0');wait('backup:confirm');assert ev('list.length===0&&data.books.length===1')
    assert not errors,errors
    p.close()
    print(w,'consent, auto guard, merge, legacy import, conflict, cancel, delete passed',flush=True)
if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ["CHROME"],args=['--no-sandbox'])
        for size in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:review(b,*size)
        b.close()
