"""Check launch, retry, cancellation and daily rollover with controlled Android events."""

import os
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

out = assets.parent / "sessions"
out.mkdir(exist_ok=True)
bridge = """
window.sessions = {saved:true, requests:[], stopped:0};
Field.savedLogin = ()=>sessions.saved;
Field.permission = active=>{window.permission=active;if(!active)sessions.saved=false};
Field.logout = ()=>{sessions.saved=false;sessions.stopped++};
Field.social = (op,json,ticket)=>sessions.requests.push({op,ticket});
window.result = (index,seconds=86400,code=0)=>{
 const message=code?{error:code}:{result:{id:'bird_'+'a'.repeat(32),profile:{nickname:'湖畔'},
     remembered:true,renewable:true,sessionSeconds:seconds}};
 receive('account'+sessions.requests[index].ticket,JSON.stringify(message));
}
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-gpu"]
    )
    for w, h in [(320, 568), (393, 852), (812, 375)]:
        page = browser.new_page(
            viewport={"width": w, "height": h},
            is_mobile=True,
            has_touch=True,
            locale="zh-CN",
        )
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", handler)
        page.add_init_script(mock + bridge)
        page.set_default_timeout(7000)
        ev = page.evaluate

        def boot():
            page.goto("https://appassets.androidplatform.net/index.html", timeout=30000)
            page.wait_for_selector(".hero")
            assert ev(
                "sessions.requests[0].op==='resume'&&window.permission&&!SocialUI.own()"
            )

        boot()
        ev("result(0,0,503)")
        ev("act('user');act('so:account')")
        page.wait_for_selector('[data-act="so:retryLogin"]')
        assert ev("sessions.saved&&!sessions.stopped&&!SocialUI.own()")
        page.wait_for_timeout(280)
        page.screenshot(path=out / f"{w}-retry.png")
        ev("act('so:retryLogin');result(1)")
        page.wait_for_selector('[data-act="so:logout"]')
        assert ev("SocialUI.own()&&page==='user'&&sessions.requests.length===2")
        ev("act('so:logout')")
        assert ev("!SocialUI.own()&&!sessions.saved&&sessions.stopped===1")
        boot()
        ev("act('user');act('so:account');act('so:switchLogin');result(0)")
        assert ev("!SocialUI.own()&&!sessions.saved&&!!$('#loginID')")
        boot()
        ev("stopNetwork();result(0)")
        assert ev("!SocialUI.own()&&!sessions.saved&&!online&&!window.permission")
        boot()
        ev("result(0,0,401)")
        assert ev("!SocialUI.own()&&!sessions.saved&&sessions.stopped===1")
        boot()
        ev("result(0,86400)")
        assert ev("page==='home'&&SocialUI.own()&&!overlay.firstChild")
        ev("""()=>{
         const before=Date.now();
         Date.now=()=>before+86500*1000;
         document.dispatchEvent(new Event('visibilitychange'));
         window.dispatchEvent(new Event('online'));
         window.reads=0;Field.query=()=>window.reads++;fetchPublic('posts');
         window.one=SocialUI.call('account').catch(()=>{});
         window.two=SocialUI.call('account').catch(()=>{});
        }""")
        assert ev("reads===0&&sessions.requests.length===2&&sessions.requests[1].op==='renew'")
        ev("result(1)")
        assert ev("reads===1&&sessions.requests.length===4")
        assert ev(
            "sessions.requests.slice(2).every(q=>q.op==='account')&&SocialUI.own()"
        )
        ev("result(2);result(3);act('user');act('so:account')")
        page.wait_for_selector('[data-act="so:logout"]')
        page.wait_for_timeout(255)
        page.screenshot(path=out / f"{w}-restored.png")
        assert ev(
            "!JSON.stringify(data).includes('bird_')&&!localStorage.getItem('accessToken')"
        )
        assert not errors, errors
        page.close()
        print(
            w,
            "startup, connectivity retry, account switch, expiry, logout and coordinated renewal passed",
        )
    browser.close()
