// Inspect production WXML/WXSS projections. This does not emulate native WeChat.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {settleProjection} from './projection-ready-04104.mjs';
import {assertProjectionStyleIsolation} from './projection-style-scope.mjs';
import {inspectProjection} from './projection-audit-0489.mjs';
const require=createRequire(import.meta.url);
const {webkit}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const input=resolve(process.env.BIRD_REVIEW_HTML),out=resolve(process.env.BIRD_REVIEW_OUT);
mkdirSync(out,{recursive:true});
const mimes={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.mp4':'video/mp4','.wav':'audio/wav','.mp3':'audio/mpeg'};
const assets=new Map();
function embedded(html){return html.replace(/file:\/\/\/[^"'()<>\r\n]+/g,url=>{
  const file=fileURLToPath(url),mime=mimes[extname(file).toLowerCase()];if(!mime)return url;
  if(!assets.has(file))assets.set(file,'data:'+mime+';base64,'+readFileSync(file).toString('base64'));
  return assets.get(file);
});}
const browser=await webkit.launch({headless:true}),rows=[];
const styleProbe=await browser.newPage();await assertProjectionStyleIsolation(styleProbe);await styleProbe.close();
const allFiles=readdirSync(input).filter(f=>f.endsWith('.html')).sort();
const start=Number(process.env.BIRD_REVIEW_START||0),limit=Number(process.env.BIRD_REVIEW_LIMIT||allFiles.length);
const selectedFiles=process.env.BIRD_REVIEW_FILES?.split(',');const files=allFiles.slice(start,start+limit).filter(f=>!selectedFiles||selectedFiles.includes(f));let cursor=0,completed=0;
try{
 async function worker(){
  let page,used=0;
  try{while(cursor<files.length){
   const file=files[cursor++];
   if(!page||used>=20){if(page)await page.close();page=await browser.newPage({deviceScaleFactor:1});await page.route(/^https?:/,route=>route.abort());used=0;}
   used++;
   const html=readFileSync(resolve(input,file),'utf8');
   const size=html.match(/name="bird-projection-window" content="(\d+)x(\d+)"/);
   const width=Number(size?.[1]),height=Number(size?.[2]);
   const visibleHeight=Math.min(height,Number(html.match(/name="bird-visible-height" content="(\d+)"/)?.[1])||height);
   const row={file,width,height,visibleHeight,route:html.match(/name="bird-source-route" content="([^"]+)"/)?.[1]};
   try{
    await page.setViewportSize({width,height});await page.goto(pathToFileURL(resolve(input,file)).href);row.fontReadiness=await page.evaluate(settleProjection);
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})));for(const a of document.getAnimations())if(Number.isFinite(a.effect?.getTiming().iterations))a.finish();window.scrollTo(0,0);if(typeof scrollNativeTargets==='function')scrollNativeTargets();});
    if(await page.locator('video').count()){
     row.videoPlayback=await page.evaluate(async()=>{const v=document.querySelector('video');v.muted=true;let failure;v.play().catch(e=>failure=String(e));for(let i=0;i<100&&(!v.videoWidth||v.currentTime<.08)&&!failure;i++)await new Promise(r=>setTimeout(r,30));v.pause();return {ready:v.readyState,advanced:v.currentTime>.08,time:v.currentTime,width:v.videoWidth,height:v.videoHeight,duration:Number.isFinite(v.duration)?v.duration:null,error:failure||v.error?.message||null,cornerRadius:getComputedStyle(v).borderTopLeftRadius};});
    }
    row.nativeScrollTargets=await page.evaluate(()=>[...document.querySelectorAll('wx-scroll-view[scroll-into-view]')].map(n=>({target:n.getAttribute('scroll-into-view'),top:n.scrollTop})));
    row.initial=await page.evaluate(inspectProjection,{visibleHeight});
    row.mediaControlIssues=await page.evaluate(()=>{
     const issues=[],overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1;
     for(const card of document.querySelectorAll('.evidence-item')){
      const box=card.getBoundingClientRect(),buttons=[...card.querySelectorAll('.review-check,.evidence-remove')];
      for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++)if(overlap(buttons[i].getBoundingClientRect(),buttons[j].getBoundingClientRect()))issues.push('selection and removal touch areas overlap');
      for(const button of buttons){const r=button.getBoundingClientRect();if(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1)issues.push('media action extends outside its card');if(r.width<43.5||r.height<43.5)issues.push('media action below 44px');}
      const image=card.querySelector(':scope>button:first-child>img');if(image){const r=image.getBoundingClientRect(),p=image.parentElement.getBoundingClientRect();if(r.left<p.left-1||r.right>p.right+1)issues.push('thumbnail exceeds preview width');}
      const scroll=card.closest('wx-scroll-view');if(scroll&&box.height>scroll.clientHeight+1)issues.push('card taller than horizontal scroll viewport');
     }
     return [...new Set(issues)];
    });
    row.mediaLayout=await page.evaluate(()=>{
     const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
     const cards=[...document.querySelectorAll('.evidence-item')].map(n=>({card:rect(n),thumb:rect(n.querySelector('.evidence-thumb')),name:n.querySelector('.evidence-name')?.innerText,remove:rect(n.querySelector('.evidence-remove'))}));
     const photo=document.querySelector('.review-photo-stage'),img=photo?.querySelector('img'),video=document.querySelector('.review-video'),legend=document.querySelector('.review-target-legend');
     const players=[...document.querySelectorAll('.review-audio-player')].map(n=>{const rail=n.querySelector('.audio-rail'),knob=n.querySelector('.audio-knob'),play=n.querySelector('.audio-play'),range=n.querySelector('input[type=range]'),a=rect(rail),b=rect(knob),c=rect(play);return {paired:n.classList.contains('paired-player'),rail:a,knob:b,play:c,value:Number(range?.value)||0,zeroOffset:b.x+b.width/2-a.x,verticalOffset:b.y+b.height/2-(c.y+c.height/2)};});
     const problems=[];for(const item of cards){if(Math.abs(item.card.width-112)>1||Math.abs(item.card.height-184)>1)problems.push('attachment card size');if(Math.abs(item.thumb.width-96)>1||Math.abs(item.thumb.height-64)>1)problems.push('attachment thumb ratio');}
     if(photo&&players.some(p=>!p.paired))problems.push('photo has an unrelated primary audio player');
     if(img&&Math.abs(rect(img).height-rect(img).width*img.naturalHeight/img.naturalWidth)>1)problems.push('whole photo ratio');
     if(photo&&img&&Math.abs(rect(photo).height-rect(img).height)>1)problems.push('whole photo frame retains an unrelated height');
     if(photo&&legend&&rect(legend).y<rect(photo).y+rect(photo).height-1)problems.push('target label covers photo');
     for(const p of players){if(p.value===0&&Math.abs(p.zeroOffset)>1)problems.push('zero thumb not at start');if(Math.abs(p.verticalOffset)>1)problems.push('rail and play not centered');}
     return {cards,photo:photo&&rect(photo),natural:img&&{width:img.naturalWidth,height:img.naturalHeight},legend:legend&&rect(legend),video:video&&rect(video),players,problems:[...new Set(problems)]};
    });
    row.paperFidelity=await page.evaluate(()=>{const nodes=[...document.querySelectorAll('.projection-journal-page *')],brokenAttributes=[],colorMismatches=[];for(const n of nodes){for(const a of n.getAttributeNames())if(!/^(class|style|src|alt|id|aria-.*|data-.*)$/.test(a))brokenAttributes.push(a);if(n.style.color&&getComputedStyle(n).color!==n.style.color)colorMismatches.push({text:n.textContent?.trim().slice(0,50),declared:n.style.color,computed:getComputedStyle(n).color});}return{nodes:nodes.length,brokenAttributes:[...new Set(brokenAttributes)],colorMismatches};});
    row.unloaded=await page.locator('img').evaluateAll(nodes=>nodes.filter(img=>!img.complete||!img.naturalWidth).map(img=>({className:img.className,source:img.getAttribute('src')?.slice(0,100)})));
    const originalScroll=await page.evaluate(()=>[document.scrollingElement,...document.querySelectorAll('*')].map((n,index)=>({index,top:n?.scrollTop||0,left:n?.scrollLeft||0})));
    // Scroll each enabled source control into its own scroll path, then test its centre.
    // Offscreen/overlaid controls are retained as findings, not silently excluded.
    row.reachability=await page.evaluate(visibleHeight=>{
     const nodes=[...document.querySelectorAll('button,input,textarea')].filter(n=>!n.disabled&&n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0&&!n.closest('.projection-page-view[aria-role="img"]'));
     const baseline=[document.scrollingElement,...document.querySelectorAll('*')].map(n=>[n,n?.scrollTop||0,n?.scrollLeft||0]);
     return nodes.map(n=>{
      for(const [node,top,left] of baseline){if(node){node.scrollTop=top;node.scrollLeft=left;}}
      n.scrollIntoView({block:'nearest',inline:'nearest'});const r=n.getBoundingClientRect();
      let left=0,right=innerWidth,top=0,bottom=visibleHeight;
      for(let p=n.parentElement;p;p=p.parentElement){const s=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(s.overflowY)){top=Math.max(top,q.top);bottom=Math.min(bottom,q.bottom);}if(/auto|scroll|hidden|clip/.test(s.overflowX)){left=Math.max(left,q.left);right=Math.min(right,q.right);}}
      const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2,hit=x>=left&&x<=right&&y>=top&&y<=bottom?document.elementFromPoint(x,y):null;
      return {label:(n.getAttribute('aria-label')||n.innerText||n.getAttribute('placeholder')||'').trim().slice(0,70),className:n.className,reachable:!!hit&&(n===hit||n.contains(hit)),backgroundCovered:!!document.querySelector('.modal-backdrop,.assistant-scrim,.sheet-backdrop,.sheet-mask,.sheet-dim')&&!n.closest('.ai-sheet,.sheet,.sheet-frame,.choice-sheet,.assistant-sheet'),fullyVisible:r.left>=left-1&&r.right<=right+1&&r.top>=top-1&&r.bottom<=bottom+1};
     });
    },visibleHeight);
    await page.evaluate(saved=>{const nodes=[document.scrollingElement,...document.querySelectorAll('*')];for(const q of saved){const n=nodes[q.index];if(n){n.scrollTop=q.top;n.scrollLeft=q.left;}}},originalScroll);
    row.scrollStateRestored=await page.evaluate(saved=>{const nodes=[document.scrollingElement,...document.querySelectorAll('*')];return saved.every(q=>{const n=nodes[q.index];return !n||Math.abs((n.scrollTop||0)-q.top)<=1&&Math.abs((n.scrollLeft||0)-q.left)<=1;});},originalScroll);
    row.nativeScrollTargetsAfterHitTest=await page.evaluate(()=>[...document.querySelectorAll('wx-scroll-view[scroll-into-view]')].map(n=>({target:n.getAttribute('scroll-into-view'),top:n.scrollTop})));
    if(process.env.BIRD_REVIEW_CAPTURE==='1'&&(process.env.BIRD_REVIEW_CAPTURE_ALL==='1'||/anchor-phone|phone-landscape|compact-cover/.test(file))){row.screenshot=file.replace(/\.html$/,'.jpg');await page.screenshot({path:resolve(out,row.screenshot),type:'jpeg',quality:84});}
    if(process.env.BIRD_REVIEW_SCROLL_CAPTURE==='1'){
     row.scrolled=await page.evaluate(()=>{
      const candidates=[document.scrollingElement,...document.querySelectorAll('wx-scroll-view,.sheet-scroll')].filter(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return n.scrollHeight>n.clientHeight+10&&r.height>100&&r.width>80&&r.bottom>0&&r.top<innerHeight&&(n===document.scrollingElement||/auto|scroll/.test(s.overflowY));});
      const leaves=candidates.filter(n=>!candidates.some(other=>other!==n&&n.contains(other)));for(const n of leaves)n.scrollTop=n.scrollHeight-n.clientHeight;
      return leaves.map(n=>({className:n.className,scrollTop:n.scrollTop,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight}));
     });
     await page.screenshot({path:resolve(out,file.replace(/\.html$/,'--scroll-end.jpg')),type:'jpeg',quality:88});
     row.scrollEnd=await page.evaluate(inspectProjection,{visibleHeight});
    }
   }catch(error){row.error=String(error.stack||error);await page.close().catch(()=>{});page=null;}
   rows.push(row);completed++;if(completed%80===0){writeFileSync(resolve(out,'partial.json'),JSON.stringify(rows));console.log(JSON.stringify({completed,total:files.length}));}
  }}finally{await page?.close();}
 }
 await Promise.all(Array.from({length:Number(process.env.BIRD_REVIEW_WORKERS)||1},worker));
}finally{
 const summary={styleIsolation:'selector boundaries; page/nested-component computed-color probe passed',engine:'webkit',version:browser.version(),sourceFiles:files.length,observations:rows.length,routes:[...new Set(rows.map(r=>r.route))],errors:rows.filter(r=>r.error).length,fontFailures:rows.reduce((n,r)=>n+(r.fontReadiness?.failed?.length||0),0),unloaded:rows.reduce((n,r)=>n+(r.unloaded?.length||0),0),mediaControlFailures:rows.filter(r=>r.mediaControlIssues?.length).length,mediaLayoutFailures:rows.filter(r=>r.mediaLayout?.problems?.length).length,controls:rows.reduce((n,r)=>n+(r.reachability?.length||0),0),unreachable:rows.reduce((n,r)=>n+(r.reachability?.filter(x=>!x.reachable).length||0),0)};
 writeFileSync(resolve(out,'audit.json'),JSON.stringify({scope:'Controlled production-source projection. Per-control scrolling and DOM hit testing; flags require review of intentional overlays and native-only elements. No physical-device or provider acceptance.',summary,rows},null,2));
 console.log(JSON.stringify(summary));await browser.close();
}
