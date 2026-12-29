"""Check account modes and cancellation with an isolated Android bridge."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out=assets.parent/'signin'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False)]:
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.route('**/*',handler)
        p.set_default_timeout(4500)
        p.add_init_script(mock)
        p.goto('https://appassets.androidplatform.net/index.html',timeout=30000)
        p.wait_for_selector('.hero')
        ev=p.evaluate
        if dark:ev('patch({dark:true});render()')
        ev("""()=>{
         window.logins=[];window.granted=0;window.revoked=0;
         Field.permission=v=>{if(v)granted++};Field.logout=()=>revoked++;
         Field.social=(op,s,id)=>{
          const args=JSON.parse(s);
          if(!['login','adopt','register','pair'].includes(op))return;
          logins.push([op,Object.keys(args).sort()]);
          const result={id:'bird_'+'a'.repeat(32),profile:{nickname:'苇间',avatar:'bird-egret'},sessionSeconds:86400};
          const error=args.account==='wrong'?401:args.username==='taken'?409:0;
          setTimeout(()=>receive('account'+id,JSON.stringify(error?{error}:{result})),args.account==='slow'?500:15);
         };
        }""")
        def tap(key): p.locator('[data-act="'+key+'"]').first.click()
        def shot(name):
            p.wait_for_timeout(255)
            p.screenshot(path=out/f'{w}-{name}.png')
            assert ev("document.documentElement.scrollWidth<=innerWidth&&$('.sheet').scrollWidth<=$('.sheet').clientWidth")
        tap('user');tap('so:account');shot('login')
        tap('so:keepLogin')
        assert ev("$('.keep-login').getAttribute('aria-checked')==='false'")
        tap('so:auth,register')
        assert ev("$('.keep-login').getAttribute('aria-checked')==='false'")
        tap('so:keepLogin');tap('so:auth,pair');shot('code')
        assert ev("$('.code-help').textContent.includes('连接安卓并允许私人同步')&&!$('.keep-login')")
        assert ev('!online&&!granted')
        tap('so:auth,register');shot('register')
        p.fill('#loginID','xy')
        tap('so:pair')
        assert ev('logins.length===0&&!online')
        p.fill('#loginID','test_31');p.fill('#loginEmail','bird@example.org')
        p.fill('#loginPass','Test.Pass123')
        tap('so:reveal')
        assert ev("$('#loginPass').type==='text'")
        tap('so:auth,adopt')
        assert ev("$('#loginPass').type==='password' && $('#loginID').value==='test_31'")
        p.fill('#pairCode','ABCD EFGH JKLM')
        tap('so:pair');p.wait_for_selector('.linked-profile')
        assert ev("logins[0][0]==='adopt'&&logins[0][1].join()==='code,email,password,remember,username'&&granted===1")
        tap('so:account');tap('so:logout');tap('user');tap('so:account')
        p.fill('#loginID','wrong');p.fill('#loginPass','Test.Pass123');p.press('#loginPass','Enter')
        p.get_by_text('账号或密码错误。').wait_for()
        assert ev("$('#loginPass').value===''&&!SocialUI.own()")
        p.fill('#loginID','slow');p.fill('#loginPass','Test.Pass123')
        ev("act('so:pair');act('so:pair');back()")
        p.wait_for_timeout(555)
        assert ev("!SocialUI.own()&&revoked===2&&logins.length===3")
        tap('so:account')
        p.fill('#loginID','bird@example.org');p.fill('#loginPass','Test.Pass123')
        tap('so:pair');p.wait_for_selector('.linked-profile')
        assert ev("SocialUI.own()&&logins[3][0]==='login'&&logins[3][1].join()==='account,password,remember'")
        tap('so:account');tap('so:logout');tap('user');tap('so:account')
        tap('so:auth,register')
        p.fill('#loginID','taken');p.fill('#loginPass','Test.Pass123')
        tap('so:pair')
        p.get_by_text('用户名、邮箱或鸟友号已绑定，请直接登录。').wait_for()
        p.fill('#loginID','forest_3');p.fill('#loginPass','Test.Pass123')
        tap('so:pair');p.wait_for_selector('.linked-profile')
        assert ev("logins[5][0]==='register'&&logins[5][1].join()==='password,remember,username'&&![JSON.stringify(localStorage),JSON.stringify(data)].some(value=>value.includes('Test.Pass123'))")
        assert not errors,errors
        p.close()
        print(w,'login, registration, link, validation, late-result rejection and logout passed')
    browser.close()
