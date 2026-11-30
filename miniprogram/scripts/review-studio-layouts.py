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
                row=queue.get_nowait()
                if used and used%40==0:
                    await page.close()
                    page=await browser.new_page(reduced_motion='reduce')
                used+=1
                await page.set_viewport_size({'width':row['width'],'height':row['height']})
                await page.goto((root/row['filename']).as_uri())
                await page.evaluate('document.fonts.ready')
                data=await page.evaluate('''()=>{
                  const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};
                  const one=s=>{const e=document.querySelector(s);return e?rect(e):null};
                  const controls=[...document.querySelectorAll('.settings>button,.publish-observation>button,.publish-species-search>button,.publish-species-search>input')];
                  const css=s=>[...document.querySelectorAll(s)].map(e=>({radius:getComputedStyle(e).borderTopLeftRadius,background:getComputedStyle(e).backgroundColor}));const reach=s=>{const e=document.querySelector(s),owner=e?.closest('.media-aside');if(!e||!owner)return null;owner.scrollTop+=e.getBoundingClientRect().top-owner.getBoundingClientRect().top-8;return {button:rect(e),owner:rect(owner)};};const share=[...document.querySelectorAll('.record-share-actions>button')].map(rect);return {pairedRows:document.querySelectorAll('.media-aside .paired-result-row').length,pairedAudio:document.querySelectorAll('.paired-player,.review-audio-player:not(.paired-player)').length,pairedPhoto:document.querySelectorAll('.paired-photo').length,headerCount:document.querySelectorAll('.header').length,composerMedia:css('.compose-media-open,.compose-media-open>img'),composerThumb:css('.compose-view .post-media-square,.compose-view .post-media-square>img'),feedMedia:css('.feed-view .post-media-photo'),share,threadRail:[...document.querySelectorAll('.thread-children')].map(e=>getComputedStyle(e).borderLeftWidth),mediaSplit:!!document.querySelector('.media-split'),media:one('.media-review'),mediaMain:one('.media-main'),mediaAside:one('.media-aside'),compareSplit:!!document.querySelector('.compare-split'),compare:one('.compare-page'),returnAction:reach('.media-return-actions>button:last-child'),publicationControls:controls.map(rect),replyDepths:[...document.querySelectorAll('[data-reply-depth]')].map(e=>Number(e.getAttribute('data-reply-depth'))),mediaMatte:[...document.querySelectorAll('.compose-media-stage,.compose-media-open')].map(e=>getComputedStyle(e).backgroundColor),unresolved:document.body.innerText.includes('{{'),overflow:document.documentElement.scrollWidth,broken:[...document.images].filter(e=>e.src&&!e.naturalWidth).map(e=>e.src),split:!!document.querySelector('.capture-split'),header:one('.header'),live:one('.live-screen'),camera:one('.viewfinder'),console:one('.capture-console'),tools:one('.capture-tools-scroll'),footer:one('.capture-footer'),shutter:one('.shutter'),forum:one('.forum-scroll'),nav:one('.feed-navigation'),posts:one('.feed-posts'),compose:one('.compose-workspace'),publish:one('.compose-footer'),cards:[...document.querySelectorAll('.post-card,.post-action,.compose-title,.compose-body')].map(rect)};
                }''')
                w,h=row['width'],row['height']
                fail=[]
                if row['state'] in ['reviewBoth','reviewBothAudio'] and (data['pairedRows']!=2 or data['pairedAudio']!=1):fail.append('combined review lost independent evidence controls')
                if row['state']=='reviewBothAudio' and data['pairedPhoto']!=1:fail.append('audio review lost its companion photo')
                if data['overflow']>w+1:fail.append('horizontal overflow')
                if data['headerCount']!=1:fail.append('missing or duplicated shared header')
                if any(c['radius']!='0px' for c in data['composerMedia']):fail.append('composer crops the media corners')
                if any(c['radius']!='12px' for c in data['feedMedia']):fail.append('published media radius differs')
                if any(c!='1px' for c in data['threadRail']):fail.append('reply conversation outline missing')
                if row['state']=='composePhotos' and len(data['composerThumb'])<4:fail.append('composer thumbnail fixture missing')
                if any(c['radius']!='12px' for c in data['composerThumb']):fail.append('small media preview radius differs')
                if len(data['share'])==2:
                    a,b=data['share']
                    if abs(a['y']-b['y'])>1 or b['x']-a['right']<7:fail.append('share and forward lack a separated common row')
                if data['mediaSplit']:
                    a,b=data['mediaMain'],data['mediaAside']
                    if not a or not b or a['right']>b['x']+1:fail.append('media and review panes overlap')
                    for box in [a,b,data['media']]:
                        if box and (box['x']< -1 or box['right']>w+1 or box['y']< -1 or box['bottom']>h+1):fail.append('review pane outside available window')
                    if data['returnAction']:
                        a,b=data['returnAction']['button'],data['returnAction']['owner']
                        if a['y']<b['y']-1 or a['bottom']>b['bottom']+1:fail.append('review actions unreachable inside pane')
                if data['compareSplit']:
                    b=data['compare']
                    if b and (b['x']< -1 or b['right']>w+1 or b['y']< -1 or b['bottom']>h+1):fail.append('comparison outside available window')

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
