// Source-projection control, contrast and scrolling checks; not a native event/FPS test.
import {createRequire} from 'node:module';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),input=resolve(process.env.BIRD_REVIEW_OUT||resolve(root,'.review-output/0.4.91')),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright'),packed=process.env.BIRD_CHROMIUM_MODULE?(await import(pathToFileURL(process.env.BIRD_CHROMIUM_MODULE).href)).default:null;
const tag=readFileSync(resolve(root,'miniprogram/travel/components/bird-finder/index.wxml'),'utf8').match(/<button\b[^>]*finder-reading-toggle[^>]*>/)?.[0],hover=tag?.match(/hover-class="([^"]+)"/)?.[1];if(!hover)throw Error('No production reading-button feedback.');
const browser=await chromium.launch({executablePath:packed?await packed.executablePath():undefined,args:packed?.args||['--no-sandbox'],headless:true}),page=await browser.newPage({deviceScaleFactor:1}),results=[];
try{
 for(const theme of ['light','dark'])for(const file of readdirSync(resolve(input,theme+'-html')).filter(f=>f.endsWith('.html'))){
  const match=file.match(/-(\d+)x(\d+)\.html$/);await page.setViewportSize({width:Number(match[1]),height:Number(match[2])});await page.goto(pathToFileURL(resolve(input,theme+'-html',file)).href);await page.evaluate(()=>document.fonts.ready);
  const result=await page.evaluate(hover=>{
   const button=document.querySelector('.finder-reading-toggle'),panel=button?.closest('.finder-panel'),stage=document.querySelector('.insight-scroll'),focused=!!document.querySelector('.finder-reading');if(!button||!panel||!stage)throw Error('Missing reading controls.');
   const title=document.querySelector('.finder-title'),titleStyle=title&&getComputedStyle(title),titleWraps=!!title&&title.getBoundingClientRect().height>Number.parseFloat(titleStyle.fontSize)*1.8;const r=button.getBoundingClientRect(),before=getComputedStyle(button),opacity=Number(before.opacity),color=before.color,bg=getComputedStyle(panel).backgroundColor;
   const rgb=value=>(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number),luminance=value=>rgb(value).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0),a=luminance(color),b=luminance(bg),contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   button.classList.add(hover);const pressedOpacity=Number(getComputedStyle(button).opacity);button.classList.remove(hover);
   stage.scrollTop=stage.scrollHeight;const scrollTop=stage.scrollTop;stage.scrollTop=0;
   return {focused,titleWraps,width:r.width,height:r.height,color,bg,contrast,opacity,pressedOpacity,stageHeight:stage.clientHeight,scrollTop,bodyWidth:document.body.scrollWidth,windowWidth:innerWidth};
  },hover);
  results.push({theme,file,...result});
  if(file==='finderReading-iphone-notch-390x844.html'){await page.locator('.finder-reading-toggle').evaluate((b,h)=>b.classList.add(h),hover);await page.screenshot({path:resolve(input,'pressed-'+theme+'.jpg'),type:'jpeg',quality:90});}
 }
 const failures=results.filter(r=>r.titleWraps||r.width<43.5||r.height<43.5||r.contrast<4.5||r.pressedOpacity>=r.opacity||r.bodyWidth>r.windowWidth+1||(r.focused&&(r.stageHeight<44||r.scrollTop<=0)));
 const report={basis:'Actual source projection. Pressed CSS class read from production WXML and applied programmatically; controller tests cover the real toggle. Native touch/FPS remains open.',cases:results.length,focused:results.filter(r=>r.focused).length,minimumFocusedStage:Math.min(...results.filter(r=>r.focused).map(r=>r.stageHeight)),minimumContrast:Math.min(...results.map(r=>r.contrast)),failures,results};writeFileSync(resolve(input,'feedback.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({cases:report.cases,focused:report.focused,minimumFocusedStage:report.minimumFocusedStage,minimumContrast:report.minimumContrast,failures:failures.length}));if(failures.length)process.exitCode=1;
}finally{await page.close();await browser.close();}
