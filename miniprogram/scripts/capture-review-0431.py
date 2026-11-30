import argparse,asyncio,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright
args=argparse.ArgumentParser(description='Capture current WXML/WXSS source fixtures; this is not native WeChat rendering.')
args.add_argument('journal',type=Path);args.add_argument('studio',type=Path);args.add_argument('output',type=Path);args.add_argument('--browser',default='/tmp/chromium');options=args.parse_args();out=options.output;out.mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=options.browser,args=['--no-sandbox','--allow-file-access-from-files']);page=await browser.new_page(reduced_motion='reduce')
  cases=[('journal','journalDeck','deck-phone',365,814),('journal','journalDeck','deck-cover',327,327),('journal','editorPalette','photo-palette',365,814),('journal','editorPaletteGreen','selection-dark-green',365,814),('journal','editorPaletteBlack','selection-light-green',365,814),('studio','composePhotos','composer',365,814),('studio','publish','publication',365,814),('studio','threadedPost','replies-collapsed',365,814),('studio','threadedPostExpanded','replies-expanded',365,814),('studio','import','identify-import',365,814),('studio','importAudio','identify-import-audio',365,814),('studio','review','identify-result',365,814),('studio','reviewPhoto','identify-photo',365,814),('studio','reviewAudio','identify-audio',365,814),('studio','reviewVideo','identify-video',365,814),('studio','reviewUnknown','identify-unknown',365,814),('studio','reviewSaved','identify-saved',365,814),('studio','reviewError','identify-error',365,814),('studio','review','identify-dual',940,666),('studio','review','identify-trifold',1108,776),('studio','reviewCompare','identify-compare',940,666),('studio','reviewAudioResult','identify-audio-result',365,814)]
  for mode,state,name,w,h in cases:
   folder=options.journal if mode=='journal' else options.studio;rows=json.loads((folder/(mode+'-review-manifest.json')).read_text());row=next(r for r in rows if r['state']==state and r['width']==w and r['height']==h and not r.get('safeBottom'));await page.set_viewport_size({'width':w,'height':h});await page.goto((folder/row['filename']).as_uri());await page.evaluate('document.fonts.ready');await page.screenshot(path=str(out/(name+'.png')))
  for state,name,selector in [('threadedPost','reply-group','.thread-group-heading'),('threadedPostExpanded','reply-group-expanded','.thread-group-heading'),('threadedPost','share-forward','.record-share-actions'),('publish','publication-settings','.publish-setting-label'),('review','identify-candidates','.vision-result'),('reviewAudioResult','identify-audio-candidates','.vision-result')]:
   rows=json.loads((options.studio/'studio-review-manifest.json').read_text());row=next(r for r in rows if r['state']==state and r['width']==365 and r['height']==814 and not r.get('safeBottom'));await page.set_viewport_size({'width':365,'height':814});await page.goto((options.studio/row['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready');await page.locator(selector).first.scroll_into_view_if_needed();await page.screenshot(path=str(out/(name+'.png')))
  await browser.close()
 font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',16)
 for board,names in [('journal-forum',['deck-phone','photo-palette','composer','publication-settings','reply-group','reply-group-expanded']),('identification',['identify-import','identify-photo','identify-audio','identify-candidates','identify-audio-candidates','identify-saved'])]:
  image=Image.new('RGB',(1195,1804),'#edf3ee');draw=ImageDraw.Draw(image)
  for i,name in enumerate(names):
   x=20+(i%3)*395;y=20+(i//3)*880;draw.text((x,y),name,fill='#285b49',font=font);image.paste(Image.open(out/(name+'.png')).convert('RGB'),(x,y+34))
  draw.text((20,1772),'WXML/WXSS source projections with layout fixtures. Native WeChat acceptance is separate.',fill='#738578',font=font)
  image.save(out/(board+'-field-guide.png'))
asyncio.run(main())
