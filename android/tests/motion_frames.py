"""Scrubbable samples of the bundled UI. These measure geometry, not device FPS."""
import json
import os
from playwright.sync_api import sync_playwright
import media_geometry as media
import navigation_motion as travel
import sighting_motion as sightings
from fixtures import assets, mock

out = assets.parent / 'motion-frames'
out.mkdir(exist_ok=True)
scenes = []


def record(page, name, label, action, duration, measure):
    # The browser clock advances the real requestAnimationFrame callbacks for
    # scrolling. Web Animations use the compositor timeline and need a seek.
    page.screenshot(path=out / f'{name}-0.png')
    page.evaluate("""()=>{
        window.captured=new Map();
        window.seekFrame=t=>{
            for (const a of document.getAnimations()) {
                if (!captured.has(a)) {a.pause();captured.set(a,t)}
                a.currentTime=t-captured.get(a);
            }
        };
    }""")
    page.evaluate("()=>{" + action + ";seekFrame(0)}")
    if name == "rail":
        page.clock.run_for(16)  # A new rail is laid out on the first frame.
    trace = []
    for i in range(duration // 32 + 1):
        if i:
            page.clock.run_for(32)
        page.evaluate('seekFrame', 32*i)
        trace.append(page.evaluate(measure))
        page.screenshot(path=out / f'{name}-{i+1}.png')
    page.evaluate("""()=>{for(const a of captured.keys()){
        if (Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
        else a.play();
    }captured.clear()}""")
    page.clock.run_for(640)
    scenes.append([name, label, len(trace)+1, 32])
    print(name, trace)
    return trace


def start(browser, serve):
    page = browser.new_page(viewport={'width':360, 'height':760}, device_scale_factor=1.5,
                            locale='zh-CN', is_mobile=True, has_touch=True)
    page.route('**/*', serve)
    page.add_init_script(mock)
    page.set_default_timeout(9500)
    page.goto('https://appassets.androidplatform.net/index.html')
    page.wait_for_selector('.hero')
    return page


def freeze(page):
    page.wait_for_timeout(500)
    page.evaluate('()=>document.fonts.ready')
    page.clock.install(time='2026-12-28T00:00:00Z')
    page.clock.pause_at('2026-12-28T00:00:02Z')


def wait_for(p, expression):
    for _ in range(80):
        if p.evaluate(expression):
            return
        p.wait_for_timeout(60)
    raise AssertionError(expression)


def field(browser):
    p = start(browser, sightings.serve)
    p.evaluate(sightings.setup)
    for key in ('tiles','enable'):
        p.locator(f'[data-act="geo:{key}"]:visible').first.tap()
    wait_for(p, "!!(last('records')&&last('cells')&&last('viewport'))")
    p.evaluate(sightings.populate)
    freeze(p)
    ys = record(p,'drawer','从鸟讯展开观察列表',"Atlas.act('expand')",256,
                "Math.round(document.querySelector('.atlas-dock').getBoundingClientRect().top)")
    assert ys[0] > ys[-1]+40 and len(set(ys)) > 4,ys
    dy = record(p,'row','定位到第三条观察',"Atlas.act('focus,2')",320,
        "[Math.round(topDiff()),Math.round(document.querySelector('.atlas-dock').getBoundingClientRect().top)]")
    assert all(top==ys[-1] for _,top in dy),dy
    dy = [d for d,_ in dy]
    assert dy[-1] <= 1 and dy[0] > 100 and 0 < dy[3] < dy[0]*.5 and dy == sorted(dy,reverse=True),dy
    p.close()


def forum(browser):
    p = start(browser, media.serve)
    p.evaluate(travel.setup)
    p.evaluate("online=true;network.posts={items:[]};go('chat',true)")
    p.wait_for_selector('[data-track=forum] .rail')
    freeze(p)
    widths = record(p,'rail','讨论分栏切换',"act('so:bookmarks')",416,'Math.round(boxes()[2])')
    assert max(widths) > widths[0]+10 and abs(widths[0]-widths[-1]) <= 2,widths
    p.close()

    p = start(browser, media.serve)
    p.evaluate(media.sample)
    p.evaluate(media.setup)
    p.evaluate('showFeed(4)')
    p.locator('[data-act="attachment:0,1"]').first.tap()
    p.wait_for_selector('.album-strip')
    wait_for(p, 'strip().index===1')
    freeze(p)
    widths = record(p,'photo','查看原比例照片的拍摄参数',
        "window.turn=strip().children[1].querySelector('.flip-target');turn.click()",480,
        "Math.round(turn.querySelector('.pivot').getBoundingClientRect().width)")
    assert widths[0] == widths[-1] and min(widths) < widths[0]*.4,widths
    p.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        field(browser)
        forum(browser)
        browser.close()
    (out/'index.json').write_text(json.dumps(scenes,ensure_ascii=False))
