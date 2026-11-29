"""Build a standalone card-opening study from implemented feed/detail projections; no native route changes."""
import argparse
import asyncio
import base64
import html
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import unquote,urlparse
from playwright.async_api import async_playwright

def inline_files(value):
    def replace(match):
        file=Path(unquote(urlparse(match.group()).path))
        if not file.is_file():return match.group()
        mime='image/jpeg' if file.suffix in ['.jpg','.jpeg'] else 'image/png'
        return 'data:'+mime+';base64,'+base64.b64encode(file.read_bytes()).decode()
    return re.sub(r'file:///[^\s"\x27)<>]+',replace,value)

async def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('studio',type=Path);p.add_argument('output',type=Path);p.add_argument('--browser',default='/usr/bin/chromium');args=p.parse_args()
    rows=json.loads((args.studio/'studio-review-manifest.json').read_text());args.output.mkdir(parents=True,exist_ok=True)
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        page=await browser.new_page(viewport={'width':365,'height':814},reduced_motion='reduce')
        source={}
        for state in ['forum','threadedPost']:
            row=next(r for r in rows if r['state']==state and r['width']==365 and r['height']==814)
            await page.goto((args.studio/row['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready')
            source[state]=await page.evaluate('''()=>({styles:[...document.querySelectorAll('style')].map(e=>e.outerHTML).join(''),body:document.body.innerHTML.replace(/<script[\\s\\S]*?<\\/script>/g,'')})''')
        feed=inline_files(source['forum']['body']);detail=inline_files(source['threadedPost']['body']);styles=inline_files(source['forum']['styles']+source['threadedPost']['styles'])
        script='''
let mode='card',opened=false,origin;
const detail=document.querySelector('#focus'),back=document.querySelector('#study-back');
window.studyOpen=()=>{if(opened)return;opened=true;origin=document.querySelector('.post-card').getBoundingClientRect();detail.hidden=false;detail.scrollTop=0;back.hidden=false;const box=origin;
 const start=mode==='card'?{clipPath:`inset(${box.top}px ${365-box.right}px ${814-box.bottom}px ${box.left}px round 12px)`,opacity:1}:mode==='lift'?{transform:'translateY(24px) scale(.97)',opacity:0}:{opacity:0};
 detail.animate([start,{clipPath:'inset(0px 0px 0px 0px round 0px)',transform:'translateY(0) scale(1)',opacity:1}],{duration:mode==='card'?420:280,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'});};
window.studyClose=()=>{if(!opened)return;opened=false;back.hidden=true;detail.animate([{opacity:1},{opacity:0}],{duration:180,fill:'both'}).finished.then(()=>{if(!opened)detail.hidden=true;});};
document.querySelector('.forum-scroll').addEventListener('click',e=>{if(e.target.closest('.post-card')&&!e.target.closest('.post-action'))studyOpen();});back.onclick=studyClose;
window.addEventListener('message',e=>{if(e.data?.kind==='mode'){studyClose();mode=e.data.mode;}if(e.data?.kind==='open')studyOpen();if(e.data?.kind==='close')studyClose();});
'''
        demo='<!doctype html><meta charset="utf-8">'+styles+'<style>#focus{position:fixed;inset:0;z-index:500;overflow:auto;background:white}#study-back{position:fixed;left:12px;top:22px;z-index:510;min-height:34px;padding:7px 11px;border:0;border-radius:9px;background:#eff5e9;color:#3c6841;font:12px sans-serif}</style>'+feed+'<div id="focus" hidden>'+detail+'</div><button id="study-back" hidden>‹ Back</button><script>'+script+'</script>'
        credits=(Path(__file__).resolve().parents[1]/'docs/design/journal-0.4.27/fixtures/credits.json').read_text()
        outer='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Forum opening motion study</title><style>body{margin:0;background:#edf3ed;color:#35523a;font:15px system-ui}main{max-width:1040px;margin:auto;padding:24px;display:flex;gap:32px;align-items:flex-start}aside{max-width:340px}h1{font-size:26px}p{line-height:1.7;color:#75876f}button{padding:11px 14px;margin:4px;border:1px solid #cad9c3;border-radius:10px;background:white;color:#38613a;font:13px system-ui;cursor:pointer}button.on{background:#2f6846;color:white}iframe{width:365px;height:814px;border:0;border-radius:14px;background:white;box-shadow:0 12px 40px #29422c20;flex:none}pre{white-space:pre-wrap;font-size:10px;line-height:1.6}details{margin-top:24px}@media(max-width:800px){main{flex-direction:column;padding:12px;align-items:center}aside{max-width:365px}}</style><main><aside><h1>From feed to one story</h1><p>Click a post to compare three opening motions using the implemented feed and detail styling.</p><div id="choices"><button class="on" data-mode="card">A · Card reveal</button><button data-mode="lift">B · Gentle lift</button><button data-mode="fade">C · Quiet fade</button></div><button id="open">Open post</button><button id="close">Return to feed</button><p>This is a motion prototype. It sends no requests and does not publish, vote or react. The Mini Program still uses its existing native route.</p><p>Recommended direction: A on a supported shared-container route; C as the quieter fallback. Native navigation and Back-state integration are separate engineering work.</p><details><summary>Fixture credits</summary><pre>'''+html.escape(credits)+'''</pre></details></aside><iframe title="Implemented forum motion prototype" srcdoc="'''+html.escape(demo,quote=True)+'''"></iframe></main><script>const frame=document.querySelector('iframe');document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('on',x===b));frame.contentWindow.postMessage({kind:'mode',mode:b.dataset.mode},'*');});document.querySelector('#open').onclick=()=>frame.contentWindow.postMessage({kind:'open'},'*');document.querySelector('#close').onclick=()=>frame.contentWindow.postMessage({kind:'close'},'*');</script></html>'''
        path=args.output/'forum-opening-study.html';path.write_text(outer)
        # Record the actual CSS/Web Animations prototype with deterministic animation sampling.
        await page.set_content(demo);await page.evaluate('document.fonts.ready');frames=args.output/'opening-frames';frames.mkdir(exist_ok=True)
        for index in range(54):
            ms=max(0,(index-8)/24*1000)
            if index==8:await page.evaluate('studyOpen()')
            await page.evaluate('''ms=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=ms})''',ms)
            await page.screenshot(path=str(frames/f'{index:03}.png'))
        subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','24','-i',str(frames/'%03d.png'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-crf','23','-movflags','+faststart',str(args.output/'forum-opening-study.mp4')],check=True)
        for file in frames.glob('*.png'):file.unlink()
        frames.rmdir();await browser.close()
    (args.output/'forum-motion-provenance.json').write_text(json.dumps({'scope':'Standalone source-based motion prototype, not native WeChat navigation. No service requests or publication.','sources':['forum','threadedPost'],'selected':'A / card reveal with C / quiet fade as fallback','nativeRouteChanged':False},indent=2)+'\n')
    print(json.dumps({'html':str(path),'video':'forum-opening-study.mp4'}))

asyncio.run(main())
