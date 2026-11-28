"""Review the actual map WXML/WXSS projection. Native map gestures are not emulated."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser', default='/usr/bin/chromium')
    parser.add_argument('--baseline', action='store_true')
    args = parser.parse_args()
    root = Path(args.directory).resolve()
    results, failures = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=args.browser, args=['--no-sandbox', '--allow-file-access-from-files'])
        page = await browser.new_page(reduced_motion='reduce')
        for file in sorted(root.glob('mapB*.html')):
            kind, size = file.stem.rsplit('-', 1)
            w, h = map(int, size.split('x'))
            await page.set_viewport_size({'width':w, 'height':h})
            await page.goto(file.as_uri())
            await page.evaluate('document.fonts.ready')
            metrics = await page.evaluate('''() => {
              const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
              const one=s=>{const e=document.querySelector(s);return e?rect(e):null};
              return {overflow:document.documentElement.scrollWidth,field:one('.field'),native:one('.native'),toolbar:one('.map-toolbar'),dock:one('.map-dock'),drawer:one('.record-sheet'),heading:one('.sheet-header'),search:one('.search-results'),tab:one('.tab-shell'),input:one('.bird-input'),actions:[...document.querySelectorAll('.map-actions .map-action')].map(rect),close:[...document.querySelectorAll('.choice-close,.sheet-close,.results-close')].map(rect),panel:one('.choice-panel'),filters:[...document.querySelectorAll('.filter-control,.source-filter')].map(rect)};
            }''')
            results.append({'kind':kind,'window':[w,h],**metrics})
            def fail(reason): failures.append({'kind':kind,'window':[w,h],'reason':reason})
            if metrics['overflow'] > w+1: fail('horizontal page overflow')
            if not args.baseline:
                if metrics['field']['bottom'] > (metrics['tab']['y'] if metrics['tab'] else h)+1: fail('map enters the tab bar')
                if metrics['toolbar']['x'] < 10 or metrics['toolbar']['right'] > w-10: fail('floating search margin collapsed')
                if metrics['input']['w'] < 52: fail('search input squeezed below a usable width')
                if any(b['w'] < 30 or b['h'] < 30 for b in metrics['filters']): fail('filter control squeezed')
                for b in metrics['close']:
                    if abs(b['w']-b['h']) > 1: fail('close control is deformed')
                for b in metrics['actions']:
                    if b['y'] < metrics['toolbar']['bottom']+4: fail('map action overlaps the floating search')
                    if b['bottom'] > metrics['native']['bottom']-14: fail('map action covers the native attribution area')
                panel = metrics['panel']
                if panel and (panel['y'] < 0 or panel['bottom'] > h+1): fail('filter panel extends beyond window')
                if not panel:
                    dock = metrics['drawer'] or metrics['dock']
                    if dock and dock['bottom'] > (metrics['tab']['y'] if metrics['tab'] else h)+1: fail('record panel enters the tab bar')
                    if dock and w < 700 and abs(metrics['native']['bottom']-dock['y']) > 1: fail('native map attribution is hidden behind dock')
                if metrics['drawer'] and metrics['heading']['bottom'] > metrics['drawer']['bottom']+1: fail('drawer heading is clipped')
                if metrics['search'] and metrics['search']['bottom'] > metrics['field']['bottom']+1: fail('search results leave the map frame')
            if w in (320,365,412,744,820,1032,940):
                await page.screenshot(path=str(root/(kind+'-'+str(w)+'.png')), scale='css')
        await browser.close()
    report={'cases':len(results),'baseline':args.baseline,'failures':failures}
    (root/'map-layout-result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    (root/'map-layout-metrics.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    print(json.dumps(report,ensure_ascii=False),flush=True)
    if failures: raise SystemExit(1)

asyncio.run(main())
