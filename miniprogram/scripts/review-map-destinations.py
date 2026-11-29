"""Measure map destination source projections across labelled phone/foldable windows."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser', required=True)
    parser.add_argument('--shard', default='1/1', help='One-based index/total for independent review batches')
    args=parser.parse_args()
    root=Path(args.directory).resolve()
    all_cases=json.loads((root/'map-review-manifest.json').read_text())
    shard,total=map(int,args.shard.split('/'))
    if not 1<=shard<=total:parser.error('--shard must be index/total with 1 <= index <= total')
    cases=all_cases[shard-1::total]
    suffix='' if total==1 else f'-{shard}-of-{total}'
    failures=[]
    metrics=[]
    selected={'huawei-pura-80-pro','iphone-12-13-mini','custom-narrow-boundary','huawei-mate-x6-outer','huawei-mate-x6-inner','samsung-cover-narrow','samsung-fold-open','huawei-trifold-three','huawei-pura-x-outer','pura-x-max-inner-window','unfolded-compact-window'}
    states={'mapBHome','mapBRecords','mapBScope','mapTripSetup','mapTripAdvice','mapTripTime','mapTripDate','mapBird','mapBirdPlaces','mapRecord','mapRecordMissing','mapBLoading','mapBPreviewCollapsed','mapBInspectorBird','mapBInspectorRecord'}
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(reduced_motion='reduce')
        for index,case in enumerate(cases):
            # A long catalogue must not accumulate thousands of navigations,
            # decoded images and history entries in one renderer process.
            if index and index%100==0:
                await browser.close()
                browser=await p.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
                page=await browser.new_page(reduced_motion='reduce')
                print(json.dumps({'progress':index,'cases':len(cases),'shard':args.shard}),flush=True)
            w,h=case['width'],case['height']
            await page.set_viewport_size({'width':w,'height':h})
            await page.goto((root/case['filename']).as_uri())
            await page.evaluate('document.fonts.ready')
            data=await page.evaluate('''() => {
                const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
                const one=s=>{const e=document.querySelector(s);return e?rect(e):null};
                const font=s=>{const e=document.querySelector(s);return e?parseFloat(getComputedStyle(e).fontSize):null};
                return {scrollHeight:document.scrollingElement.scrollHeight,overflow:document.documentElement.scrollWidth,fullList:!!document.querySelector('.tiny-list-open'),field:one('.field'),wide:!!document.querySelector('.field-wide'),toolbar:one('.map-toolbar'),native:one('.native'),dock:one('.map-dock'),drawer:one('.record-sheet'),tab:one('.tab-shell'),actions:[...document.querySelectorAll('.map-actions .map-action')].filter(e=>getComputedStyle(e).visibility!=='hidden').map(rect),detail:one('.preview-main'),locate:one('.preview-locate'),closes:[...document.querySelectorAll('.choice-close,.calendar-close,.sheet-close,.results-close')].map(rect),searchPanel:one('.search-results'),panel:one('.choice-panel,.calendar-panel'),setup:one('.trip-setup'),results:one('.trip-results'),valueFont:font('.condition-value'),previewFont:font('.preview-name'),photo:one('.photo-map'),photoActions:[...document.querySelectorAll('.photo-map .photo-caption button')].map(rect),guide:one('.guide-map'),media:one('.guide-media'),traits:one('.guide-traits')};
            }''')
            metrics.append({'state':case['state'],'profile':case['id'],**data})
            def fail(reason):failures.append({'state':case['state'],'profile':case['id'],'window':[w,h],'reason':reason})
            if data['overflow']>w+1:fail('horizontal overflow')
            for close in data['closes']:
                if abs(close['w']-close['h'])>1:fail('deformed close control')
            if data['searchPanel'] and data['searchPanel']['bottom']>data['field']['bottom']+.5:fail('search results leave map field')
            if data['panel'] and (data['panel']['y']<0 or data['panel']['bottom']>h+1):fail('modal extends beyond window')
            if data['field']:
                end=data['tab']['y'] if data['tab'] else h
                if data['field']['bottom']>end+1:fail('map enters navigation')
                if data['toolbar']['x']<10 or data['toolbar']['right']>w-10:fail('search margins collapsed')
                panel=data['drawer'] or data['dock']
                if abs(data['native']['h']-data['field']['h'])>1 or abs(data['native']['w']-data['field']['w'])>1 or abs(data['native']['x']-data['field']['x'])>1:fail('native map does not cover the complete field')
                if panel and panel['bottom']>data['native']['bottom']-18 and not data['fullList']:fail('panel covers provider attribution')
                if data['fullList'] and (abs(panel['y']-data['field']['y'])>1 or abs(panel['h']-(data['field']['h']-26))>1):fail('very short records do not use the available field')
                if data['locate'] and data['detail']['right']>data['locate']['x']+.5:fail('locate action overlaps detail action')
                if data['detail'] and data['detail']['w']<150:fail('observation preview squeezed')
                if data['previewFont'] and data['previewFont']<14:fail('preview type reduced below 14px')
                for action in data['actions']:
                    if action['y']<data['toolbar']['bottom']+4 and action['right']>data['toolbar']['x'] and action['x']<data['toolbar']['right']:fail('floating control overlaps search')
                    if action['bottom']>data['native']['bottom']-14:fail('floating control covers attribution')
                    if panel and action['x']<panel['right'] and action['right']>panel['x'] and action['y']<panel['bottom'] and action['bottom']>panel['y']:fail('floating control overlaps result overlay')
            if not data['panel'] and data['setup'] and data['setup']['bottom']>h+1 and data['scrollHeight']<=h+1:fail('long planner cannot scroll to its actions')
            if data['setup']:
                if data['valueFont']<14:fail('planner values too small')
                if data['results'] and w>=720 and data['results']['x']<data['setup']['right']+20:fail('planner columns overlap')
                if data['results'] and w<720 and data['results']['y']<data['setup']['bottom']-1:fail('planner stacked content overlaps')
                planner=await page.evaluate('''() => {
                    const r=e=>{const x=e.getBoundingClientRect();return {x:x.x,y:x.y,right:x.right,bottom:x.bottom,w:x.width,h:x.height}};
                    const q=document.querySelector('.trip-form-body textarea'),submit=document.querySelector('.trip-submit .ask');
                    return {question:q?r(q):null,submit:submit?r(submit):null,rows:[...document.querySelectorAll('.trip-setting-row')].map(e=>({bounds:r(e),values:[...e.querySelectorAll('.condition-value')].map(r)})),dateActions:[...document.querySelectorAll('.departure-values button')].map(r)};
                }''')
                if planner['question'] and planner['submit'] and planner['submit']['y']<planner['question']['bottom']+8:fail('planner submit overlays its note field')
                for row in planner['rows']:
                    for value in row['values']:
                        if value['x']<row['bounds']['x']-.5 or value['right']>row['bounds']['right']+.5:fail('planner condition value leaves its row')
                for action in planner['dateActions']:
                    if action['h']<44 or action['w']<44:fail('planner date/time action below 44px')
            if data['photo']:
                for action in data['photoActions']:
                    if action['x']<data['photo']['x']-.5 or action['right']>data['photo']['right']+.5:fail('photo action leaves the media width')
            if data['media'] and data['traits'] and data['traits']['y']<data['media']['bottom']-1:fail('bird facts overlap the fitted photo')
            if case['id'] in selected and case['state'] in states:
                filename=case['state']+'-'+case['id']+'.png'
                if case['state']=='mapTripAdvice' and w<720:
                    await page.locator('.trip-results').evaluate("el=>window.scrollTo(0,el.getBoundingClientRect().top+window.scrollY-104)")
                await page.screenshot(path=str(root/filename),scale='css')
                if case['id']=='huawei-pura-80-pro' and case['state'] in {'mapTripSetup','mapTripAdvice','mapBird','mapRecord'}:
                    await page.screenshot(path=str(root/(case['state']+'-phone-full.png')),full_page=True,scale='css')
        await browser.close()
    result={'cases':len(cases),'profiles':len({c['id'] for c in cases}),'states':len({c['state'] for c in cases}),'shard':args.shard,'failures':failures,'nativeHardwareAcceptance':False}
    (root/('map-destinations-result'+suffix+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    (root/('map-destinations-metrics'+suffix+'.json')).write_text(json.dumps(metrics,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False),flush=True)
    if failures:raise SystemExit(1)

asyncio.run(main())
