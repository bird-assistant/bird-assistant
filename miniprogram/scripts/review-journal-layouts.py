"""Check actual journal WXML/WXSS projections; native gestures and keyboards require device acceptance."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser', default='/usr/bin/chromium')
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    root = Path(args.directory).resolve()
    manifest = json.loads((root / 'journal-review-manifest.json').read_text())
    queue = asyncio.Queue()
    for row in manifest:
        queue.put_nowait(row)
    failures, metrics = [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=args.browser, args=['--no-sandbox', '--allow-file-access-from-files'])
        async def worker():
            page = await browser.new_page(reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            used=0
            while not queue.empty():
                row = queue.get_nowait()
                if used and used%40==0:
                    await page.close()
                    page=await browser.new_page(reduced_motion='reduce')
                    page.on('pageerror', lambda error: errors.append(str(error)))
                used+=1
                errors.clear()
                await page.set_viewport_size({'width':row['width'], 'height':row['height']})
                await page.goto((root / row['filename']).as_uri())
                await page.evaluate('document.fonts.ready')
                result = await page.evaluate('''() => {
                  const r=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};
                  const one=s=>{const e=document.querySelector(s);return e?r(e):null};
                  const reach=(owner,selector)=>{const box=document.querySelector(owner),button=box?.querySelector(selector);if(!button)return null;box.scrollTop+=button.getBoundingClientRect().top-box.getBoundingClientRect().top-8;return {box:r(box),button:r(button),scroll:box.scrollHeight};};
                  const rail=document.querySelector('.gallery-action-rail'),palette=document.querySelector('.color-dialog');return {rail:rail?r(rail):null,railLast:reach('.gallery-action-rail','button:last-child'),palette:palette?r(palette):null,paletteFooter:one('.color-actions'),paletteValues:reach('.color-scroll','.color-values'),cardRadii:[...document.querySelectorAll('.deck-card,.deck-surface')].map(e=>getComputedStyle(e).borderTopLeftRadius),unresolved:document.body.innerText.includes('{{'),shareOpen:!!document.querySelector('.journal-share'),activeOpacity:document.querySelector('.deck-active .deck-card')?Number(getComputedStyle(document.querySelector('.deck-active .deck-card')).opacity):null,brokenImages:[...document.images].filter(i=>i.src&&!i.naturalWidth).map(i=>i.src),overflow:document.documentElement.scrollWidth,header:one('.header'),home:one('.journal-home'),setupStage:one('.setup-stage'),setupLabel:one('.setup-preview-label'),setupPaper:one('.setup-paper'),setupNote:one('.setup-preview-note'),frame:one('.journal-deck-frame'),paper:one('.deck-active'),caption:one('.gallery-caption'),actions:one('.gallery-actions'),editor:one('.editor-page'),canvas:one('.canvas-viewport'),controls:one('.editor-controls'),flow:one('.journal-flow'),main:one('.flow-main'),aside:one('.flow-aside'),next:one('.flow-next'),panel:one('.choice-panel'),calendar:one('.calendar-panel'),share:one('.journal-share'),export:reach('.editor-controls','.studio-export'),generate:reach('.setup-aside','.studio-generate')};
                }''')
                fail = []
                w, h = row['width'], row['height']
                if errors: fail.extend(errors)
                if any(radius!='12px' for radius in result['cardRadii']):fail.append('cover clipping radii disagree')
                if result['rail'] and result['frame'] and result['rail']['x']<result['frame']['right']-1:fail.append('short-cover rail overlaps carousel lane')
                if result['railLast']:
                    a,b=result['railLast']['button'],result['railLast']['box']
                    if a['y']<b['y']-1 or a['bottom']>b['bottom']+1:fail.append('short-cover More action unreachable')
                for key in ['palette','paletteFooter']:
                    b=result[key]
                    if b and (b['x']< -1 or b['right']>w+1 or b['y']< -1 or b['bottom']>h+1):fail.append(key+' outside available window')
                if result['paletteValues']:
                    a,b=result['paletteValues']['button'],result['paletteValues']['box']
                    if a['y']<b['y']-1 or a['bottom']>b['bottom']+1:fail.append('color values cannot be reached inside picker')

                if result['brokenImages']:fail.append('review fixture image failed to load')
                if result['unresolved']:fail.append('unresolved visible template expression')
                if result['shareOpen'] and result['activeOpacity'] is not None and result['activeOpacity'] > .01:fail.append('background journal visible during sharing')
                if result['overflow'] > w + 1: fail.append('horizontal page overflow')
                for key in ['home','editor','flow','controls','main','aside','panel','calendar','share']:
                    box = result[key]
                    if box and (box['x'] < -1 or box['right'] > w+1 or box['y'] < -1 or box['bottom'] > h+1):
                        fail.append(key+' outside available window')
                for key in ['home','editor','flow']:
                    box = result[key]
                    if box and result['header'] and box['y'] < result['header']['bottom']-1:
                        fail.append(key+' under header')
                if result['paper'] and result['frame']:
                    paper, frame = result['paper'], result['frame']
                    if paper['h'] < 10 and frame['h'] >= 32: fail.append('paper too small for measured frame')
                    if paper['y'] < frame['y']-1 or paper['bottom'] > frame['bottom']+1: fail.append('active paper clipped vertically')
                if result['setupPaper'] and result['setupStage']:
                    paper,stage=result['setupPaper'],result['setupStage']
                    if paper['y']<stage['y']-1 or paper['bottom']>stage['bottom']+1:fail.append('setup paper outside preview pane')
                    for key in ['setupLabel','setupNote']:
                        box=result[key]
                        if box and box['h']>1 and box['y']<paper['bottom']-1 and paper['y']<box['bottom']-1:fail.append('setup label or note overlaps paper')
                if result['actions'] and result['home'] and result['actions']['bottom'] > result['home']['bottom']+1:
                    fail.append('gallery actions unreachable')
                for key in ['export','generate']:
                    if result[key]:
                        a, b = result[key]['button'], result[key]['box']
                        if a['y'] < b['y']-1 or a['bottom'] > b['bottom']+1: fail.append(key+' cannot be reached by scrolling its pane')
                if result['next'] and result['next']['bottom'] > h+1: fail.append('creation next action clipped')
                if result['editor'] and result['canvas'] and result['controls']:
                    a, b = result['canvas'], result['controls']
                    if a['x'] < b['right']-1 and b['x'] < a['right']-1 and a['y'] < b['bottom']-1 and b['y'] < a['bottom']-1:
                        fail.append('canvas and inspector overlap')
                record = {'state':row['state'],'profile':row['id'],'window':[w,h],**result}
                metrics.append(record)
                if fail: failures.append({'state':row['state'],'profile':row['id'],'window':[w,h],'errors':fail})
                if len(metrics) % 500 == 0:
                    (root/'journal-progress.json').write_text(json.dumps({'checked':len(metrics),'failures':failures},ensure_ascii=False))
                    print(json.dumps({'checked':len(metrics),'failures':len(failures)}),flush=True)
                queue.task_done()
            await page.close()
        await asyncio.gather(*(worker() for _ in range(args.workers)))
        await browser.close()
    report = {'cases':len(metrics),'profiles':len({row['id'] for row in manifest}),'states':len({row['state'] for row in manifest}),'failures':failures,'scope':'Actual compiled-controller and WXML/WXSS browser projections; not native WeChat acceptance.'}
    (root/'journal-layout-result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    (root/'journal-layout-metrics.json').write_text(json.dumps(metrics,ensure_ascii=False))
    print(json.dumps({'cases':len(metrics),'failures':len(failures),'first':failures[:12]},ensure_ascii=False),flush=True)
    if failures: raise SystemExit(1)

asyncio.run(main())
