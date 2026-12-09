import {inspectProjection} from './projection-audit-0489.mjs';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),playwright=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const input=resolve(process.env.BIRD_COMPAT_HTML||''),out=resolve(process.env.BIRD_COMPAT_OUT||'compatibility-review');
const engines=(process.env.BIRD_COMPAT_ENGINES||'chromium,webkit').split(','),capture=process.env.BIRD_COMPAT_CAPTURE==='1',scroll=process.env.BIRD_COMPAT_SCROLL==='1',font=Number(process.env.BIRD_COMPAT_FONT||1);
const files=readdirSync(input).filter(f=>f.endsWith('.html'));if(!files.length)throw Error('No actual-source HTML.');
const settle=async page=>{await page.evaluate(()=>document.fonts.ready);await page.evaluate(()=>{for(const a of document.getAnimations())if(Number.isFinite(a.effect?.getTiming().iterations))try{a.finish();}catch{}});};
for(const engine of engines){
 if(!['chromium','webkit'].includes(engine))throw Error('Unsupported engine');
 const browser=await playwright[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.BIRD_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--allow-file-access-from-files']}:{} )});
 const context=await browser.newContext({deviceScaleFactor:1}),results=[],presses=[];await context.route(/^https?:/,route=>route.abort());let cursor=0,completed=0;
 mkdirSync(resolve(out,engine),{recursive:true});
 async function worker(){
  while(cursor<files.length){
   const file=files[cursor++],html=readFileSync(resolve(input,file),'utf8'),dims=html.match(/name="bird-projection-window" content="(\d+)x(\d+)"/)||file.match(/-(\d+)x(\d+)\.html$/),width=Number(dims?.[1]),height=Number(dims?.[2]),visibleHeight=Math.min(height,Number(html.match(/name="bird-visible-height" content="(\d+)"/)?.[1])||height),route=html.match(/name="bird-source-route" content="([^"]+)"/)?.[1],stem=file.slice(0,-5),page=await context.newPage();
   const base={file,route,engine,width,height,visibleHeight,fontScale:font};
   try{
    await page.setViewportSize({width,height});await page.goto(pathToFileURL(resolve(input,file)).href);await settle(page);
    if(font!==1)await page.evaluate(scale=>{
     const measured=[...document.querySelectorAll('*')].filter(n=>n.matches('input,textarea')||[...n.childNodes].some(c=>c.nodeType===Node.TEXT_NODE&&c.textContent.trim())).map(n=>{const s=getComputedStyle(n);return {n,font:parseFloat(s.fontSize),line:parseFloat(s.lineHeight)};});
     for(const m of measured)if(m.font>0){m.n.style.fontSize=m.font*scale+'px';if(Number.isFinite(m.line))m.n.style.lineHeight=m.line*scale+'px';}
    },font);
    const take=async suffix=>{const audit=await page.evaluate(inspectProjection,{visibleHeight});results.push({...base,state:stem+suffix,...audit});if(capture)await page.screenshot({path:resolve(out,engine,stem+suffix+'.jpg'),type:'jpeg',quality:85,clip:{x:0,y:0,width,height:visibleHeight}});};
    await take('');
    if(scroll){
     const targets=await page.evaluate(visibleHeight=>{
      const rootLocked=[document.documentElement,document.body].some(n=>/hidden|clip/.test(getComputedStyle(n).overflowY));
      return [...new Set([document.scrollingElement,...document.querySelectorAll('*')])].filter(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return r.top<visibleHeight&&r.bottom>0&&n.scrollHeight>n.clientHeight+16&&n.clientHeight>40&&r.width>20&&(n===document.scrollingElement?!rootLocked:/auto|scroll/.test(s.overflowY));}).slice(0,4).map((n,index)=>{n.dataset.compatScroll=String(index);return {index,max:n.scrollHeight-n.clientHeight};});
     },visibleHeight);
     for(const target of targets)for(const fraction of [.5,1]){
      await page.evaluate(({index,fraction})=>{for(const n of document.querySelectorAll('[data-compat-scroll]'))n.scrollTop=0;const n=document.querySelector('[data-compat-scroll="'+index+'"]');if(n)n.scrollTop=(n.scrollHeight-n.clientHeight)*fraction;},{index:target.index,fraction});
      await page.evaluate(()=>new Promise(requestAnimationFrame));await take('--scroll-'+target.index+'-'+(fraction===1?'end':'middle'));
     }
     await page.evaluate(()=>{for(const n of document.querySelectorAll('[data-compat-scroll]'))n.scrollTop=0;});
    }
    const feedback=await page.evaluate(async visibleHeight=>{
     const buttons=[...document.querySelectorAll('button')].filter(n=>{const r=n.getBoundingClientRect();return !n.disabled&&r.top>=0&&r.bottom<=visibleHeight&&r.width>=20&&r.height>=20&&(n.getAttribute('hover-class')||n.getAttribute('data-wx-hover-class'))&&!n.closest('.projection-page-view[aria-role="img"]');}).slice(0,6),results=[];
     for(const n of buttons){const name=n.getAttribute('hover-class')||n.getAttribute('data-wx-hover-class');if(name==='none')continue;const nodes=[n,...n.querySelectorAll('*')].slice(0,16),before=nodes.map(x=>{const s=getComputedStyle(x);return [s.opacity,s.transform,s.backgroundColor,s.color];});n.classList.add(name);await new Promise(requestAnimationFrame);for(const a of document.getAnimations())if(Number.isFinite(a.effect?.getTiming().iterations))try{a.finish();}catch{}const changed=nodes.some((x,i)=>{const s=getComputedStyle(x);return [s.opacity,s.transform,s.backgroundColor,s.color].some((v,j)=>v!==before[i][j]);});results.push({label:(n.innerText||n.getAttribute('aria-label')||'').slice(0,60),className:name,changed});n.classList.remove(name);}
     return results;
    },visibleHeight);
    presses.push({...base,checks:feedback});
    if(process.env.BIRD_COMPAT_REDUCED==='1'){
     await page.emulateMedia({reducedMotion:'reduce'});await settle(page);const infinite=await page.evaluate(()=>document.getAnimations().filter(a=>a.effect?.getTiming().iterations===Infinity).length);results.push({...base,state:stem+'--reduced',reducedMotion:true,infiniteAnimations:infinite});
    }
   }catch(error){results.push({...base,state:stem,error:String(error)});}finally{await page.close();completed++;if(completed%40===0)console.log(JSON.stringify({engine,completed,total:files.length}));}
  }
 }
 try{await Promise.all(Array.from({length:Number(process.env.BIRD_COMPAT_WORKERS)||4},worker));}
 finally{
  const summary={engine,engineVersion:browser.version(),playwrightVersion:require('playwright/package.json').version,sourceFiles:files.length,observations:results.length,routes:[...new Set(results.map(x=>x.route))],small:results.filter(x=>x.small?.length).length,clipped:results.filter(x=>x.clipped?.length).length,overlap:results.filter(x=>x.overlap?.length).length,icons:results.filter(x=>x.icons?.length).length,missing:results.filter(x=>x.missing?.length).length,fidelity:results.filter(x=>x.fidelity?.length).length,errors:results.filter(x=>x.error).length,pressChecks:presses.reduce((s,p)=>s+p.checks.length,0),noDeclaredFeedbackChange:presses.flatMap(p=>p.checks.filter(c=>!c.changed).map(c=>({file:p.file,...c}))).length,fontScale:font};
  writeFileSync(resolve(out,engine,'audit.json'),JSON.stringify({basis:'Production controllers/WXML/WXSS with controlled fixtures. Chromium/WebKit source review, not native WeChat/iPhone acceptance. Font scaling is synthetic stress, not an OS text-setting emulation.',summary,results,presses},null,2)+'\n');console.log(JSON.stringify(summary));await context.close();await browser.close();
 }
}

