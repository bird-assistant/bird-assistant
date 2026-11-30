"""Review current source projections; native WeChat layout still needs simulator/device acceptance."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright


async def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directories',nargs='+',type=Path)
    p.add_argument('--output',required=True,type=Path)
    p.add_argument('--theme',default='light',choices=['light','dark'])
    p.add_argument('--browser',default='/usr/bin/chromium')
    p.add_argument('--workers',type=int,default=4)
    a=p.parse_args()
    queue=asyncio.Queue()
    for directory in a.directories:
        for file in directory.glob('*.html'):queue.put_nowait(file.resolve())
    failures=[];count=0;centres=0;groups=0;states=set();routes=set()
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=a.browser,args=['--no-sandbox','--allow-file-access-from-files'])
        async def worker():
            nonlocal count,centres,groups
            page=None;used=0
            try:
                while not queue.empty():
                    if not page or used%40==0:
                        if page:await page.close()
                        page=await browser.new_page(reduced_motion='reduce',color_scheme=a.theme)
                    file=queue.get_nowait();width,height=map(int,file.stem.rsplit('-',1)[-1].split('x'));used+=1
                    await page.set_viewport_size({'width':width,'height':height})
                    await page.goto(file.as_uri());await page.evaluate('document.fonts.ready')
                    result=await page.evaluate('''()=>{
                      const rect=e=>e.getBoundingClientRect(),visible=e=>{const b=rect(e),s=getComputedStyle(e);return b.width>0&&b.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&Number(s.opacity)>0};
                      const cx=r=>r.left+r.width/2,cy=r=>r.top+r.height/2;
                      const withinScroll=e=>{for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/auto|scroll/.test(s.overflowX))return true;}return false;};
                      const errors=[],centres=[];
                      for(const [parent,child]of [['.map-action','.action-icon,.action-spinner'],['.orb','.scan-icon'],['.preview-locate','.locate-stack'],['.record-locate','.locate-stack']])for(const host of document.querySelectorAll(parent)){
                        const item=host.querySelector(child);if(!item||!visible(host)||!visible(item))continue;const h=rect(host),i=rect(item),dx=Math.abs(cx(h)-cx(i)),dy=Math.abs(cy(h)-cy(i));centres.push({parent,dx,dy});if(dx>1||dy>1)errors.push(parent+' contents offset '+dx.toFixed(2)+','+dy.toFixed(2));
                      }
                      let groups=0;
                      for(const host of document.querySelectorAll('.gallery-actions,.color-actions,.publication-actions,.share-actions,.reply-actions,.chat-tools,.sheet-header-fixed')){
                        const buttons=[...host.children].filter(e=>e.tagName==='BUTTON'&&visible(e));if(buttons.length<2)continue;groups++;
                        for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){const x=rect(buttons[i]),y=rect(buttons[j]);if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)errors.push('Overlapping buttons in '+host.className);}
                      }
                      if(document.documentElement.scrollWidth>innerWidth+2)errors.push('Horizontal page overflow');
                      const attention=document.querySelector('.tab-attention');if(attention&&visible(attention)){const owner=attention.closest('button'),icon=owner?.querySelector('.tab-icon'),d=rect(attention),t=rect(owner),i=icon?rect(icon):null;if(!i||d.left<t.left||d.right>t.right||d.top<t.top||cx(d)<=cx(i)||d.top>=cy(i))errors.push('Profile attention dot is detached from My icon');}
                      for(const selector of ['.header','.library-side','.choice-panel','.calendar-panel','.color-dialog','.journal-share'])for(const e of document.querySelectorAll(selector)){
                        if(!visible(e)||withinScroll(e))continue;const b=rect(e);if(b.left< -1||b.right>innerWidth+1||b.top< -1||b.bottom>innerHeight+1)errors.push(selector+' outside available window');
                        if(['.header','.library-side'].includes(selector)&&e.scrollHeight>e.clientHeight+1)errors.push(selector+' exceeds fixed height');
                      }
                      const dots=[...document.querySelectorAll('.deck-dot-hit')].filter(visible);if(dots.length&&dots.length!==3)errors.push('Carousel does not have three visible dots at rest');
                      for(const card of document.querySelectorAll('.gallery-gesture .deck-card'))if(getComputedStyle(card).boxShadow!=='none')errors.push('Gesture card retains a shadow block');
                      return {errors,centres,groups};
                    }''')
                    count+=1;centres+=len(result['centres']);groups+=result['groups'];states.add(file.name.split('-')[0])
                    if result['errors']:failures.append({'file':file.name,'errors':result['errors'],'centres':result['centres']})
                    if count%500==0:print(json.dumps({'reviewed':count,'failures':len(failures)}),flush=True)
            finally:
                if page:await page.close()
        await asyncio.gather(*[worker() for _ in range(a.workers)])
        await browser.close()
    report={'scope':'Source WXML/WXSS projected in Chromium; not native WeChat decoding, fonts, device FPS or hardware emulation. Authored content is fictional.','theme':a.theme,'cases':count,'stateNames':sorted(states),'iconOrStackCentersChecked':centres,'actionGroupsChecked':groups,'failureCount':len(failures),'failures':failures}
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({key:report[key] for key in ['theme','cases','iconOrStackCentersChecked','actionGroupsChecked','failureCount']}))
    if failures:raise SystemExit(1)


if __name__=='__main__':asyncio.run(main())
