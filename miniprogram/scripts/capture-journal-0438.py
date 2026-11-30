"""Capture current carousel/source states; all journal contents are fictional fixtures."""
import argparse
import asyncio
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--browser',default='/usr/bin/chromium')
    parser.add_argument('--map-directory',type=Path)
    args=parser.parse_args()
    rows=json.loads((args.directory/'journal-review-manifest.json').read_text())
    args.output.mkdir(parents=True,exist_ok=True)
    font=ImageFont.truetype('DejaVuSans.ttf',16)
    states=[('journalDeck','01 / Forest spotlight'),('journalArmed','02 / Transparent hold signal'),('journalUp','03 / Opaque fog, narrow top fade'),('journalShare','04 / Deck held until dismissal')]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(reduced_motion='reduce')
        shots=[]
        for state,label in states:
            row=next(row for row in rows if row['state']==state and row['id']=='huawei-pura-80-pro')
            await page.set_viewport_size({'width':row['width'],'height':row['height']})
            await page.goto((args.directory/row['filename']).resolve().as_uri())
            await page.evaluate('document.fonts.ready')
            path=args.output/(state+'.png')
            await page.screenshot(path=str(path))
            shots.append((path,label))
        board=Image.new('RGB',(4*385+20,894),'#edf3ee');draw=ImageDraw.Draw(board)
        for index,(path,label)in enumerate(shots):
            draw.text((20+index*385,17),label,font=font,fill='#285b49')
            board.paste(Image.open(path).convert('RGB'),(20+index*385,60))
        board.save(args.output/'carousel-board.png')
        for state,profile,name in [('journalDeck','huawei-pura-x-outer','short-cover.png'),('journalDeck','huawei-pura-x-max-inner','dual-screen.png'),('journalDeck','published-huawei-mate-xt-three-panels','trifold.png')]:
            row=next(row for row in rows if row['state']==state and row['id']==profile)
            await page.set_viewport_size({'width':row['width'],'height':row['height']})
            await page.goto((args.directory/row['filename']).resolve().as_uri())
            await page.evaluate('document.fonts.ready')
            await page.screenshot(path=str(args.output/name))
        if args.map_directory:
            maps=json.loads((args.map_directory/'map-review-manifest.json').read_text());shots=[]
            for state,label in [('mapBHome','01 / Gold saved pin and centred controls'),('mapBScope','02 / Saved-place visibility switch'),('mapBRecords','03 / Names and years on their own rows')]:
                row=next(row for row in maps if row['state']==state and row['width']==365 and row['height']==814)
                await page.set_viewport_size({'width':row['width'],'height':row['height']});await page.goto((args.map_directory/row['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready');path=args.output/(state+'.png');await page.screenshot(path=str(path));shots.append((path,label))
            board=Image.new('RGB',(3*385+20,894),'#edf3ee');draw=ImageDraw.Draw(board)
            for index,(path,label)in enumerate(shots):draw.text((20+index*385,17),label,font=font,fill='#285b49');board.paste(Image.open(path).convert('RGB'),(20+index*385,60))
            board.save(args.output/'map-board.png')
        await browser.close()
    print(json.dumps({'board':'carousel-board.png','scope':'Current WXML/WXSS projections; authored ratios are preserved in originals, while gallery frames are uniform. Five dot nodes provide exactly three visible positions at rest. Native pin decoding and gesture acceptance remain device checks.'}))

asyncio.run(main())
