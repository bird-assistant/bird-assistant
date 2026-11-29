"""Audit the implemented forum and capture projections, including independently scrolling camera tools."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser',default='/usr/bin/chromium')
    parser.add_argument('--workers',type=int,default=2)
    args=parser.parse_args()
    root=Path(args.directory).resolve()
    rows=json.loads((root/'studio-review-manifest.json').read_text())
    queue=asyncio.Queue()
    for row in rows:queue.put_nowait(row)
    failures=[]
    checked=0
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        async def worker():
            nonlocal checked
            page=await browser.new_page(reduced_motion='reduce')
            used=0
            while not queue.empty():
                if used and used%40==0:
                    await page.close()
                    page=await browser.new_page(reduced_motion='reduce')
                used+=1
                row=queue.get_nowait()
                await page.set_viewport_size({'width':row['width'],'height':row['height']})
                await page.goto((root/row['filename']).as_uri())
                await page.evaluate('document.fonts.ready')
                data=await page.evaluate('''()=>{
                  const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};
                  const one=s=>{const e=document.querySelector(s);return e?rect(e):null};
                  const controls=[...document.querySelectorAll('.settings>button,.publish-observation>button,.publish-species-search>button,.publish-species-search>input')];
                  return {publicationControls:controls.map(rect),replyDepths:[...document.querySelectorAll('[data-reply-depth]')].map(e=>Number(e.getAttribute('data-reply-depth'))),mediaMatte:[...document.querySelectorAll('.compose-media-stage,.compose-media-open')].map(e=>getComputedStyle(e).backgroundColor),unresolved:document.body.innerText.includes('{{'),overflow:document.documentElement.scrollWidth,broken:[...document.images].filter(e=>e.src&&!e.naturalWidth).map(e=>e.src),split:!!document.querySelector('.capture-split'),header:one('.header'),live:one('.live-screen'),camera:one('.viewfinder'),console:one('.capture-console'),tools:one('.capture-tools-scroll'),footer:one('.capture-footer'),shutter:one('.shutter'),forum:one('.forum-scroll'),nav:one('.feed-navigation'),posts:one('.feed-posts'),compose:one('.compose-workspace'),publish:one('.compose-footer'),cards:[...document.querySelectorAll('.post-card,.post-action,.compose-title,.compose-body')].map(rect)};
                }''')
                w,h=row['width'],row['height']
                fail=[]
                if data['overflow']>w+1:fail.append('horizontal overflow')
                for i,a in enumerate(data['publicationControls']):
                    for b in data['publicationControls'][i+1:]:
                        if a['x']<b['right']-1 and b['x']<a['right']-1 and a['y']<b['bottom']-1 and b['y']<a['bottom']-1:fail.append('publication controls overlap')
                if any(c not in ['rgba(0, 0, 0, 0)','transparent'] for c in data['mediaMatte']):fail.append('solid media backplate')
                if row['state']=='threadedPost' and any(depth>2 for depth in data['replyDepths']):fail.append('deep reply chain was not collapsed')
                if row['state']=='threadedPostExpanded' and 5 not in data['replyDepths']:fail.append('expanded reply chain lost descendants')
                if data['broken']:fail.append('unloaded fixture image')
                if data['unresolved']:fail.append('unresolved visible template expression')
                for key in ['live','camera','console','footer','shutter','forum']:
                    b=data[key]
                    if b and (b['x']< -1 or b['right']>w+1 or b['y']< -1 or b['bottom']>h+1):fail.append(key+' outside available window')
                if data['camera'] and data['console'] and data['split']:
                    a,b=data['camera'],data['console']
                    if a['x']<b['right']-1 and b['x']<a['right']-1 and a['y']<b['bottom']-1 and b['y']<a['bottom']-1:fail.append('camera covered by tool pane')
                if data['shutter'] and data['footer']:
                    a,b=data['shutter'],data['footer']
                    if a['y']<b['y']-1 or a['bottom']>b['bottom']+1:fail.append('shutter clipped by footer')
                for b in data['cards']:
                    if b['x']< -1 or b['right']>w+1:fail.append('forum card or field outside window')
                if fail:failures.append({'state':row['state'],'profile':row['id'],'window':[w,h],'errors':sorted(set(fail))})
                checked+=1
                if checked%500==0:print(json.dumps({'checked':checked,'failures':len(failures)}),flush=True)
            await page.close()
        await asyncio.gather(*(worker() for _ in range(args.workers)))
        await browser.close()
    result={'cases':checked,'profiles':len({r['id'] for r in rows}),'states':len({r['state'] for r in rows}),'failures':failures,'scope':'Compiled-controller and WXML/WXSS browser projections; native camera, keyboard, physical folding and network acceptance remain separate.'}
    (root/'studio-layout-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print(json.dumps({'cases':checked,'failures':len(failures),'first':failures[:12]},ensure_ascii=False))
    if failures:raise SystemExit(1)

asyncio.run(main())
