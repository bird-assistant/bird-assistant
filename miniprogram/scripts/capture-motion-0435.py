"""Record source CSS motion with fictional DOM fixtures; never sends a message or invokes speech."""
import argparse,asyncio,json,subprocess,tempfile
from pathlib import Path
from playwright.async_api import async_playwright
async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory');p.add_argument('output');p.add_argument('--browser',default='/tmp/chromium');a=p.parse_args();root=Path(a.directory).resolve();out=Path(a.output).resolve();out.mkdir(parents=True,exist_ok=True);rows=json.loads((root/'personal-review-manifest.json').read_text());metrics=[]
 with tempfile.TemporaryDirectory(prefix='bird-motion-0435-') as temp:
  async with async_playwright() as pw:
   browser=await pw.chromium.launch(executable_path=a.browser,args=['--no-sandbox','--allow-file-access-from-files'])
   for state,name in [('chat','chat-motion'),('chatVoice','dictation-motion')]:
    context=await browser.new_context(viewport={'width':365,'height':814},record_video_dir=temp,color_scheme='light',reduced_motion='no-preference');page=await context.new_page();row=next(r for r in rows if r['state']==state and r['width']==365 and r['height']==814 and not r.get('safeBottom'));await page.goto((root/row['filename']).as_uri());await page.evaluate('document.fonts.ready');await page.wait_for_timeout(400)
    if state=='chat':
     await page.evaluate("window.motionRows=[...document.querySelectorAll('.message-line')].slice(-3);motionRows.forEach(e=>e.remove())")
     for i in range(3):
      await page.wait_for_timeout(650);await page.evaluate("i=>{document.querySelector('#chat-end').before(motionRows[i]);const e=document.querySelector('.thread-messages');e.scrollTop=e.scrollHeight}",i)
     await page.wait_for_timeout(500);await page.evaluate("()=>{const t=document.querySelector('.chat-input>textarea');t.value='明早一起去湖边看看吗？\\n我带望远镜。\\n你来记录今天的发现。';t.style.height='66px';const e=document.querySelector('.thread-messages');e.scrollTop=e.scrollHeight}");await page.wait_for_timeout(1100)
    else:
     await page.wait_for_timeout(1200);await page.evaluate("()=>{document.querySelector('.dictation-title').textContent='松开转写并发送';const d=document.querySelectorAll('.dictation-directions>div');d.forEach(e=>e.classList.remove('direction-on'));d[2].classList.add('direction-on')}");await page.wait_for_timeout(1000);await page.evaluate("()=>{document.querySelector('.dictation-title').textContent='松开取消';document.querySelector('.dictation-orb').classList.add('dictation-cancel');const d=document.querySelectorAll('.dictation-directions>div');d.forEach(e=>e.classList.remove('direction-on'));d[0].classList.add('direction-on')}");await page.wait_for_timeout(1000)
    metrics.append({'name':name,'animations':await page.evaluate("[...document.getAnimations()].map(a=>({playState:a.playState,timing:a.effect.getComputedTiming().duration}))")});video=page.video;await context.close();src=await video.path();target=out/(name+'.mp4');subprocess.run(['ffmpeg','-y','-loglevel','error','-i',src,'-vf',"pad=ceil(iw/2)*2:ceil(ih/2)*2+28:0:28:color=0x101e19,drawtext=text='Source UI motion / fictional content':fontcolor=white:fontsize=11:x=12:y=8",'-c:v','libx264','-preset','fast','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',str(target)],check=True)
   await browser.close()
 (out/'motion-evidence.json').write_text(json.dumps({'scope':'Actual source CSS rendered with fictional local DOM fixtures. Not native recording, provider output or message delivery. Reduced-motion source rules disable these effects.','captures':metrics},indent=2)+'\n');print(out)
asyncio.run(main())
