import argparse,asyncio,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright
async def main():
 parser=argparse.ArgumentParser(description='Capture additional source night pages and check palettes/media without native API calls.');parser.add_argument('directory');parser.add_argument('output');parser.add_argument('--browser',default='/usr/bin/chromium');a=parser.parse_args();r=Path(a.directory).resolve();o=Path(a.output).resolve();o.mkdir(parents=True,exist_ok=True);f=ImageFont.truetype('DejaVuSans.ttf',16);small=ImageFont.truetype('DejaVuSans.ttf',13);cases=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=a.browser,args=['--no-sandbox','--allow-file-access-from-files']);p=await b.new_page(reduced_motion='reduce',color_scheme='dark');im=Image.new('RGB',(1580,910),'#101e19');draw=ImageDraw.Draw(im)
  for i,(kind,label) in enumerate([('mapIdle','01 / Night map controls'),('journalDeck','02 / Original journal paper'),('review','03 / Identification review'),('forum','04 / Night discussion')]):
   await p.set_viewport_size({'width':365,'height':814});await p.goto((r/f'{kind}-365x814.html').as_uri());await p.evaluate('document.fonts.ready');draw.text((20+i*390,12),label,font=f,fill='#dce7d7');draw.text((20+i*390,39),'Actual source / sample content',font=small,fill='#a4b59f');im.paste(Image.open(__import__('io').BytesIO(await p.screenshot())),(20+i*390,74))
  im.save(o/'night-main-board.png')
  for theme in ['light','dark']:
   await p.emulate_media(color_scheme=theme)
   for file in r.glob('*.html'):
    wh=file.stem.rsplit('-',1)[1];w,h=map(int,wh.split('x'));await p.set_viewport_size({'width':w,'height':h});await p.goto(file.as_uri());x=await p.evaluate("({overflow:document.documentElement.scrollWidth,unresolved:document.body.innerText.includes('{{'),palette:getComputedStyle(document.body).getPropertyValue('--ui-surface').trim(),broken:[...document.images].filter(i=>i.src&&!i.naturalWidth).length})");cases.append({'file':file.name,'theme':theme,'width':w,**x})
  await b.close()
 failures=[x for x in cases if x['unresolved'] or x['broken'] or (x['theme']=='dark' and not x['palette']) or x['overflow']>x['width']+1]
 (o/'main-theme-checks.json').write_text(json.dumps({'cases':len(cases),'failures':failures,'scope':'Additional source theme/media checks, not native maps/camera/Canvas acceptance.'},indent=2)+'\n');print('Additional main-theme cases',len(cases),'failures',len(failures))
asyncio.run(main())
