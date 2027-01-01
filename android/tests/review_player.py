"""Exercise a generated review in Chromium. Pass the self-contained HTML as argv[1]."""
from pathlib import Path
import os
import sys
from playwright.sync_api import expect, sync_playwright


def check(page, width, height, out):
    page.set_viewport_size(dict(width=width, height=height))
    page.click('#pages')
    page.select_option('#group', '小程序入口')
    assert page.locator('#grid button').count() == 41
    if width == 320 and page.evaluate("groups.get('鸟讯定位对照')[0][1].endsWith('0.5.21')"):
        page.select_option('#group', '鸟讯定位对照')
        page.locator('#grid button').first.click()
        page.click('#opposite')
        assert '0.5.22' in page.locator('#focusTitle').inner_text()
        page.click('#opposite')
        assert '0.5.21' in page.locator('#focusTitle').inner_text()
        box = page.locator('#large').bounding_box()
        page.mouse.move(box['x'] + box['width'] * .8, box['y'] + box['height'] / 2)
        page.mouse.down()
        page.mouse.move(box['x'] + box['width'] * .2, box['y'] + box['height'] / 2, steps=4)
        page.mouse.up()
        assert '0.5.22' in page.locator('#focusTitle').inner_text()
        page.keyboard.press('Escape')
    page.select_option('#group', '361x644 · 浅色')
    page.locator('#grid button').first.click()
    page.keyboard.press('ArrowRight')
    assert page.locator('#large').get_attribute('alt') == '手帐'
    page.keyboard.press('Escape')
    assert not page.locator('#focus').is_visible()
    for tab in ('pages', 'demo', 'versions', 'motion'):
        page.click('#' + tab)
        if tab == 'demo':
            page.click('#next')
            page.locator('#action').evaluate('img => img.decode()')
        if tab == 'versions':
            page.select_option('#page', 'journal/reader')
            page.click('#wipe')
            page.locator('#current').evaluate('img => img.decode()')
            page.click('#wipe')
        if tab == 'motion':
            page.select_option('#speed', '1')
            for name, label, count, _ in page.evaluate('s.scenes'):
                page.select_option('#scene', name)
                assert page.locator('#seek').input_value() == '0'
                page.click('#play')
                expect(page.locator('#stepNext')).to_be_disabled(timeout=15000)
                expect(page.locator('#play')).to_have_text('播放')
                page.locator('#still').evaluate('img => img.decode()')
                assert page.locator('#still').get_attribute('alt') == label
                assert int(page.locator('#seek').input_value()) == count - 1
                page.keyboard.press('ArrowLeft')
                page.click('#stepBack')
                assert int(page.locator('#seek').input_value()) == count - 3
                if width <= 812:
                    for selector in ('#still', '#seek', '#play'):
                        r = page.locator(selector).bounding_box()
                        assert r['y'] >= -1 and r['y'] + r['height'] <= height + 1, (width, name, selector, r)
                if name == 'row':
                    page.screenshot(path=out / f'row-{width}.png')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (width, tab)
        page.screenshot(path=out / f'{tab}-{width}.png')
    print(width, height, 'route picker, zoom, keyboard, map, compare, playback and step passed')


def main(file):
    out = Path('.build/review-player')
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox', '--disable-gpu'])
        page = browser.new_page(locale='zh-CN', offline=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(15000)
        page.goto(file.resolve().as_uri())
        assert page.locator('#group').input_value() == '0.5.22 新增'
        assert page.locator('#grid button').count() == 22
        if page.evaluate("groups.has('安卓 9 实装 · 联调与交付')"):
            page.select_option('#group','安卓 9 实装 · 联调与交付')
            assert page.locator('#grid button').count() == 22
        if page.evaluate("groups.has('地图与图鉴 · 两版切换')"):
            page.select_option('#group','地图与图鉴 · 两版切换')
            pairs=page.locator('#grid button')
            assert pairs.count()%2==0
            for i in range(0,pairs.count(),2):
                pairs.nth(i).click()
                assert page.locator('#focusTitle').inner_text().endswith('0.5.21')
                page.click('#opposite')
                assert page.locator('#focusTitle').inner_text().endswith('0.5.22')
                page.keyboard.press('Escape')
        page.select_option('#group','操作引导 · 393')
        assert page.locator('#grid button').count() == 57
        page.select_option('#group', '全部界面')
        assert page.locator('#grid button').count() == 41
        assert page.evaluate('Object.keys(s.routes).length === 42 && Object.values(s.keys).every(i=>!!s.images[i])')
        print(page.evaluate('[Object.keys(s.keys).length, s.images.length]'), 'captures and unique images')
        page.evaluate("""async()=>{
          for (const item of s.images) {
            const img = new Image();
            img.src='data:image/webp;base64,'+item;
            await img.decode();
            img.removeAttribute('src');
          }
        }""")
        for width, height in ((1320, 980), (361, 644), (320, 568), (812, 375)):
            check(page, width, height, out)
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    main(Path(sys.argv[1]))
