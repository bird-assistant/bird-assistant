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
    args=parser.parse_args()
    rows=json.loads((args.directory/'journal-review-manifest.json').read_text())
    args.output.mkdir(parents=True,exist_ok=True)
    font=ImageFont.truetype('DejaVuSans.ttf',16)
    states=[('journalDeck','01 / Uniform 3:4 covers'),('journalPending','02 / Bitmap still loading'),('journalMissingPreview','03 / Failed neighbor, cover retained'),('journalUp','04 / Share drag at its hard stop')]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--allow-file-access-from-files'])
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
        for state,profile,name in [('journalDeck','huawei-pura-x-outer','short-cover.png'),('journalDeck','huawei-pura-x-max-inner','dual-screen.png'),('journalPending','published-huawei-mate-xt-three-panels','trifold-pending.png')]:
            row=next(row for row in rows if row['state']==state and row['id']==profile)
            await page.set_viewport_size({'width':row['width'],'height':row['height']})
            await page.goto((args.directory/row['filename']).resolve().as_uri())
            await page.evaluate('document.fonts.ready')
            await page.screenshot(path=str(args.output/name))
        await browser.close()
    print(json.dumps({'board':'carousel-board.png','scope':'Current WXML/WXSS projections; authored ratios are preserved in originals, while gallery frames are uniform. Pending covers use lightweight layout placeholders, not full-size original photo decodes.'}))

asyncio.run(main())
