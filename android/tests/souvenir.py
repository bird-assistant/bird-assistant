"""0.5.32 UI and state regression. Synthetic records, images, account and native events."""
import os,base64
from playwright.sync_api import sync_playwright
from fixtures import handler, mock, assets
from field_samples import seed, account
out=assets.parent/'souvenir'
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
    ev("go('user',true)");tap('so:account');tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM');tap('so:pair')
    p.wait_for_function('()=>SocialUI.own()')
    ev("d=>patch({dark:d})",dark)
    ev("""()=>{
      window.stage=[];
      Field.postShelf=()=>{};
      Field.stageCard=(owner,jpeg)=>{
       if(!jpeg.startsWith('/9j/')||owner!==SocialUI.memberId())return '';
       stage.push(jpeg.length);
       return 'a'.repeat(35)+stage.length;
      };
      closeSheet();go('composePost',true);
    }""")
    p.fill('#discussionTitle','原来的草稿')
    p.fill('#discussionText','完整保留旧内容')
    tap('so:keepCopy');p.wait_for_selector('.save-copy');tap('close')
    ev("go('user',true)");tap('rail:ride');tap('rail:print');p.wait_for_selector('#rail-post')
    assert ev("stage.length===0")
    jpeg=ev("$('.rail-print img').src.split(',')[1]")
    p.route("**/staged/**",lambda r:r.fulfill(body=base64.b64decode(jpeg),content_type='image/jpeg'))
    p.click('#rail-post')
    assert ev("page==='composePost'&&$('#discussionTitle').value==='我的清溪号纪念票'&&stage.length===1")
    shot('compose')
    tap('so:drafts')
    tap('so:resumeDraft,1')
    assert p.input_value('#discussionText')=='完整保留旧内容'
    ev("""()=>{go('user',true);window.real=SocialUI.call;
      SocialUI.call=async()=>({level:3,xp:528,levelName:'记录者',featured:[],catalog:[{earned:true,name:'初次相遇',description:'完成第一次观鸟记录'}]});
      AccountDesk.act('badges',{},true)}""")
    p.click('[data-badge="0"]');p.click('#badgePost')
    assert ev("page==='composePost'&&$('#discussionTitle').value.includes('初次相遇')&&stage.length===2")
    assert ev("!logOps.some(([op])=>['upload','publish','preview'].includes(op))")
    ev("""()=>{
      window.book={owned:true,title:'清溪小记',id:'book_'+'c'.repeat(32),sha256:'d'.repeat(64),ownerName:'小鸟',pages:4,available:true,publication:{status:'approved'}};
      window.posts=[];
      SocialUI.call=async(op,q)=>{
       posts.push([op,q]);
       if(op==='publish')throw 504;
       if(op==='preview')return {id:'preview_'+'a'.repeat(32)};
       return real(op,q);
      };
      go('user',true);OnlineBooks.manage(book)
    }""")
    tap('netbook:post')
    p.fill('#book-body','很久以前的水鸟')
    tap('netbook:keep')
    assert ev("!posts.length&&data.bookIntroductions.length===1")
    p.fill('#book-subject','重写标题');p.fill('#book-body','编辑中的介绍');tap('netbook:preview')
    tap('netbook:post')
    assert p.input_value('#book-subject')=='重写标题' and p.input_value('#book-body')=='编辑中的介绍'
    tap('netbook:restore');p.click('#intro-confirm')
    assert p.input_value('#book-body')=='很久以前的水鸟'
    shot('introduction')
    tap('netbook:preview');tap('netbook:publish')
    assert ev("$('.intro-publish').textContent.includes('核对')&&posts.length===3")
    ev("OnlineBooks.reset();OnlineBooks.manage({...book,sha256:'0'.repeat(64)})");tap('netbook:post')
    assert not p.input_value('#book-body')
    ev("OnlineBooks.manage(book)");tap('netbook:post')
    assert p.input_value('#book-body')=='很久以前的水鸟'
    tap('netbook:forget');p.click('#intro-confirm')
    assert ev("!data.bookIntroductions.length")
    assert not errors,errors
    print(w,'card drafts, existing text, approved book versions and unknown submission outcome passed',flush=True)
    p.close()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:check(b,*size)
    b.close()
