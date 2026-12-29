"""Exercise packaged UI in a simulated bridge. Test data never enters the APK."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
import fixtures

out=fixtures.assets.parent/'discussion'
out.mkdir(exist_ok=True)
sample=r"""
()=>{
 const me='bird_'+'1'.repeat(32),friend='bird_'+'2'.repeat(32);
 const id='post_'+'a'.repeat(32), image='/api/v1/community/publications/'+id+'/photo';
 const authors=['林间寻羽','湖畔观鸟人','松林夜鸮','江南看鹭','云水白鹭','竹影'];
 const art=['bird-greattit','bird-kingfisher','bird-owlet','bird-snowtit','bird-egret','bird-hoopoe'];
 const key=n=>'reply_'+String(n).repeat(32);
 const note=(n,a,parent,body,likes=0)=>({id:key(n),avatar:art[a],publicName:authors[a],memberId:a===1?me:'bird_'+String(a+2).repeat(32),
   created:'2026-12-26T10:'+String(20+n*4).padStart(2,'0')+':00Z',status:'approved',parentId:parent?key(parent):null,body,likes});
 const replies=[note(1,0,null,'光线和倒影都很漂亮，色彩也很通透。',28),note(2,1,1,'谢谢！那一刻光线刚好，湖面也很平静。',16),
   note(3,3,null,'这只雄鸳鸯的羽色真好，你常在哪一带拍？',5),note(4,1,3,'在湖的北岸，建议日落前半小时去。',12),
   note(5,2,null,'我上周也在湖边拍到了一对，补一张当时的记录。',25),
   note(6,4,null,'构图很舒服！',7),note(7,5,2,'我也在附近看到过。'),note(8,0,7,'下次一起去看看。')];
 replies[4].gallery=[{image:image.slice(0,-6)+'/replies/'+key(5)+'/photos/0'}];
 const p={id,memberId:me,publicName:authors[1],avatar:art[1],frame:'finch',status:'approved',channel:'post',title:'傍晚，在湖边遇见鸳鸯',
   body:'傍晚的湖面格外安静。日落前的最后一点光，落在了它的羽毛上。',updatedAt:'2026-12-26T10:33:00Z',likes:386,replyCount:replies.length,
   image,camera:{model:'Sony α7 IV',focal:'400 mm',aperture:'f/5.6',exposure:'1/1600 s',iso:'800',lens:'FE 100–400',gps:'never-display'},
   manualCamera:{lighting:'日落前半小时',focusMode:'AF-C'},replies:[...replies.reverse(),{status:'pending',body:'pending-secret'}]};
 for(const r of p.replies)if(r.memberId===me)r.frame=p.frame;
 window.example=p;
 const second={...p,id:'post_'+'b'.repeat(32),title:'荷塘边的翠鸟',body:'等了很久，它终于停下来了。',anonymous:true,image:image.replace(id,'post_'+'b'.repeat(32)),replies:[],replyCount:0};
 const mine={id:me,profile:{id:me,avatar:art[1],nickname:authors[1],frame:'finch'}};
 window.ops=[];window.dropped=[];window.pick=0;
 window.files={};
 Field.pickMedia=kind=>{
   const k=(++pick).toString(16).repeat(36);
   files[k]=kind;setTimeout(()=>receive('attachment',k),8);
 };
 Field.captureMedia=kind=>{
   window.captured=kind;
   if(window.denyCapture)return receive('attachment','denied');
   if(window.cancelCapture)return receive('attachment','');
   Field.pickMedia(kind);
 };
 Field.clipPreview=k=>JSON.stringify({ms:files[k]==='audio'?4315:5700,jpeg:files[k]==='video'?window.fixtureJpeg:null});
 Field.playDiscussion=(key,v)=>window.played=[key,v];
 Field.dropPhoto=k=>dropped.push(k);
 Field.saveFrame=(src,jpeg)=>{
   if(files[src]!=='photo'||!jpeg.startsWith('/9j/'))return '';
   const key='f'.repeat(36);
   files[key]='photo';return key;
 };
 Field.logout=()=>{};
 Field.social=(op,s,t)=>{
   const args=JSON.parse(s);ops.push([op,args]);
   let res={capabilities:{owner:me,clipsEnabled:!window.noClips},pair:mine,
       inbox:{items:[{peer:friend,profile:{nickname:'南枝',avatar:'bird-greattit'},body:'晚安',created:'2026-12-26T10:20:00Z'}]},
       friends:{items:[]},groups:{items:[]},thread:{items:[]},send:{id:'msg_'+'f'.repeat(32)},
       mediaInfo:{items:[{kind:'audio',path:'/api/v1/community/media-studio/messages/msg_'+'f'.repeat(32)+'/items/0/media',duration:3}]},
       account:mine,appearance:{...mine.profile,...args},upload:{id:args.key&&(files[args.key]==='photo'?args.key[0].repeat(64):'clip_'+args.key[0].repeat(32))},
       reply:{status:'pending'},preview:{id:'preview_'+'3'.repeat(32),display:{post:args}},replyLike:{liked:true,likes:3},mine:{items:[p]}}[op];
   if(op==='appearance')Object.assign(mine.profile,res);
   setTimeout(()=>receive('account'+t,JSON.stringify(op===window.failOp?{error:503}:{result:res})),20);
 };
 Field.query=(k,o,t)=>setTimeout(()=>receive('net'+t,JSON.stringify(k==='posts'?{items:[p,second]}:o?{...p,replyOffset:o,
   replies:[...p.replies,note(9,3,null,'较早的回复')],replyHasMore:false}:p)),10);
}
"""
def serve(route):
    url=route.request.url
    if '/staged/' in url or '/publications/' in url:
        path='common-kingfisher.jpg' if 'post_bb' in url else 'mandarin-water.jpg'
        route.fulfill(path=fixtures.assets/path,content_type='image/jpeg')
    else:
        fixtures.handler(route)

with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path=os.environ["CHROME"],args=['--no-sandbox'])
    for w,h,dark in [(393,852,False),(412,900,True),(320,568,False),(812,375,True)]:
        prefix=str(w)+'-'
        errors=[]
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,
                           locale='zh-CN',timezone_id='Asia/Shanghai',device_scale_factor=2 if w==393 else 1)
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.set_default_navigation_timeout(18000)
        p.set_default_timeout(3700)
        p.route('**/*',serve)
        p.add_init_script(fixtures.mock)
        p.goto("https://appassets.androidplatform.net/index.html")
        p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(sample)
        if dark:ev('patch({dark:true})')
        def tap(act):
            p.locator('[data-act="'+act+'"]').first.click()
        def wait(sel):
            p.wait_for_selector(sel)
        def capture(name):
            p.wait_for_timeout(230)
            assert ev('document.documentElement.scrollWidth<=innerWidth+1'),name
            p.screenshot(path=out/(prefix+name+'.png'))
        def crop_attachment(revert=False):
            before=ev("ops.filter(x=>x[0]==='upload').length")
            tap('so:inspect,0');tap('so:crop,0');wait('[data-frame=ok]:enabled')
            p.locator('[data-frame=shape1]').click()
            p.locator('[data-frame=rim1]').click()
            p.locator('[data-frame=ok]').click()
            wait('[data-act="so:revert,0"]')
            assert ev("$('.staged-original').src.endsWith('f'.repeat(36)+'.jpg')")
            fixtures.assert_uncropped(p, '.staged-original', .42)
            if revert:
                tap('so:revert,0')
                assert ev("!$('.staged-original').src.endsWith('f'.repeat(36)+'.jpg')&&dropped.includes('f'.repeat(36))")
            tap('close')
            assert ev("ops.filter(x=>x[0]==='upload').length")==before
        ev("go('chat',true)");tap("connect");wait('.feed-entry')
        tap('so:inbox');p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','A3B4C5D6E7F8');tap('so:pair')
        wait('.avatar-entry')
        assert not p.locator('.feed-entry').nth(1).locator('.plume,.rim').count()
        p.wait_for_selector('#toast',state='hidden',timeout=6000)
        capture('feed')
        tap('pc:turn')
        wait('.flip-target[aria-pressed=true]')
        assert ev("page==='chat'")
        tap('pc:turn')
        tap('post:0');wait('#replyText')
        assert not p.locator('text=pending-secret').count() and not p.locator('text=never-display').count()
        assert p.locator('.story .author small').inner_text()
        capture('front')
        assert ev(r'''()=>{let x=PhotoCards.caption({body:'正文\n\n── 摄影参数（作者填写） ──\n镜头：测试'});return x.body==='正文'&&x.manual.lens==='测试'}''')
        assert ev("!preview('https://untrusted.invalid/a.jpg') && !preview('/api/v1/community/portraits/abcd')")
        assert ev("Threads.approved({replies:[{status:'pending'}]}).length===0")
        assert ev("PhotoCards.caption({body:'普通文字'}).body==='普通文字'")
        if w==393:
            ev('''()=>{const b=document.querySelector(".flip-target");
                b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:30,clientY:50}));
                b.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:30,clientY:96}));
                b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));b.click();}''')
            assert p.get_attribute('.flip-target','aria-pressed')=='false'
            p.wait_for_timeout(290)
        a=p.locator('.plate').bounding_box()
        tap('pc:turn');p.wait_for_timeout(510)
        assert p.locator('.plate').bounding_box()==a
        assert p.get_attribute('.flip-target','aria-pressed')=='true'
        capture('reverse')
        assert ev('''()=>{const b=document.querySelector('.spec-back'),f=document.querySelector('.front-photo img');
           const s=getComputedStyle(b,'::before');return s.filter.includes("blur")&&s.backgroundImage.includes(f.src)
             &&getComputedStyle(f).objectFit==='contain'&&getComputedStyle(b,'::after').backgroundImage.includes('gradient')}''')

        assert '作者填写' in p.inner_text('.spec-scroll')
        ev("document.querySelector('.spec-scroll').scrollTop=999")
        capture('manual')
        tap('pc:turn');assert p.get_attribute('.flip-target','aria-pressed')=='false'
        tap('pc:zoom');tap('pc:scale');capture('zoom')
        tap('close');p.fill('#replyText','第一份草稿')
        tap('th:oldest')
        assert '林间寻羽' in p.locator('.limb .reply').first.inner_text()
        tap('th:expand,7')
        assert p.locator('.branch').count()==4
        assert ev("document.querySelector('#replyText').value==='第一份草稿'")
        tap('th:likes');tap('so:reply,6')
        p.fill('#replyText','我上周在同一片湖边也遇到过，分享一下。')
        tap('so:attach');tap('so:pick,photo');wait('.film img')
        if w==393:
            crop_attachment(True)
            assert '同一片湖边' in p.locator('#replyText').input_value()
        assert not ev("ops.some(x=>x[0]==='upload')")
        ev("document.querySelector('.discussion').scrollIntoView({block:'start'})")
        capture('chain')
        if w==393:
            p.focus('#replyText')
            ev("window.originalField=document.activeElement")
            previous=p.input_value('#replyText')
            p.fill('#replyText','湖边这几天还看见了好多绿头鸭。\n' * 16 + '打字中的最后一行')
            for h2 in [715,620,520,422,340,316,375,418,452,852]:
                p.set_viewport_size({'width':393,'height':h2});p.wait_for_timeout(72)
                assert ev("""()=>{const el=originalField,r=el.getBoundingClientRect();
                   return el===document.activeElement&&r.height<=96&&r.y>=0&&r.bottom<=innerHeight&&
                     el.selectionStart===el.value.length&&el.scrollHeight>el.clientHeight}"""),h2
                if h2==418:
                    ev("toast('已添加照片')");p.wait_for_timeout(100)
                    assert ev("$('#toast').getBoundingClientRect().bottom<$('.reply-dock').getBoundingClientRect().top")
                    capture('typing')
            p.fill('#replyText',previous);p.wait_for_timeout(80)
            assert ev("originalField.getBoundingClientRect().height<96")
            for width,height in [(393,416),(852,393),(393,852)]:
                p.set_viewport_size({'width':width,'height':height})
                p.wait_for_timeout(280)
                assert ev("document.documentElement.scrollWidth<=innerWidth+1")
                assert ev("""()=>['#replyText','.send-reply','[data-act="so:attach"]'].every(s=>{
                    const r=document.querySelector(s).getBoundingClientRect();
                    return r.y>=0&&r.bottom<=innerHeight+1&&r.x>=0&&r.right<=innerWidth+1&&r.height>=43;
                })""")
                assert p.input_value('#replyText').startswith('我上周')
                assert p.locator('.film img').count()==1
                if height==416:capture('reduced-height')
        tap('so:reply')
        assert p.input_value('#replyText')=='第一份草稿'
        tap('so:reply,6')
        assert p.input_value('#replyText').startswith('我上周') and p.locator('.film img').count()==1
        ev("window.failOp='upload'")
        tap('so:submit,6');tap('so:uploadReply')
        wait('#replyText:not(:disabled)')
        assert p.input_value('#replyText') and not ev("ops.some(x=>x[0]==='reply')")
        ev("window.failOp='reply'")
        tap('so:submit,6');tap('so:uploadReply')
        wait('#replyText:not(:disabled)')
        ev("window.failOp=''")
        tap('so:submit,6');tap('so:uploadReply')
        p.wait_for_selector('.responding',state='detached')
        assert ev("""()=>{const data=ops.filter(x=>x[0]==='reply').map(x=>x[1]);return data.length===2&&data[0].reference===data[1].reference&&data[0].parentId===example.replies[6].id&&data[0].media.length===1&&dropped.filter(k=>k!=='f'.repeat(36)).length===1&&dropped.includes('1'.repeat(36))}""")
        p.fill('#replyText','');tap('so:attach');tap('so:pick,photo');wait('.film img')
        tap('so:submit,');tap('so:uploadReply')
        p.wait_for_selector('.film img',state='detached')
        assert ev("ops[ops.length-1][1].body===''")
        ev("Field.stageLocal=()=>{};Field.speech=()=>{};window.denyCapture=true")
        tap('so:attach');wait('[data-act="so:take,audio"]');capture('capture')
        assert ev("""()=>{
            const items=[...document.querySelectorAll(".media-grid button")].map(b=>b.getBoundingClientRect());
            return items.length===6&&items.every(r=>r.height>=44&&r.width>=44&&r.left>=0&&r.right<=innerWidth)
              &&items.slice(0,3).every((r,i)=>Math.abs(r.x-items[i+3].x)<1);
        }""")
        tap("so:take,audio")
        assert ev("captured==='audio'&&!document.querySelector('.film .play-clip')")
        ev("window.denyCapture=false;window.cancelCapture=true")
        tap('so:attach');tap('so:take,photo')
        assert ev("captured==='photo'&&!document.querySelector('.film img')")
        ev("window.cancelCapture=false")
        if w in (393,412):
            ev("window.noClips=true");tap('so:attach');wait('text=当前服务未开启音视频')
            assert not p.locator('[data-act="so:pick,video"]').count()
            tap('close');ev("window.noClips=false")
            tap('so:attach');wait('[data-act="so:pick,video"]');capture('options')
            ev("window.fixtureJpeg='"+__import__('base64').b64encode((fixtures.assets/'summer-palace.jpg').read_bytes()).decode()+"'")
            tap('so:take,audio');wait('.film .play-clip')
            tap('so:attach');tap('so:take,video')
            p.locator('.film .play-clip').nth(1).wait_for()
            tap('so:attach');tap('so:pick,photo');wait('.film img')
            assert p.locator('.film .with-frame img').count()==1
            assert p.locator('.film .play-clip').first.inner_text()=='4.4 秒'
            capture('mixed')
            tap('so:inspect,0');tap('so:inspect,0,1');tap('close')
            assert p.locator('.film .play-clip').first.inner_text()=='5.7 秒'
            p.locator('.film .play-clip').first.click()
            assert ev("played[1]===true")

            tap('so:submit,');tap('so:uploadReply')
            p.wait_for_selector('.film img',state='detached')
            assert ev("ops[ops.length-1][1].clips.length===2 && ops[ops.length-1][1].clip_consent && ops[ops.length-1][1].media.length===1")
            ev("example.clips=[{kind:'audio',duration:6,path:'/api/v1/community/media-studio/posts/'+example.id+'/items/0/media'}]")
            tap('reload');wait('.story .play-clip');p.locator('.story .play-clip').click()
            assert ev("played[0]===example.clips[0].path && !played[1]")
        ev("example.replyHasMore=true;example.pinnedReply=example.replies[1];example.pinnedReply.pinned=true")
        tap('reload');wait('.limb em')
        assert p.locator('.limb').first.locator('text=置顶').count()==1
        tap('th:more');wait('text=较早的回复')
        assert ev('Threads.approved(network[netPage]).length===9')
        tap('back');tap('so:account');tap('so:appearance');tap('so:portrait,7');tap('so:rim,2')
        capture('faces');tap('so:saveFace');wait('.avatar-entry img[src="avatar-bird-robin.jpg"]')
        assert p.locator('.feed-entry').first.locator('.rim[src="frame-egret.png"]').count()==1
        if w==393:
            ev("SocialUI.fromNote('message','岸边手记','雁群从头顶飞过。')")
            wait('.room-row');capture('note-room');tap('so:room,0');wait('#compose')
            assert p.input_value('#compose')=='岸边手记\n雁群从头顶飞过。'
            assert ev("!ops.some(x=>x[0]==='send')")
            tap('back');tap('back')
            ev("SocialUI.fromNote('message','另一篇','保留原草稿')")
            wait('.room-row');tap('so:room,0')
            assert ev("page==='inbox'")
            tap('back');tap('so:inbox');wait('.room-row');tap('so:room,0');wait('#compose')
            assert p.input_value('#compose').startswith('岸边手记')
            tap('so:attach');tap('so:pick,photo');wait('.film img')
            p.fill('#compose','留一张照片')
            ev("toast('已添加照片')");p.wait_for_timeout(100)
            assert ev("$('#toast').getBoundingClientRect().bottom<$('.send-box').getBoundingClientRect().top")
            crop_attachment()
            assert p.locator('#compose').input_value()=='留一张照片'
            tap('so:remove,0')
            tap('so:attach');tap('so:take,audio');wait('.film .play-clip')
            p.fill('#compose','听听这段鸟鸣')
            ev('window.streamBefore=$(".stream")')
            tap('look:chat');tap('look:chat,2');tap('look:apply')
            assert ev('data.walls[SocialUI.wallpaperKey()].chat===2&&$(".stream")===streamBefore&&$("#compose").value==="听听这段鸟鸣"&&!!$(".film .play-clip")')
            capture('wallpaper')
            tap('look:chat');tap('look:inherit');tap('look:apply')
            capture('message');tap('so:send');tap('so:deliver');wait('#line-0')
            assert ev("ops.some(x=>x[0]==='send'&&x[1].items[0].kind==='audio')")
            tap('so:media,0');wait('.sheet .play-clip');p.locator('.sheet .play-clip').click()
            assert ev("played[0].includes('messages/msg_')")
            tap('close');tap('back');tap('back')
        tap('user');wait('.linked-profile');capture('user')
        tap('chat')
        ev("SocialUI.fromNote('post','岸边手记','雨后天晴。')")
        assert p.input_value('#discussionText')=='雨后天晴。'
        tap('back')
        ev("SocialUI.fromNote('post','不该覆盖','另一篇笔记')")
        assert ev("page==='chat'")
        tap('so:compose');assert p.input_value('#discussionTitle')=='岸边手记'
        p.fill('#discussionTitle','')
        p.fill('#discussionText','湖边的新朋友')
        tap('so:attach');tap('so:pick,photo');wait('.film img');tap('so:byline');tap('so:specs,0')
        p.fill('#spec-device','OM-1');p.fill('#spec-exposure','1/1250 s');p.fill('#spec-iso','640')
        capture('settings');tap('so:saveSpecs,0');capture('compose')
        if w==393:
            crop_attachment()
            tap('so:inspect,0');capture('framed');tap('close')
        tap('so:preview');wait('.preview-post')
        assert 'OM-1' in p.inner_text('.preview-post')
        assert ev("ops[ops.length-1][1].manual[0].iso==='640' && ops[ops.length-1][1].media.length===1&&!ops[ops.length-1][1].anonymous")
        tap('close')
        if w==393:
            tap('so:attach');tap('so:pick,photo');wait('[data-act="so:specs,1"]')
            tap('so:specs,1');p.fill('#spec-device','X-T5');tap('so:saveSpecs,1')
            tap('so:inspect,1');tap('so:inspect,1,-1');capture('reorder')
            tap('close');tap('so:preview');wait('.preview-post')
            assert ev("ops[ops.length-1][1].manual.map(c=>c.device).join(',')==='X-T5,OM-1'")
            tap('close');tap('so:inspect,0');tap('so:inspect,0,1');tap('close')
            tap('so:preview');wait('.preview-post')
            assert ev("ops[ops.length-1][1].manual.map(c=>c.device).join(',')==='OM-1,X-T5'")
            tap('close');tap('so:remove,0');tap('so:preview');wait('.preview-post')
            assert ev("ops[ops.length-1][1].manual.length===1&&ops[ops.length-1][1].manual[0].device==='X-T5'")
            tap('close')
        if w==393:
            before=p.input_value('#discussionText')
            tap('so:attach');tap('so:pick,photo');wait('[data-act="so:specs,1"]')
            ev("""()=>{Field.draftInventory=()=>JSON.stringify({[pick.toString(16).repeat(36)]:1234567});go('storage')}""")
            tap('shelf:forum');capture('repair')
            assert ev('SocialUI.inspectDrafts().missing===1')
            tap('shelf:askPrune');tap('shelf:prune')
            assert ev('SocialUI.inspectDrafts().missing===0&&SocialUI.inspectDrafts().bytes===1234567')
            tap('close');tap('back');wait('#discussionText')
            assert p.input_value('#discussionText')==before
        tap('back');tap('so:account');tap('so:logout')
        assert ev("!(localStorage.data||'').includes('湖边的新朋友')&&!SocialUI.own()")
        assert not errors,errors
        print(w,'passed',flush=True)
        p.close()
    browser.close()
