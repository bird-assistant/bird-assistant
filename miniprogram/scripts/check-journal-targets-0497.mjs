// Geometry regression on actual source projections, independent of the CSS implementation.
import {createRequire} from 'node:module';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),pw=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const root=resolve(process.env.BIRD_COMPAT_HTML||''),out=resolve(process.env.BIRD_COMPAT_OUT||'journal-targets');
const files=readdirSync(root).filter(n=>/^(editorPages|libraryTools)-.*\.html$/.test(n));if(!files.length)throw Error('No journal target source cases');
const results=[];
for(const engine of ['chromium','webkit']){
 const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.BIRD_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--allow-file-access-from-files']}:{} )}),page=await browser.newPage();await page.route(/^https?:/,r=>r.abort());
 try{for(const file of files){
  const source=readFileSync(resolve(root,file),'utf8'),window=source.match(/name="bird-projection-window" content="(\d+)x(\d+)"/);await page.setViewportSize({width:Number(window[1]),height:Number(window[2])});await page.goto(pathToFileURL(resolve(root,file)).href);await page.evaluate(()=>document.fonts.ready);
  const check=await page.evaluate(()=>{
   const failures=[],items=[...document.querySelectorAll('.book-page-item')];let separatePairs=0;
   for(const item of items){const select=item.querySelector('.book-page-chip'),remove=item.querySelector('.book-page-remove');if(!select||!remove)continue;const a=select.getBoundingClientRect(),b=remove.getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>.1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.1)failures.push('Page selection/removal overlap');if(Math.min(a.width,a.height,b.width,b.height)<43.9)failures.push('Page control below 44px');if(select.getAttribute('data-wx-bindtap')!=='switchPage'||remove.getAttribute('data-wx-catchtap')!=='removePage')failures.push('Page control event boundary changed');separatePairs++;}
   const search=document.querySelector('.library-tools-sheet .library-search');if(search&&search.getBoundingClientRect().height<43.9)failures.push('Library search below 44px');
   if(!search&&!separatePairs)failures.push('Expected source controls missing');
   return {separatePairs,searchHeight:search?search.getBoundingClientRect().height:null,failures};
  });results.push({engine,engineVersion:browser.version(),file,...check});
 }}finally{await page.close();await browser.close();}
}
const report={basis:'Actual-source browser geometry and WXML event-boundary checks, all page pairs including horizontally scrolled items. Not native hit-testing acceptance.',sourceFiles:results.length,pairedControls:results.reduce((n,r)=>n+r.separatePairs,0),searches:results.filter(r=>r.searchHeight!==null).length,failures:results.filter(r=>r.failures.length),results};mkdirSync(out,{recursive:true});writeFileSync(resolve(out,'journal-targets.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({sourceFiles:report.sourceFiles,pairedControls:report.pairedControls,searches:report.searches,failures:report.failures.length}));if(report.failures.length)process.exitCode=1;
