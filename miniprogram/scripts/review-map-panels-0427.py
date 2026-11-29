"""Audit map panel boundaries using the source projection, never a native SDK claim."""
import argparse,asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory');p.add_argument('--browser',default='/usr/bin/chromium');args=p.parse_args();root=Path(args.directory).resolve()
 rows=[r for r in json.loads((root/'map-review-manifest.json').read_text()) if r['state'].startswith('mapB') and not r['state'].startswith('mapBird')];queue=asyncio.Queue()
 for row in rows:queue.put_nowait(row)
 failures=[];count=0
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
  async def worker():
   nonlocal count
   page=await browser.new_page(reduced_motion='reduce');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   used=0
   while not queue.empty():
    if used and used%40==0:
     await page.close();page=await browser.new_page(reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
    used+=1
    row=queue.get_nowait();errors.clear();await page.set_viewport_size({'width':row['width'],'height':row['height']});await page.goto((root/row['filename']).as_uri());await page.evaluate('document.fonts.ready')
    m=await page.evaluate('''()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};return {overflow:document.documentElement.scrollWidth,field:r('.field'),native:r('.native'),toolbar:r('.map-toolbar'),dock:r('.map-dock'),records:r('.record-sheet'),inspector:r('.map-inspector'),search:r('.search-results'),input:r('.bird-input'),collapsed:!!document.querySelector('.sheet-collapsed'),wide:!!document.querySelector('.field-wide'),side:!!document.querySelector('.map-side-open')}}''')
    fail=list(errors);w,h=row['width'],row['height'];field=m['field']
    if m['overflow']>w+1:fail.append('horizontal overflow')
    if abs(m['native']['h']-field['h'])>1 or abs(m['native']['w']-w)>1:fail.append('native map resized by overlays')
    for key in ['dock','records','inspector']:
     b=m[key]
     if b and (b['y']<field['y']-1 or b['bottom']>field['bottom']+1):fail.append(key+' outside map field')
     if b and abs(b['bottom']-field['bottom'])>1:fail.append(key+' leaves a bottom gap')
    if m['wide']:
     if m['dock'] and abs((m['dock']['x']+m['dock']['w']/2)-w/2)>1:fail.append('compact preview is not centered')
     if m['records'] and not m['collapsed'] and abs(m['records']['y']-m['toolbar']['y'])>1:fail.append('expanded results top differs from search')
     if m['inspector'] and abs(m['inspector']['y']-m['toolbar']['y'])>1:fail.append('detail top differs from search')
     if m['side']:
      b=m['inspector'] or m['records']
      if b and m['toolbar']['right']>b['x']-8:fail.append('search overlaps right content')
    if m['input'] and m['input']['w']<45:fail.append('bird search input squeezed')
    if fail:failures.append({'state':row['state'],'profile':row['id'],'window':[w,h],'errors':fail})
    count+=1
    if count%500==0:print(json.dumps({'checked':count,'failures':len(failures)}),flush=True)
   await page.close()
  await asyncio.gather(*(worker() for _ in range(4)));await browser.close()
 report={'cases':count,'profiles':len({r['id'] for r in rows}),'states':len({r['state'] for r in rows}),'failures':failures,'scope':'Source projection geometry; native SDK and physical postures remain separate.'};(root/'map-panel-result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps({'cases':count,'failures':len(failures),'first':failures[:10]},ensure_ascii=False))
 if failures:raise SystemExit(1)
asyncio.run(main())
