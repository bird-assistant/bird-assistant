"""Record actual journal Page states projected through the current WXML/WXSS. No invented poses."""
import argparse
import asyncio
import json
import os
import subprocess
from pathlib import Path
from playwright.async_api import async_playwright

MORPH = r"""({html,time})=>{
 const advance=()=>{for(const a of document.getAnimations()){if(!window.births.has(a))window.births.set(a,time);a.pause();a.currentTime=time-window.births.get(a);}};
 advance();
 const source=new DOMParser().parseFromString(html,'text/html');source.querySelectorAll('script').forEach(e=>e.remove());
 const key=n=>n.nodeType===3?'#text':n.tagName+'|'+(n.getAttribute('data-id')||n.querySelector(':scope > .deck-card')?.getAttribute('data-id')||n.classList[0]||'');
 function morph(old,fresh){
  if(old.nodeType===3){if(old.textContent!==fresh.textContent)old.textContent=fresh.textContent;return;}
  for(const a of [...old.attributes])if(!fresh.hasAttribute(a.name))old.removeAttribute(a.name);
  for(const a of fresh.attributes)if(old.getAttribute(a.name)!==a.value)old.setAttribute(a.name,a.value);
  let cursor=old.firstChild;
  for(const next of [...fresh.childNodes]){
   let found=cursor;while(found&&key(found)!==key(next))found=found.nextSibling;
   if(!found){found=next.cloneNode(true);old.insertBefore(found,cursor);}else if(found!==cursor)old.insertBefore(found,cursor);
   morph(found,next);cursor=found.nextSibling;
  }
  while(cursor){const next=cursor.nextSibling;cursor.remove();cursor=next;}
 }
 morph(document.body,source.body);
 for(const image of document.querySelectorAll('.projection-journal-page')){const parent=image.parentElement;image.style.transform='scale('+(parent.classList.contains('deck-bitmap')?Math.max:Math.min)(parent.clientWidth/image.offsetWidth,parent.clientHeight/image.offsetHeight)+')';}
 for(const b of document.querySelectorAll('.sheet-measure')){const id=b.getAttribute('data-sheet-id'),h=[...document.querySelectorAll('.sheet-header-fixed')].find(e=>e.getAttribute('data-sheet-id')===id);b.parentElement.style.height=Math.max(24,Math.min(b.scrollHeight,innerHeight-(h?.getBoundingClientRect().height||72)-32))+'px';}
 void document.body.offsetHeight;advance();
}"""

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('calibration',type=Path);parser.add_argument('output',type=Path)
    parser.add_argument('--browser',default='/tmp/chromium');parser.add_argument('--width',type=int,default=365);parser.add_argument('--height',type=int,default=814);parser.add_argument('--checks-only',action='store_true');args=parser.parse_args()
    root=Path(__file__).resolve().parents[1];args.output.mkdir(parents=True,exist_ok=True)
    profile=args.calibration/'profile.json';profile.write_text(json.dumps({'profiles':[{'id':'replay','width':args.width,'height':args.height}]}))
    findings=[]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(viewport={'width':args.width,'height':args.height},reduced_motion='no-preference')
        rows=json.loads((args.calibration/'journal-review-manifest.json').read_text())
        def source_row(state):return next(r for r in rows if r['state']==state and r['width']==args.width and r['height']==args.height and not r.get('safeBottom'))
        await page.goto((args.calibration/source_row('journalArmed')['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready')
        rectangles=await page.evaluate("""Object.fromEntries(['.library-heading','.library-tools-button','.deck-active .deck-card','.paper-bin','.journal-deck-frame','.paper-share-hint'].map(s=>{const b=document.querySelector(s).getBoundingClientRect();return [s,{left:b.left,top:b.top,width:b.width,height:b.height,bottom:b.bottom}]}))""")
        rectangles['window']={'width':args.width,'height':args.height}
        (args.calibration/'measure.json').write_text(json.dumps(rectangles))
        initial=(args.calibration/source_row('journalDeck')['filename']).with_suffix('.data.json')
        for action in ['carousel','share','delete']:
            capture=args.calibration/(action+'.json')
            subprocess.run(['node','scripts/record-paper-controller.cjs',str(initial),str(args.calibration/'measure.json'),action,str(capture)],cwd=root,check=True)
            replay=json.loads(capture.read_text());html_dir=args.calibration/(action+'-html')
            env={**os.environ,'BIRD_LAYOUT_PROFILES':str(profile),'BIRD_LAYOUT_OUT':str(html_dir),'BIRD_REPLAY_STATES':str(capture)}
            subprocess.run(['node','scripts/review-phone-layouts.mjs','--journal-review'],cwd=root,env=env,check=True,stdout=subprocess.DEVNULL)
            source=lambda state:html_dir/f'journalReplay{state}-replay-{args.width}x{args.height}.html'
            await page.goto(source(0).resolve().as_uri());await page.evaluate('document.fonts.ready');await page.evaluate('window.births=new WeakMap()')
            frames=args.calibration/(action+'-frames')
            if not args.checks_only:frames.mkdir(exist_ok=True)
            endpoint_time=None
            for index,frame in enumerate(replay['frames']):
                data=replay['states'][frame['state']]['data']
                await page.evaluate(MORPH,{'html':source(frame['state']).read_text(),'time':frame['time']})
                result=await page.evaluate(r"""d=>{
                  const visible=e=>!!e&&getComputedStyle(e).visibility!=='hidden'&&Number(getComputedStyle(e).opacity)>.01;
                  const box=e=>e?.getBoundingClientRect();
                  const card=document.querySelector('.deck-active .deck-card'),hint=document.querySelector(d.paperDragDown?'.deck-position':'.paper-share-hint'),bin=document.querySelector('.paper-bin');
                  const a=box(card),b=box(hint);return {paper:visible(card),caption:visible(document.querySelector('.gallery-caption'))||visible(document.querySelector('.gallery-action-rail')),bin:visible(bin),background:[...document.querySelectorAll('.deck-item:not(.deck-active)')].some(visible),overlap:!!(a&&b&&visible(card)&&visible(hint)&&hint.textContent.trim()&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top),phase:d.paperPhase,shareOpen:d.shareOpen};
                }""",data)
                if action=='share' and result['bin']:raise AssertionError('Upward sharing exposed the bin')
                if data['paperPhase'] and data['paperPhase']!='returning' and result['background']:raise AssertionError('Inactive journal exposed during an operation')
                if data['paperPhase']=='hidden' and result['paper']:raise AssertionError('Focused paper exposed before dismissal')
                if data['paperPhase'] and data['paperPhase']!='returning' and result['caption']:raise AssertionError('Gallery caption exposed during an operation')
                if action=='share' and data['paperDragProgress']>=1 and data['paperPhase']=='armed':
                    if endpoint_time is None:endpoint_time=frame['time']
                    if frame['time']-endpoint_time>=150 and result['paper']:raise AssertionError('Stopped cover remains visible after the 90ms drag easing settles')
                if result['overlap']:raise AssertionError(f'{action} hint overlaps the paper at {frame["time"]}')
                findings.append({'action':action,'time':round(frame['time']),**result})
                if not args.checks_only:await page.screenshot(path=str(frames/f'{index:03}.png'))
                if not args.checks_only and index in [0,30,48,53,60,72,98,107]:await page.screenshot(path=str(args.output/f'{action}-{index:03}.png'))
            if not args.checks_only:
                subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','24','-i',str(frames/'%03d.png'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-crf','23','-movflags','+faststart',str(args.output/f'{action}-controller.mp4')],check=True)
                for f in frames.glob('*.png'):f.unlink()
                frames.rmdir()
        await browser.close()
    (args.output/'controller-replay.json').write_text(json.dumps({'scope':'Actual compiled Page touch handlers, 1s hold, input drag and timer-driven departure/return. Current WXML/WXSS with measured browser rectangles. wx storage is in memory; native deletion confirmation is simulated and cancelled. Sharing destinations and native WeChat rendering still require device acceptance. Replaces the hand-authored 0.4.29 clips.','frames':findings},indent=2)+'\n')
    print(json.dumps({'clips':['carousel-controller.mp4','share-controller.mp4','delete-controller.mp4'],'frames':len(findings)}))

asyncio.run(main())
