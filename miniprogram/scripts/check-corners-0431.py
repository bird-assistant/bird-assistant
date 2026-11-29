import asyncio,json,shutil
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
import argparse
p=argparse.ArgumentParser(description='Probe actual cover clipping on a diagnostic dark backdrop; not native acceptance.');p.add_argument('journal',type=Path);p.add_argument('output',type=Path);p.add_argument('--browser',default='/tmp/chromium');args=p.parse_args();source=args.journal;out=args.output;out.mkdir(parents=True,exist_ok=True)
async def main():
 rows=json.loads((source/'journal-review-manifest.json').read_text());row=next(r for r in rows if r['state']=='journalDeck' and r['width']==365 and r['height']==814 and not r.get('safeBottom'));findings=[]
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files']);p=await b.new_page(viewport={'width':365,'height':814},reduced_motion='reduce');await p.goto((source/row['filename']).as_uri());await p.evaluate('document.fonts.ready')
  box=await p.evaluate('''()=>{document.querySelector('.journal-home').style.background='#081915';document.querySelector('.library-gallery').style.background='#081915';for(const e of document.querySelectorAll('.deck-card,.deck-surface,.deck-cover'))e.style.boxShadow='none';const r=document.querySelector('.deck-active .deck-surface').getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};}''')
  for mode in ['composition','opaque-bitmap']:
   if mode=='opaque-bitmap':await p.evaluate("""()=>{const surface=document.querySelector('.deck-active .deck-surface'),img=document.createElement('img');img.className='deck-cover deck-bitmap';img.style.cssText='width:100%;height:100%;display:block;background:white';img.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#f8f2e0"/></svg>');surface.replaceChildren(img);}""")
   file=out/('corner-dark-'+mode+'.png');await p.screenshot(path=str(file));img=Image.open(file).convert('RGB');samples=[]
   for x,y in [(box['x']+1,box['y']+1),(box['x']+box['w']-2,box['y']+1),(box['x']+1,box['y']+box['h']-2),(box['x']+box['w']-2,box['y']+box['h']-2)]:
    pixel=img.getpixel((round(x),round(y)));samples.append(pixel);assert pixel==(8,25,21),(mode,box,pixel)
   findings.append({'path':mode,'cornerRGB':samples,'backgroundRGB':[8,25,21],'passed':True})
  await b.close()
 (out/'corner-probe.json').write_text(json.dumps({'scope':'Actual source clipping layers against a diagnostic dark backdrop. Also tests a deliberately opaque rectangular bitmap; no artwork or geometry changed. Browser-only pixel evidence.','findings':findings},indent=2)+'\n')
asyncio.run(main())
