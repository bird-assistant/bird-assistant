"""Capture the requested repairs from current source; fixtures are fictional, not native WeChat."""
import argparse
import asyncio
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--browser',required=True)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    cases=[('map','mapBHome'),('map','mapBRecords'),('journal','journalArmed'),('journal','journalUpEarly'),('journal','journalUp'),('journal','journalDelete'),('journal','journalShare'),('journal','journalShareGesture'),('personal','birdLibrary'),('personal','birdSaved'),('personal','inbox'),('personal','inboxActivity'),('personal','personalHome'),('personal','personalCalendarOther'),('forum','forum'),('forum','compose'),('forum','postPhoto')]
    records=[]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(viewport={'width':365,'height':814},device_scale_factor=2,reduced_motion='reduce')
        for category,state in cases:
            file=args.source/f'review-0440-{category}'/f'{state}-huawei-pura-80-pro-365x814.html'
            await page.goto(file.resolve().as_uri())
            await page.evaluate('document.fonts.ready')
            await page.wait_for_function('Array.from(document.images).every(i=>i.complete)')
            if state=='personalHome':await page.locator('.profile-passport').scroll_into_view_if_needed()
            if state=='personalCalendarOther':await page.locator('.observation-calendar').scroll_into_view_if_needed()
            if state=='postPhoto':
                await page.locator('.record-share-actions').scroll_into_view_if_needed()
                await page.locator('.record-share-actions').screenshot(path=str(args.output/'share-buttons.png'))
            if state=='compose':
                await page.locator('.compose-body').fill('')
                await page.locator('.compose-counter').evaluate("e=>e.textContent='0 / 2000'")
            await page.screenshot(path=str(args.output/(state+'.png')))
            if state=='personalHome':await page.locator('.profile-passport').screenshot(path=str(args.output/'ticket.png'))
            if state=='compose':
                field=page.locator('.compose-body')
                await field.fill('同一行的文字，保持输入位置一致。')
                await page.locator('.compose-counter').evaluate("e=>e.textContent='16 / 2000'")
                await field.focus()
                await page.screenshot(path=str(args.output/'compose-typed.png'))
            result=await page.evaluate('''()=>{const box=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {deckVisible:[...document.querySelectorAll('.deck-card')].some(e=>getComputedStyle(e).visibility!=='hidden'&&Number(getComputedStyle(e).opacity)>.01),deck:box('.journal-deck-frame'),fog:box('.paper-cloud'),share:box('.journal-share'),preview:box('.preview-record'),title:box('.sheet-title'),fields:[...document.querySelectorAll('input,textarea')].map(e=>{const c=getComputedStyle(e),p=getComputedStyle(e,'::placeholder');return {tag:e.tagName,paddingTop:c.paddingTop,paddingBottom:c.paddingBottom,fontSize:c.fontSize,lineHeight:c.lineHeight,placeholderFontSize:p.fontSize}}),failedImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)};}''')
            if state=='journalArmed':assert result['fog'] is None
            if state=='journalShareGesture':assert result['deckVisible'] is False
            if state=='journalShare':
                assert result['deckVisible'] is True
                assert await page.locator('.deck-active .deck-card').evaluate("e=>Number(getComputedStyle(e).opacity)>0&&getComputedStyle(e).visibility!=='hidden'")
            if state=='mapBHome':assert result['preview'] is not None
            assert not result['failedImages'],(state,result['failedImages'])
            records.append({'state':state,**result})
        await browser.close()
    font=ImageFont.truetype('DejaVuSans.ttf',14)
    for name,states in [('map-and-library',['mapBHome','mapBRecords','birdLibrary','birdSaved']),('journal-gestures',['journalArmed','journalUpEarly','journalUp','journalDelete']),('share-entry',['journalShare','journalShareGesture']),('forms-and-messages',['forum','inboxActivity','compose','compose-typed']),('ticket-and-calendar',['personalHome','personalCalendarOther'])]:
        board=Image.new('RGB',(730,842*((len(states)+1)//2)),'#e6ece7')
        draw=ImageDraw.Draw(board)
        for i,state in enumerate(states):
            x,y=i%2*365,i//2*842
            draw.text((x+8,y+5),state,font=font,fill='#285b49')
            shot=Image.open(args.output/(state+'.png'));shot.thumbnail((365,814));board.paste(shot,(x,y+28))
        board.save(args.output/(name+'.jpg'),quality=90)
    (args.output/'visual-checks.json').write_text(json.dumps({'scope':__doc__,'cases':records},ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'states':len(records),'restingFog':False,'buttonDeck':True,'gestureDeckVisible':False}))

asyncio.run(main())
