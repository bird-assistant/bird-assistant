"""Retired 0.4.29 study: its manual driver incorrectly exposed the bin during sharing.
Use review-paper-controller.py, which executes the production Page input handlers.
Historical clips remain marked as superseded in the review documents.
"""
import argparse
import asyncio
import json
import subprocess
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('journal',type=Path);p.add_argument('output',type=Path);p.add_argument('--browser',default='/usr/bin/chromium');args=p.parse_args()
    root=Path(__file__).resolve().parents[1]
    functions=json.loads(subprocess.check_output(['node','-e',"const p=require('./.test-build/services/paper-gesture.js');console.log(JSON.stringify({del:p.paperDeletePose.toString(),fog:p.paperCloudOpacity.toString()}))"],cwd=root,text=True))
    rows=json.loads((args.journal/'journal-review-manifest.json').read_text());args.output.mkdir(parents=True,exist_ok=True)
    def source(state):return (args.journal/next(r['filename'] for r in rows if r['state']==state and r['width']==365 and r['height']==814)).resolve().as_uri()
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(viewport={'width':365,'height':814},reduced_motion='no-preference')
        await page.goto(source('journalShare'));await page.evaluate('document.fonts.ready')
        overlay=await page.evaluate("[...document.querySelectorAll('.modal-backdrop,.journal-share')].map(e=>e.outerHTML).join('')")
        for action,state,count in [('share','journalUp',116),('delete','journalDelete',94)]:
            await page.goto(source(state));await page.evaluate('document.fonts.ready')
            await page.evaluate('''v=>{window.deletePose=eval('('+v.del+')');window.cloudOpacity=eval('('+v.fog+')');const style=document.createElement('style');style.textContent='*{transition:none!important}';document.head.append(style);window.paper=document.querySelector('.deck-active .deck-card');window.cloud=document.querySelector('.paper-cloud');window.bin=document.querySelector('.paper-bin');const b=paper.getBoundingClientRect(),c=cloud?.getBoundingClientRect(),n=bin?.getBoundingClientRect();window.geometry={origin:b.top+b.height*.6,w:b.width,h:b.height,shareY:(c?.bottom||260)-36-b.top-b.height*.6,cloudBottom:c?.bottom||260,deleteX:n?n.left+n.width/2-b.left-b.width/2:0,deleteY:n?n.top+12-b.top-b.height*.6:180};window.overlayNodes=[];}''',functions)
            frames=args.output/(action+'-frames');frames.mkdir(exist_ok=True)
            for index in range(count):
                t=index/24
                await page.evaluate('''v=>{const {t,action,overlay}=v,g=geometry;const p=Math.max(0,Math.min(1,(t-1)/1.2));paper.className='deck-card'+(t>=1?' paper-flight paper-armed':'');paper.style.cssText='';if(cloud)cloud.style.opacity='0';if(bin){bin.style.opacity=t>=1&&p>0?'0.78':'0';bin.classList.toggle('paper-bin-ready',p>=1);}
                  if(t>=1&&t<2.56){if(action==='delete'){paper.style.cssText=deletePose(p,g.deleteX,g.deleteY);if(t>=2.2)paper.style.opacity=String(Math.max(0,1-(t-2.2)/.36));}else{const q=t>=2.2?Math.min(1,(t-2.2)/.36):0,scale=q?.54-(.54-.08)*q:1-.46*p;paper.style.cssText='transform:translateY('+g.shareY*p+'px) rotate('+(-2.8*p)+'deg) scale('+scale+');opacity:'+(1-q);if(cloud)cloud.style.opacity=String(t>=2.2?1:cloudOpacity(g.origin,g.h,g.w,g.shareY,p,g.cloudBottom));}}
                  if(t>=2.56){paper.className='deck-card paper-flight paper-hidden';if(cloud)cloud.style.opacity='0';if(bin)bin.style.opacity='0';if(action==='share'&&t<4&&!overlayNodes.length){const holder=document.createElement('div');holder.innerHTML=overlay;overlayNodes=[...holder.children];overlayNodes.forEach(e=>document.body.append(e));}}
                  if(action==='share'&&t>=4){overlayNodes.forEach(e=>e.remove());overlayNodes=[];paper.className='deck-card paper-flight paper-returning';paper.style.cssText='';}
                  document.getAnimations().forEach(a=>{a.pause();a.currentTime=(action==='share'&&t>=4&&a.animationName==='paper-return')?(t-4)*1000:t*1000;});
                }''',{'t':t,'action':action,'overlay':overlay})
                await page.screenshot(path=str(frames/f'{index:03}.png'))
            subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','24','-i',str(frames/'%03d.png'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-crf','23','-movflags','+faststart',str(args.output/('paper-'+action+'-study.mp4'))],check=True)
            for file in frames.glob('*.png'):file.unlink()
            frames.rmdir()
        await browser.close()
    (args.output/'paper-motion-provenance.json').write_text(json.dumps({'scope':'Source motion study using the implemented paperDeletePose, paperCloudOpacity, CSS, bitmap pages and measured DOM bin mouth. No native share operation, file deletion or OS confirmation is recorded. Controller hold/hidden/return/fold behavior is covered by unit tests.','holdSeconds':1,'sharedPaperHiddenUntilDismissal':True,'nativeActionsPerformed':False},indent=2)+'\n')
    print(json.dumps({'clips':['paper-share-study.mp4','paper-delete-study.mp4']}))

raise SystemExit('Retired inaccurate driver. Use review-paper-controller.py with freshly measured source projections.')
