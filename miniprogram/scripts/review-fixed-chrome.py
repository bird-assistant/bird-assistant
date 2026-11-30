"""Check fixed control/header budgets across source projections, including pending carousel previews."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directories', nargs='+', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--browser', default='/tmp/chromium')
    parser.add_argument('--theme', choices=['light', 'dark'], default='light')
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    queue = asyncio.Queue()
    for directory in args.directories:
        for path in directory.resolve().glob('*.html'):
            queue.put_nowait(path)
    failures, windows, states, count = [], set(), set(), 0
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.browser, args=['--no-sandbox', '--allow-file-access-from-files'])

        async def worker():
            nonlocal count
            page = await browser.new_page(reduced_motion='reduce', color_scheme=args.theme)
            used=0
            try:
                while not queue.empty():
                    if used and used%32==0:
                        await page.close()
                        page=await browser.new_page(reduced_motion='reduce',color_scheme=args.theme)
                    used+=1
                    path = queue.get_nowait()
                    # The projection's viewport is also encoded in its filename.
                    width, height = path.stem.rsplit('-', 1)[-1].split('x')
                    await page.set_viewport_size({'width': int(width), 'height': int(height)})
                    await page.goto(path.as_uri())
                    await page.evaluate('document.fonts.ready')
                    result = await page.evaluate('''()=>{
                      const selectors=['.header','.library-side','.forum-topbar','.inbox-toolbar','.chat-heading','.thread-index-heading','.inspector-tabs','.editor-top'];
                      const inScrollableContent=e=>{for(let p=e.parentElement;p;p=p.parentElement)if(/auto|scroll/.test(getComputedStyle(p).overflowY))return true;return false};
                      const chrome=selectors.flatMap(selector=>[...document.querySelectorAll(selector)].map(e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return {selector,top:b.top,bottom:b.bottom,width:b.width,height:b.height,scroll:e.scrollHeight,client:e.clientHeight,overflow:s.overflowY,inScrollableContent:inScrollableContent(e)}})).filter(e=>e.height>0&&e.width>0);
                      const covers=[...document.querySelectorAll('.deck-item')].map(e=>({width:e.offsetWidth,height:e.offsetHeight}));
                      const pending=[...document.querySelectorAll('.deck-fallback')].every(e=>{const b=e.getBoundingClientRect(),content=e.querySelector('.deck-fallback-page,.deck-placeholder'),c=content?.getBoundingClientRect();return b.height>0&&b.width>0&&!!c&&c.width>=b.width-.9&&c.height>=b.height-.9});
                      return {chrome,covers,pending,overflow:document.documentElement.scrollWidth,unresolved:document.body.innerText.includes('{{')};
                    }''')
                    errors = []
                    for item in result['chrome']:
                        if item['selector'] in ['.header', '.library-side'] and item['overflow'] in ['auto', 'scroll']:
                            errors.append(item['selector'] + ' is vertically scrollable')
                        if item['scroll'] > item['client'] + 1:
                            errors.append(item['selector'] + ' exceeds its own vertical budget')
                        if not item['inScrollableContent'] and (item['top'] < -1 or item['bottom'] > int(height) + 1):
                            errors.append(item['selector'] + ' outside available height')
                    covers = result['covers']
                    if covers and any(abs(c['width'] - covers[0]['width']) > 1 or abs(c['height'] - covers[0]['height']) > 1 for c in covers):
                        errors.append('carousel covers have different frame sizes')
                    if covers and covers[0]['height'] and abs(covers[0]['width'] / covers[0]['height'] - .75) > .025:
                        errors.append('carousel is not uniform 3:4')
                    if not result['pending']:
                        errors.append('pending preview has no visible cover')
                    if result['overflow'] > int(width) + 1:
                        errors.append('horizontal overflow')
                    if result['unresolved']:
                        errors.append('unresolved expression')
                    if errors:
                        failures.append({'file': str(path), 'errors': errors, 'chrome': result['chrome']})
                    states.add(path.stem.split('-', 1)[0])
                    windows.add((int(width), int(height)))
                    count += 1
                    if count % 300 == 0:
                        print(json.dumps({'checked': count, 'failures': len(failures)}), flush=True)
            finally:
                await page.close()

        await asyncio.gather(*(worker() for _ in range(args.workers)))
        await browser.close()
    report = {'scope': 'Source WXML/WXSS projection; geometry/overflow and visible pending covers, not native phone or FPS acceptance.',
              'theme': args.theme, 'cases': count, 'states': sorted(states), 'distinctWindowSizes': len(windows), 'failures': failures}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'cases': count, 'states': len(states), 'failures': len(failures), 'output': str(args.output)}))
    if failures:
        raise SystemExit(1)


if __name__ == '__main__':
    asyncio.run(main())
