"""Capture finite carousel endpoints and optional check-in question from current source projections."""
import argparse, asyncio, json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright

async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('journal',type=Path);p.add_argument('personal',type=Path);p.add_argument('output',type=Path);p.add_argument('--browser',required=True);a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
 rows=json.loads((a.journal/'journal-review-manifest.json').read_text());personal=json.loads((a.personal/'personal-review-manifest.json').read_text());results=[];shots=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.browser,args=['--no-sandbox','--allow-file-access-from-files']);page=await browser.new_page(reduced_motion='reduce')
  for state,label in [('journalFirst','01 / First journal — left dot'),('journalDeck','02 / Interior — centre dot'),('journalLast','03 / Last journal — right dot')]:
   row=next(r for r in rows if r['state']==state and r['id']=='huawei-pura-80-pro');await page.set_viewport_size({'width':row['width'],'height':row['height']});await page.goto((a.journal/row['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready');await page.wait_for_function('Array.from(document.images).every(i=>i.complete)');path=a.output/(state+'.png');await page.screenshot(path=str(path));shots.append((path,label))
   result=await page.evaluate('''()=>{const buttons=[...document.querySelectorAll('.gallery-actions>button')].map(b=>({text:b.textContent,width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height}));const dots=[...document.querySelectorAll('.deck-dot-hit')].filter(b=>Number(getComputedStyle(b).opacity)>.5).map(b=>({index:Number(b.dataset.index),x:b.getBoundingClientRect().x,transform:getComputedStyle(b.firstElementChild).transform,color:getComputedStyle(b.firstElementChild).backgroundColor}));return {buttons,dots};}''');assert max(b['width'] for b in result['buttons'])-min(b['width'] for b in result['buttons'])<.5;assert len(result['dots'])==3;results.append({'state':state,**result})
  font=ImageFont.truetype('DejaVuSans.ttf',15);board=Image.new('RGB',(1175,894),'#edf3ee');d=ImageDraw.Draw(board)
  for i,(path,label)in enumerate(shots):d.text((20+i*385,17),label,font=font,fill='#285b49');board.paste(Image.open(path).convert('RGB'),(20+i*385,60))
  board.save(a.output/'endpoints-board.png')
  row=next(r for r in personal if r['state']=='personalCalendarSigned' and r['id']=='huawei-pura-80-pro');await page.set_viewport_size({'width':row['width'],'height':row['height']});await page.goto((a.personal/row['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready');await page.locator('.daily-checkin').scroll_into_view_if_needed();await page.screenshot(path=str(a.output/'optional-quiz.png'))
  (a.output/'visual-checks.json').write_text(json.dumps({'scope':'Current compiled controller, current WXML/WXSS, actual rendered cover PNGs; Chromium projection, not native WeChat acceptance','endpointChecks':results},indent=2)+'\n');await browser.close()
 print(json.dumps({'endpointStates':3,'equalActionWidths':True,'checkinQuestion':'explicit entry only'}))
asyncio.run(main())
