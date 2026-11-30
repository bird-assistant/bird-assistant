import asyncio,json,argparse
from pathlib import Path
from playwright.async_api import async_playwright
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',type=Path)
parser.add_argument('--browser',required=True)
args=parser.parse_args()
root=args.source.resolve()
async def main():
 out=[]
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
  page=await browser.new_page(reduced_motion='reduce')
  for file in sorted((root/'layout0441-photo').glob('postPhoto-*html')):
   w,h=map(int,file.stem.rsplit('-',1)[1].split('x'));await page.set_viewport_size({'width':w,'height':h});await page.goto(file.as_uri())
   row=await page.evaluate('''()=>{const stage=document.querySelector('.photo-stage'),front=document.querySelector('.photo-front'),back=document.querySelector('.photo-back'),img=document.querySelector('.photo-image'),a=[];for(let p=stage;p;p=p.parentElement)if(['hidden','clip'].includes(getComputedStyle(p).overflow))a.push(p.className);const box=stage.getBoundingClientRect();return {stage:{width:box.width,height:box.height},front:{width:front.offsetWidth,height:front.offsetHeight},back:{width:back.offsetWidth,height:back.offsetHeight},clippingAncestors:a,contain:img.getAttribute('mode')||getComputedStyle(img).objectFit};}''')
   assert not row['clippingAncestors'],(file,row)
   assert row['front']==row['back'],(file,row)
   assert abs(row['front']['width']-row['stage']['width'])<1.1
   if w==365 and h==814:
    await page.locator('.photo-stage').scroll_into_view_if_needed()
    for angle in [0,45,90,135,180,225,270,315,360]:
     await page.evaluate('a=>{document.querySelector(".photo-front").style.transform=`rotateY(${a}deg)`;document.querySelector(".photo-back").style.transform=`rotateY(${a+180}deg)`}',angle)
     await page.screenshot(path=str(root/'capture0441'/('photo-'+str(angle)+'.png')))
   out.append({'file':file.name,**row})
  await browser.close()
 (root/'photo0441.json').write_text(json.dumps({'scope':'Chromium projection; native 3D acceptance remains pending','cases':out},indent=2));print({'photoWindows':len(out),'failures':0})
asyncio.run(main())
