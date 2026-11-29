"""Capture implemented 0.4.29 source projections; camera scenes and content are fixtures."""
import argparse
import asyncio
import json
import math
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

def board(files,labels,path,columns):
    pictures=[Image.open(f).convert('RGB') for f in files]
    width=max(p.width for p in pictures)
    height=max(p.height for p in pictures)
    gap,heading=20,56
    out=Image.new('RGB',(columns*(width+gap)+gap,math.ceil(len(files)/columns)*(height+heading)+gap),'#f0f4f0')
    draw=ImageDraw.Draw(out)
    font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15)
    for i,(picture,label) in enumerate(zip(pictures,labels)):
        x=gap+(i%columns)*(width+gap)
        y=gap+(i//columns)*(height+heading)
        draw.text((x,y),label,font=font,fill='#36533e')
        draw.text((x,y+21),'Implemented source / fixture content',font=font,fill='#859486')
        out.paste(picture,(x+(width-picture.width)//2,y+heading-5))
    out.save(path,optimize=True)

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('journal')
    parser.add_argument('studio')
    parser.add_argument('output')
    parser.add_argument('--browser',default='/usr/bin/chromium')
    parser.add_argument('--motion',action='store_true')
    args=parser.parse_args()
    jr,st,out=Path(args.journal).resolve(),Path(args.studio).resolve(),Path(args.output).resolve()
    out.mkdir(parents=True,exist_ok=True)
    journal=json.loads((jr/'journal-review-manifest.json').read_text())
    studio=json.loads((st/'studio-review-manifest.json').read_text())
    shots=[('gallery','journalDeck',365,814),('setup','journalSetup',365,814),('photo-tools','editorPhoto',365,814),('text-tools-phone','editorCaption',365,814),('decorations','editorDecor',365,814),('paper-options','editorPortrait',365,814),('sharing','journalShare',365,814),('sharing-square','journalShareSquare',365,814),('sharing-landscape','journalShareLandscape',365,814),('materials','journalCreateSelected',365,814),('editor-square','editorSquare',365,814),('editor-landscape','editorLandscape',365,814),('text-tools','editorCaption',940,666),('editor-dual','editorPhoto',940,666),('editor-trifold','editorPortrait',1108,776),('ai-trifold','journalAI',1108,776),('landscape-focus','editorFocus',1108,776),('cover-gallery','journalDeck',327,327),('forum-phone','forum',365,814),('forum-dual','forum',940,666),('forum-empty','forumEmpty',365,814),('composer-phone','composePhotos',365,814),('composer-dual','composePhotos',940,666),('forum-writing','postWriting',365,814),('identify-phone','cameraIdle',365,814),('identify-dual','cameraIdle',940,666),('identify-trifold','cameraIdle',1108,776),('identify-audio','cameraAudio',365,814),('identify-tools','cameraTools',365,814),('identify-import','import',365,814),('identify-review','review',365,814),('post-detail','threadedPost',365,814),('publish-settings','publish',365,814),('poll-options','pollOpen',365,814),('poll-search','pollSearch',365,814),('drafts','drafts',365,814),('identify-cover','cameraIdle',327,327)]
    provenance=[]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(reduced_motion='reduce')
        for name,state,w,h in shots:
            is_journal=any(r['state']==state for r in journal)
            rows,root=(journal,jr) if is_journal else (studio,st)
            row=next(r for r in rows if r['state']==state and r['width']==w and r['height']==h)
            await page.set_viewport_size({'width':w,'height':h})
            await page.goto((root/row['filename']).as_uri())
            await page.evaluate('document.fonts.ready')
            assert await page.evaluate('Array.from(document.images).every(e=>!e.src||e.naturalWidth>0)'),name+' has a broken image'
            await page.screenshot(path=str(out/(name+'.png')))
            if name in ['post-detail','publish-settings']:
                await page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
                await page.screenshot(path=str(out/(name+'-lower.png')))
            if name in ['photo-tools','text-tools-phone','paper-options','decorations']:
                await page.locator('.editor-controls').evaluate('(e)=>e.scrollTop=e.scrollHeight')
                await page.screenshot(path=str(out/(name+'-lower.png')))
            provenance.append({'file':name+'.png','source':row['filename'],'window':[w,h]})
        if args.motion:
            row=next(r for r in journal if r['state']=='journalDeck' and r['width']==365 and r['height']==814)
            await page.set_viewport_size({'width':365,'height':814})
            await page.goto((jr/row['filename']).as_uri())
            frames=out/'motion-frames'
            frames.mkdir(exist_ok=True)
            for i in range(60):
                t=(i-10)/20
                progress=0 if t<0 else min(1,t) if t<=1 else max(0,2-t)
                await page.evaluate('''p=>{const frame=document.querySelector('.journal-deck-frame').getBoundingClientRect(),m=deckLayout(frame.width,frame.height,'3:4');[...document.querySelectorAll('.deck-item')].forEach((e,i)=>e.style.cssText='left:50%;width:'+m.deckPaperWidth+'px;height:'+m.deckPreviewHeight+'px;margin-left:-'+m.deckPaperWidth/2+'px;top:'+(m.deckHeight-m.deckPreviewHeight)/2+'px;'+deckPose(i-1,-m.deckPitch*p,m.deckPitch));}''',progress)
                await page.screenshot(path=str(frames/f'{i:03}.png'))
            subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','24','-i',str(frames/'%03d.png'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-crf','23','-movflags','+faststart',str(out/'carousel-corrected.mp4')],check=True)
            for file in frames.glob('*.png'):file.unlink()
            frames.rmdir()
        await browser.close()
    groups=[('journal-board',['gallery','setup','photo-tools','sharing'],['Connected prism faces','Separate setup label','Focused photo editing','Sharing / background stays hidden'],4),('editor-tools-board',['photo-tools','text-tools-phone','decorations'],['Photo controls','Text and typography','Decoration shelf'],3),('forum-identify-board',['forum-phone','composer-phone','identify-phone','identify-audio'],['Field feed','Post composer','Restored translucent camera','Audio clues'],4),('forum-detail-board',['post-detail','publish-settings','poll-options','drafts'],['Post detail and replies','Publication settings','Identification poll','Draft shelf'],4),('wide-board',['editor-dual','ai-trifold','forum-dual','identify-trifold'],['Dual / focused paper and tools','Trifold / vertical related tool','Dual / chronological feed','Trifold / camera and controls'],1)]
    for name,names,labels,columns in groups:board([out/(n+'.png') for n in names],labels,out/(name+'.png'),columns)
    (out/'capture-provenance.json').write_text(json.dumps({'scope':'Actual WXML/WXSS and compiled-controller projections; fixtures and native camera scene are illustrative. Video drives the real carousel pose function; it is not native WeChat footage. Reduced-motion snapshots show the settled layout.','captures':provenance},ensure_ascii=False,indent=2))
    print(json.dumps({'captures':len(provenance),'boards':len(groups),'output':str(out)}))

asyncio.run(main())
