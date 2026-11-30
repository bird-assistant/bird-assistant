import asyncio,json,argparse
from pathlib import Path
from playwright.async_api import async_playwright
from PIL import Image,ImageDraw
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',type=Path)
parser.add_argument('--browser',required=True)
args=parser.parse_args()
root=args.source.resolve()
out=root/'capture0441';out.mkdir(exist_ok=True)
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
  page=await browser.new_page(viewport={'width':365,'height':814},device_scale_factor=1,reduced_motion='reduce')
  records=[]
  for state,category in [('mapBird','map'),('mapBirdPlaces','map'),('mapTripDay','map'),('mapTripNight','map'),('mapTripNearby','map'),('noteList','personal'),('personalPlaces','personal'),('personalSettings','personal'),('accountPrivacy','personal'),('backupReady','personal'),('growth','personal')]:
   file=next((root/('layout0441-'+category)).glob(state+'-*365x814.html'))
   await page.goto(file.as_uri());await page.evaluate('document.fonts.ready');await page.wait_for_timeout(150)
   if state=='mapBird':await page.locator('.species-tabs').scroll_into_view_if_needed()
   if state=='mapBirdPlaces':await page.locator('.species-tabs').scroll_into_view_if_needed()
   if state=='mapTripNearby':await page.locator('.nearby-explorer').scroll_into_view_if_needed()
   path=out/(state+'.png');await page.screenshot(path=str(path))
   records.append({'state':state,'image':path.name,'overflow':await page.evaluate('document.documentElement.scrollWidth>innerWidth')})
  await browser.close()
  for name,states in [('bird-trip',['mapBird','mapBirdPlaces','mapTripDay','mapTripNight','mapTripNearby']),('tools',['noteList','personalPlaces','personalSettings','accountPrivacy','backupReady','growth'])]:
   board=Image.new('RGB',(365*len(states),844),'#edf1ed');draw=ImageDraw.Draw(board)
   for i,state in enumerate(states):draw.text((i*365+10,8),state,fill='#244c38');board.paste(Image.open(out/(state+'.png')),(i*365,30))
   board.save(out/(name+'.jpg'),quality=90)
  (out/'manifest.json').write_text(json.dumps(records,indent=2))
asyncio.run(main())
