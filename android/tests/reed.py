"""0.5.31 UI and state regression. Synthetic records, images, account and native events."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock, assets
from field_samples import seed, account
out=assets.parent/'reed'
out.mkdir(exist_ok=True)
def check(b,w,h,dark):
    p=b.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True,locale="zh-CN",reduced_motion="reduce")
    errors=[]
    p.on("pageerror",lambda e:errors.append(e.stack))
    p.set_default_timeout(4000)
    p.add_init_script(mock)
    p.route("**/*",handler)
    p.goto("https://appassets.androidplatform.net/index.html")
    p.wait_for_selector(".hero")
    ev=p.evaluate
    def tap(key):
        assert not errors,errors
        p.locator('[data-act="'+key+'"]:visible').last.click()
    def shot(name):
        p.wait_for_timeout(130)
        p.screenshot(path=out/f'{w}-{name}.png')
        assert not errors,errors
        assert ev("document.documentElement.scrollWidth<=innerWidth+1&&(!$('.sheet')||$('.sheet').scrollWidth<=$('.sheet').clientWidth+1)"),(w,name)
    ev(seed);ev(account)
    ev("go('help',true)")
    p.locator('#help-tabs button').filter(has_text='千问').click()
    assert ev("Array.from(document.querySelectorAll('details.faq:not([hidden])')).every(e=>/千问|顾问|帮写/.test(e.textContent))")
    p.fill('#creek-help','帖子帮写')
    assert p.locator('details.faq:visible').count()==1
    assert not ev("Array.from(document.querySelectorAll('details.faq [data-act]')).some(b=>b.dataset.act==='undefined')")
    ev("""d=>{Field.nightMode=()=>d;
       patch({records:[{...fresh(),name:'翠鸟',id:'r1',date:'2026-12-28',observedTime:'07:32',photo:'common-kingfisher.jpg',width:1200,height:800,place:'PRIVATE PLACE',note:'PRIVATE NOTE'}]});
       go('user',true)}""",dark)
    tap('reed:preferences');shot('prefs')
    p.locator('.reed-choice').first.select_option('lib:notes')
    p.check('#reed-enabled');p.check('#reed-theme')
    p.locator('.reed-faces label').nth(2).click()
    p.select_option('#reed-source','guide')
    tap('reed:save')
    assert ev("data.memoBird===2&&data.shortcuts[0]==='lib:notes'&&data.shortcuts[1]==='lib:calendar'&&data.dark===Field.nightMode()")
    tap('lib:calendar');shot('calendar');assert ev("$('#warbler').hidden")
    before=ev("$('.reed-cover img').src")
    tap('reed:next')
    assert ev("$('.reed-cover img').src")!=before
    tap('reed:credit');shot('credit');tap('close')
    ev("go('user',true)");tap('lib:notes');tap('memo:folders');tap('memo:newFolder')
    p.fill('#reed-folder','测试');tap('memo:saveFolder')
    assert ev("data.memoFolders.includes('测试')")
    tap('memo:folders');tap('memo:renameFolder,0');p.fill('#reed-folder','清溪');tap('memo:saveFolder')
    assert ev("data.memoFolders.includes('清溪')")
    ev("""Field.hasPhotoTime=()=>true;Field.readPhotoTime=()=>receive('photoClock','2025-03-01T09:01?');
      patch({draft:{...records()[0]}});go('edit',true)""")
    tap('creek:clock');tap('close');assert ev("data.draft.observedTime==='07:32'")
    tap('creek:clock');p.click('#use-clock')
    assert ev("data.draft.date==='2025-03-01'&&data.draft.observedTime==='09:01'")
    ev("patch({draft:null});go('journal',true);Studio.act('new')")
    tap('sd:check.0')
    p.locator('summary').filter(has_text='副标题').first.click()
    p.fill('#bookSub','冬日的第一缕光');p.select_option('#bookInk','2');p.check('#bookDates');p.check('#bookNotes')
    shot('design');tap('sd:proof');p.wait_for_selector('#edition-save:enabled')
    assert ev("$('#edition-copy').value==='冬日的第一缕光'&&!$('#edition-prompt').value")
    tap('edition:page,1');shot('preview');tap('edition:save');p.wait_for_selector('#viewport')
    assert ev("""()=>{const d=data.books[0],pages=PaperKit.journalPages(d);
      return pages.length===2&&JSON.stringify(pages[1]).includes('PRIVATE NOTE')&&JSON.stringify(pages[1]).includes('07:32')
       &&!JSON.stringify(d).includes('PRIVATE PLACE')&&JSON.stringify(d).includes('#753926')}""")
    ev("Studio.act('text')");tap('sd:metadata');shot('metadata')
    assert ev("$('#reed-caption').value.includes('07:32')&&!$('#reed-caption').value.includes('PRIVATE')")
    p.click('#reed-insert')
    ev("Studio.act('text')");p.fill('#kitTitle','小标题');p.fill('#kitBody','正文');p.check('#kitLinked')
    tap('sd:write')
    assert ev("data.books[0].elements.some(e=>e.title==='小标题'&&e.textStyleLinked&&e.titleStyle.font===e.bodyStyle.font)")
    ev("""Field.insert=k=>{if(k==='narrate')receive('insert',JSON.stringify({type:'audio',src:'local/'+'1'.repeat(36)+'.wav',
      media:{version:1,start:0,end:3,duration:3,loop:false,muted:false,format:'wav',title:'手帐旁白'}}))};
      Studio.act('clips')""")
    tap('sd:import.narrate')
    assert ev("data.books[0].elements.some(e=>e.type==='audio'&&e.media.title==='手帐旁白')&&PaperKit.validJournal(data.books[0])")
    ev("""()=>{const d=Reading.pack(data.books[0],'测试作者');
      d.manifest.media.forEach(m=>m.size=128);
      window.original=JSON.stringify(data.books);window.n=0;window.ops=[];
      Field.book=(op,arg)=>{ops.push(op);
       if(op==='pick')receive('bookBatch',JSON.stringify([{manifest:d.manifest,id:String(++n).repeat(36),digest:'a'.repeat(64),at:1,started:true,marks:[1]}]));
       if(op==='commitBatch')receive('bookBatchStored',arg);
       if(op==='readingSave'){window.exported=JSON.parse(arg);receive('saved','')}
      };go('received',true)}""")
    tap('bk:pick');tap('close')
    assert ev("!data.received?.length&&ops.includes('drop')")
    tap('bk:pick');tap('bk:adoptBatch')
    assert ev("data.received.length===1&&data.received[0].at===1&&data.received[0].marks[0]===1")
    tap('bk:pick');tap('bk:adoptBatch')
    assert ev("data.received.length===1&&JSON.stringify(data.books)===original")
    tap('bk:filter,marks');shot('shelf')
    tap('bk:backup');p.uncheck('#keep-progress');tap('bk:saveReading')
    assert ev("!exported.progress&&exported.books.length===1&&!busy")
    ev("Reading.transfer('upload',{})");tap('bk:pause');tap('bk:pause');tap('bk:cancel')
    assert ev("ops.slice(-4).join()==='upload,pause,resume,cancel'")
    ev("""()=>{const p={where:'清华园',goal:'翠鸟',date:'2025-06-12',done:[true,false],time:'07:00',hours:2,radius:10,
     route:{source:'advisor',stops:[{name:'池塘',why:'水鸟'}],steps:[{time:'07:30',action:'到池塘观察',done:true}],sources:['记录']}};patch({trips:[p],plan:null});go('plan',true)}""")
    tap('trip:history');tap('trip:reopen,0')
    assert ev("planForm().date==='2025-06-12'&&planForm().route.steps[0].done&&planForm().done[0]&&planForm().route.stops[0].name==='池塘'")
    shot('trip')
    ev("go('user',true)");tap('so:account');tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM');tap('so:pair')
    p.wait_for_function('()=>SocialUI.own()')
    ev("""()=>{Field.shelfRead=()=>'null';Field.archivePick=()=>receive('archiveReady','nonce');
      Field.archiveCancel=()=>{};Field.archiveCommit=(n,s)=>Field.save(s);
      Field.archiveRead=(n,paths)=>JSON.stringify(paths?{'bird-backup:media-0':'local/'+'a'.repeat(36)+'.jpg'}:{
       kind:'bird-assistant-local-backup',version:7,places:[],journals:[],media:[{id:'media-0',extension:'.jpg'}],
       posts:[{version:2,id:'legacy-post-1',title:'迁移试验',body:'测试文章',images:[{kind:'journal',label:'手帐',path:'bird-backup:media-0'}]}],
       notes:[{id:'n001',title:'已删除',body:'回收站',tags:[],updatedAt:'2024-05-01T01:00:00Z',deletedAt:'2026-01-01'}],
       folders:[{id:'f2',name:'空文件夹'}]});
       closeSheet();go('storage',true)}""")
    tap('shelf:panel');tap('shelf:import');tap('shelf:pickZip')
    assert p.locator('[data-act="shelf:select,wechatPosts"]').get_attribute('aria-pressed')=='false'
    tap('shelf:select,wechatPosts');shot('migration');tap('shelf:adopt')
    assert ev("data.wechatPosts[0].owner===SocialUI.memberId()&&data.memoFolders.includes('空文件夹')&&data.memos.some(m=>m.removed&&m.id==='n001')")
    ev("""()=>{const owner=SocialUI.memberId(),id='bird_'+'b'.repeat(32);
        patch({roomLabels:[{id,owner:'other',name:'Private'},{owner,id,name:'清溪备注'}],
         sharedPages:Array.from({length:24},(_,i)=>({id:(i===0?'msg_':'post_')+String(i).padStart(32,'0'),date:'2026-01-01',owner,title:'分享页'+i}))});
        if(Flock.alias(id)!=='清溪备注')throw Error('account scope');
        go('received',true);$('#reading-list').innerHTML=SharedPages.list()}""")
    assert p.locator('.leaf-line').count()==20
    tap('leaf:newer');assert p.locator('.leaf-line').count()==4
    tap('leaf:scope,chat');assert p.locator('.leaf-line').count()==1
    tap('leaf:scope,posts');p.fill('#shared-find','分享页20');assert p.locator('.leaf-line').count()==1
    ev("go('composePost',true)");tap('so:drafts');tap('so:wxList');tap('so:wxView,0');shot('draft')
    ev("""closeSheet();go('user',true);window.real=SocialUI.call;
     SocialUI.call=async()=>({level:3,xp:528,levelName:'记录者',featured:[],catalog:[{earned:true,name:'初次相遇',description:'完成第一次观鸟记录'}]});
     AccountDesk.act('badges',{},true)""")
    p.click('[data-badge="0"]');shot('badge')
    assert ev("$('.reed-print').naturalWidth===1080")
    p.close()
    print(w,'preferences, calendar, notes, clock, journal, narration, reading, transfer, plan, WeChat drafts and achievements passed',flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:check(b,*size)
    b.close()
