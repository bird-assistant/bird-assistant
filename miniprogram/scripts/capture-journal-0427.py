"""Capture source projections and a carousel drag/cancel motion study (not a native recording)."""
import argparse,asyncio,json,math,subprocess
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright

def board(images,destination,labels,columns=4):
    pictures=[Image.open(p).convert('RGB') for p in images]
    cell_w=max(i.width for i in pictures);cell_h=max(i.height for i in pictures);gap=20;head=70
    out=Image.new('RGB',(columns*cell_w+(columns+1)*gap,math.ceil(len(pictures)/columns)*(cell_h+head)+gap),'#eef3ef')
    draw=ImageDraw.Draw(out);font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',16)
    for n,(picture,label) in enumerate(zip(pictures,labels)):
        x=gap+(n%columns)*(cell_w+gap);y=gap+(n//columns)*(cell_h+head)
        draw.text((x,y),label,fill='#284d38',font=font);draw.text((x,y+25),'Source projection / fixture content',fill='#7f9184',font=font)
        out.paste(picture,(x+(cell_w-picture.width)//2,y+55))
    out.save(destination,optimize=True)

async def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('journal');p.add_argument('map');p.add_argument('output');p.add_argument('--browser',default='/usr/bin/chromium');p.add_argument('--motion',action='store_true');args=p.parse_args()
    root=Path(args.journal).resolve();maps=Path(args.map).resolve();out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
    captures=[('phone-gallery','journalDeck',365,814),('phone-materials','journalCreateSelected',365,814),('phone-setup','journalSetup',365,814),('phone-editor','editorPortrait',365,814),('phone-elements','editorPhoto',365,814),('phone-more','journalMore',365,814),('phone-share','journalShare',365,814),('phone-crop','editorCrop',365,814),('phone-empty','journalEmpty',365,814),('cover-gallery','journalDeck',327,327),('dual-editor','editorPhoto',940,666),('dual-setup','journalSetup',940,666),('trifold-focus','editorFocus',1108,776),('trifold-editor','editorPortrait',1108,776),('trifold-ai','journalAI',1108,776),('trifold-crop','editorCrop',1108,776)]
    evidence=[]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(reduced_motion='reduce')
        for label,kind,w,h in captures:
            files=sorted(root.glob(kind+'-*-'+str(w)+'x'+str(h)+'.html'))
            if not files:raise RuntimeError('Missing '+kind+' '+str(w)+'x'+str(h))
            await page.set_viewport_size({'width':w,'height':h});await page.goto(files[0].as_uri());await page.evaluate('document.fonts.ready');assert await page.evaluate('Array.from(document.images).every(i=>!i.src||i.naturalWidth>0)'), label+' has a broken image';await page.screenshot(path=str(out/(label+'.png')))
            if label=='phone-elements':
                await page.locator('.editor-controls').evaluate('(e)=>e.scrollTop=e.scrollHeight');await page.screenshot(path=str(out/'phone-elements-bottom.png'))
            evidence.append({'file':label+'.png','source':files[0].name,'window':[w,h]})
        for label,kind,w,h in [('phone-map','mapBHome',365,814),('dual-map-compact','mapBHome',940,666),('dual-map-expanded','mapBRecords',940,666),('trifold-map-expanded','mapBRecords',1108,776)]:
            files=sorted(maps.glob(kind+'-*-'+str(w)+'x'+str(h)+'.html'));await page.set_viewport_size({'width':w,'height':h});await page.goto(files[0].as_uri());await page.evaluate('document.fonts.ready');assert await page.evaluate('Array.from(document.images).every(i=>!i.src||i.naturalWidth>0)'), label+' has a broken image';await page.screenshot(path=str(out/(label+'.png')))
            evidence.append({'file':label+'.png','source':files[0].name,'window':[w,h]})
        if args.motion:
            frames=out/'motion-frames';frames.mkdir(exist_ok=True)
            await page.set_viewport_size({'width':390,'height':844});file=sorted(root.glob('journalDeck-*-390x844.html'))[0];await page.goto(file.as_uri());await page.evaluate('document.fonts.ready')
            for i in range(60):
                t=(i-10)/20;progress=0 if t<0 else (min(1,t) if t<=1 else max(0,2-t))
                await page.evaluate('''p=>{const frame=document.querySelector('.journal-deck-frame').getBoundingClientRect(),m=deckLayout(frame.width,frame.height,'3:4');[...document.querySelectorAll('.deck-item')].forEach((e,i)=>{e.style.cssText='left:50%;width:'+m.deckPaperWidth+'px;height:'+m.deckPreviewHeight+'px;margin-left:-'+m.deckPaperWidth/2+'px;top:'+(m.deckHeight-m.deckPreviewHeight)/2+'px;'+deckPose(i-1,-m.deckPitch*p,m.deckPitch);});}''',progress)
                await page.screenshot(path=str(frames/(f'{i:03}.png')))
            subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','24','-i',str(frames/'%03d.png'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-crf','23','-movflags','+faststart',str(out/'carousel-drag-return.mp4')],check=True)
            for f in frames.glob('*.png'):f.unlink()
            frames.rmdir()
        await browser.close()
    board([out/(s+'.png') for s in ['phone-gallery','phone-materials','phone-setup','phone-editor']],out/'phone-board.png',['01 / Paper carousel','02 / Select material','03 / Style and ratio','04 / Airy Studio editor'])
    board([out/(s+'.png') for s in ['dual-editor','trifold-ai','trifold-focus']],out/'wide-board.png',['940 x 666 / Canvas and inspector','1108 x 776 / Canvas and related tool','1108 x 776 / Whole-window focus'],columns=1)
    board([out/(s+'.png') for s in ['phone-map','dual-map-expanded']],out/'map-board.png',['Phone / Panel meets tab bar','Dual width / Search left, results right'],columns=2)
    (out/'capture-provenance.json').write_text(json.dumps({'scope':'Actual WXML/WXSS with compiled-controller geometry and credited fixture photographs. Basemap and native chrome are illustrative. The video drives the same pure carousel pose function; it is not native WeChat footage.','captures':evidence},ensure_ascii=False,indent=2))
    print(json.dumps({'captures':len(evidence),'output':str(out)}))

asyncio.run(main())
