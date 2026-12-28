"""Record taps on the packaged web UI with synthetic local data. No live account."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess
import sys
from base64 import b64decode
from playwright.sync_api import sync_playwright
from tour_progress import init, handler

def shoot(browser,directory):
    p=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,
                       locale='zh-CN',device_scale_factor=2)
    p.route('**/*',handler)
    p.add_init_script(init)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.walk-invite')
    p.set_default_timeout(5000)
    p.evaluate("""()=>{
     document.addEventListener('pointerdown',e=>{
       const spot=document.createElement('i');
       spot.style.cssText='position:fixed;pointer-events:none;z-index:88888;border:2px solid #fff;border-radius:50%;width:32px;height:32px;background:#ffcb54a8;box-shadow:0 0 3px #4329;left:'+(e.clientX-16)+'px;top:'+(e.clientY-16)+'px';
       document.body.appendChild(spot);
       spot.animate([{opacity:1,transform:'scale(.6)'},{opacity:0,transform:'scale(1.8)'}],420).onfinish=()=>spot.remove()
     },true)
    }""")
    p.wait_for_timeout(500)
    log=[]
    s=p.context.new_cdp_session(p)
    def frame(event):
        log.append(event['metadata']['timestamp'])
        (directory/f'{len(log)}.jpg').write_bytes(b64decode(event['data']))
        s.send('Page.screencastFrameAck',{'sessionId':event['sessionId']})
    s.on('Page.screencastFrame',frame)
    s.send('Page.startScreencast',{'format':'jpeg','quality':94,'everyNthFrame':1})
    pause=p.wait_for_timeout
    def tap(key,ms=1600):
        item=p.locator(key if key.startswith('.') else '[data-act="'+key+'"]').first
        item.scroll_into_view_if_needed()
        pause(170)
        item.tap()
        pause(ms)
    pause(1000)
    tap('tour:quick',1900)
    for _ in range(4):tap('.walk-spot',1800)
    tap('.walk-next',750)
    tap('user',840);tap('lib:help',1700)
    tap('tour:2',1300);tap('.walk-next',1200);tap('.walk-next',1250);tap('.walk-next',1650)
    tap('.walk-spot',2400)
    assert p.locator('.flip-target').get_attribute('aria-pressed')=='true'
    tap('.walk-exit',1050)
    tap('tour:0',1550)
    for _ in range(6):tap('.walk-next',1350)
    tap('.walk-next',1350)
    assert not errors,errors
    s.send('Page.stopScreencast')
    p.close()
    assert len(log)>30
    text=''.join(f'file {i+1}.jpg\nduration {max(.001,b-a):.4f}\n' for i,(a,b) in enumerate(zip(log,log[1:]+[log[-1]+1.3])))
    (directory/'frames').write_text(text+f'file {len(log)}.jpg\n')
    print(len(log),'frames, elapsed',log[-1]-log[0],flush=True)

if __name__=='__main__':
    target=Path(sys.argv[1]).resolve()
    with TemporaryDirectory() as folder:
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
            shoot(b,Path(folder))
            b.close()
        subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-i','frames','-an','-vf',
                        'fps=30,format=yuv420p','-c:v','libx264','-threads','3','-preset','fast','-crf','17',
                        '-movflags','+faststart',str(target)],cwd=folder,check=True)
