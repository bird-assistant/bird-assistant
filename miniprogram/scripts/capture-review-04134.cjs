// Feed directories produced by review-phone-layouts.mjs. Uses Playwright outside miniprogram.
const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const files=process.argv.slice(2).flatMap(dir=>fs.readdirSync(dir).filter(f=>f.endsWith('.html')).map(f=>[dir,f]));
 let next=0;
 await Promise.all(Array.from({length:3},async()=>{
 const page=await browser.newPage();
 while(next<files.length){
  const [dir,f]=files[next++],parts=f.match(/([\d]+)x([\d]+)\.html/);
  if(!parts)continue;
  const viewport={width:Number(parts[1]),height:Number(parts[2])};
  await page.setViewportSize(viewport);
  await page.goto('file://'+path.resolve(dir,f));await page.addStyleTag({content:'*{animation-duration:0s!important;transition-duration:0s!important}.pull-flight.is-flying .flight-bird{animation-play-state:paused!important;animation-duration:1.75s!important;animation-delay:-.93s!important}.pull-flight.is-flying .bird-two{animation-delay:-.57s!important}.pull-flight.is-flying .bird-three{animation-delay:-.39s!important}'});
  const metrics=await page.evaluate(async state=>{
   const q=sel=>document.querySelector(sel),all=sel=>Array.from(document.querySelectorAll(sel));
   if(state==='photoAssistant'||state==='editorCaption'){
    const item=q('.ai-photo-line')||q('.text-position-options');
    item?.scrollIntoView({block:'center'});
   }
   if(state==='flock'&&q('.pull-refresh')){
    const r=q('.pull-refresh');r.style.cssText+=';position:fixed;top:76px;left:0;z-index:66;display:flex;visibility:visible';document.body.appendChild(r);
   }
   await document.fonts.ready;
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const rect=s=>{const b=q(s)?.getBoundingClientRect();return b&&[b.left,b.top,b.right,b.bottom].map(Math.round)};
   const summary={overflow:document.documentElement.scrollWidth-innerWidth,broken:all('img').filter(i=>i.src&&i.clientWidth&&!i.naturalWidth).length};
   for(const sel of ['.journal-picker-footer button','.journal-picker .sheet-scroll','.collection-row','.collection-remove','.placement-button','.editor-pan','.deck-active .deck-cover','.pull-refresh','.ai-photo-all','.compose-pinned','.sheet-frame','.canvas-viewport','.bottom-nav','.journal-picker .sheet-header-fixed']){
    const b=rect(sel);if(b)summary[sel]=b;
   }
   return summary;
  },f.split('-')[0]);
  console.log(JSON.stringify({file:path.basename(dir)+'/'+f,...metrics}));
  await page.screenshot({path:path.join(dir,f.replace('.html','.jpg')),quality:84});
 }
 await page.close();
 }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
