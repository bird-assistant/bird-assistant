// Inspect actual templates/styles in isolated component scopes. Native acceptance stays separate.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {delivery080Kinds} from './delivery-0480-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const packed=process.env.BIRD_CHROMIUM_MODULE?(await import(pathToFileURL(process.env.BIRD_CHROMIUM_MODULE).href)).default:null;
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||(packed?await packed.executablePath():undefined),headless:true,args:[...(packed?.args||['--no-sandbox']),'--allow-file-access-from-files']});
const out=resolve(root,process.env.BIRD_DELIVERY_OUT||'docs/design/delivery-0.4.80/browser'),temp=mkdtempSync(resolve(tmpdir(),'bird-0480-review-')),profilesFile='scripts/delivery-0465-profiles.json',profiles=JSON.parse(readFileSync(resolve(root,profilesFile),'utf8')).profiles,states=process.env.BIRD_DELIVERY_STATES?.split(',')||[...delivery080Kinds,'mixPlaying','movieReady','journalReader','receivedReader','journalDeck','libraryTools'],results=[];
mkdirSync(out,{recursive:true});
try{for(const theme of ['light','dark']){
 const folder=resolve(temp,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--delivery-0480'],{cwd:root,env:{...process.env,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_CAPSULE:'1',BIRD_LAYOUT_PROFILES:profilesFile,BIRD_LAYOUT_STATES:states.join(',')},stdio:'pipe'});
 const context=await browser.newContext({deviceScaleFactor:2}),files=readdirSync(folder).filter(f=>f.endsWith('.html'));let cursor=0;
 async function worker(){while(cursor<files.length){const file=files[cursor++],match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),profile=profiles.find(p=>file.includes('-'+p.id+'-')),kind=file.slice(0,file.indexOf('-'+profile.id+'-')),page=await context.newPage();try{
  await page.setViewportSize({width,height});await page.goto(pathToFileURL(resolve(folder,file)).href);await page.evaluate(()=>document.fonts.ready);
  const audit=await page.evaluate(({kind})=>{const errors=[],r=n=>n.getBoundingClientRect(),within=(a,b)=>a.left>=b.left-.7&&a.right<=b.right+.7&&a.top>=b.top-.7&&a.bottom<=b.bottom+.7,selector=kind.startsWith('storage')?'.journal-storage':kind.startsWith('mix')?'.book-audio-panel':kind.startsWith('movie')?'.movie-panel':null,panel=selector&&document.querySelector(selector),scroll=panel?.querySelector('wx-scroll-view');
   if(selector&&!panel)errors.push('panel missing');if(panel&&!within(r(panel),{left:0,right:innerWidth,top:0,bottom:innerHeight}))errors.push('panel outside viewport');
   if(panel&&scroll&&r(scroll).bottom>r(panel).bottom+.7)errors.push('body outside panel');
   if(panel&&panel.scrollWidth>panel.clientWidth+1)errors.push('horizontal panel overflow');
   for(const n of (panel||document).querySelectorAll('button')){if(!r(n).height||n.disabled)continue;if(panel&&(r(n).width<43.5||r(n).height<43.5))errors.push('small control: '+n.textContent.trim());}
   const missing=[...document.querySelectorAll('img')].filter(n=>n.getAttribute('src')&&(!n.complete||!n.naturalWidth)).map(n=>n.getAttribute('src'));if(missing.length)errors.push('missing images');
   const rgba=s=>{const a=s.match(/[\d.]+/g);return a?a.slice(0,3).map(Number).concat(a.length>3?Number(a[3]):1):[0,0,0,0];},over=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3])).concat(1),lum=a=>a.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0),contrast=[];
   for(const n of panel?.querySelectorAll('button,.movie-copy,.movie-detail,.movie-error,.book-audio-copy,.book-audio-detail,.book-audio-error,.storage-copy,.storage-detail,.storage-reason,.storage-error,.storage-notice,.storage-footnote')||[]){if(n.disabled||!r(n).height)continue;let bg=[255,255,255,1],chain=[];for(let p=n;p;p=p.parentElement)chain.unshift(p);for(const p of chain)bg=over(rgba(getComputedStyle(p).backgroundColor),bg);const fg=over(rgba(getComputedStyle(n).color),bg),ratio=(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);if(ratio<3)contrast.push({text:n.textContent.slice(0,60),ratio});}if(contrast.length)errors.push('contrast below 3:1');
   return {errors:[...new Set(errors)],missing,contrast,body:scroll?{height:r(scroll).height,scrollHeight:scroll.scrollHeight}:null};},{kind});
  if(kind.endsWith('Pressed')){const pressed=await page.locator(kind.startsWith('storage')?'.storage-selected':kind.startsWith('mix')?'.book-audio-primary':'.movie-primary').first().evaluate(n=>{n.classList.add(n.getAttribute('hover-class'));return Number(getComputedStyle(n).opacity);});if(pressed>=1)audit.errors.push('pressed state absent');}
  if(width===390||width===320||height===360){await page.screenshot({path:resolve(out,theme+'-'+kind+'-'+width+'.png')});const scroll=page.locator(kind.startsWith('storage')?'.storage-body':kind.startsWith('mix')?'.book-audio-body':'.movie-scroll');if(await scroll.count()){await scroll.evaluate(n=>n.scrollTop=n.scrollHeight);await page.screenshot({path:resolve(out,theme+'-'+kind+'-'+width+'-detail.png')});}}
  results.push({theme,kind,width,height,profile:profile.id,...audit});
 }finally{await page.close();}}}
 await Promise.all([worker(),worker(),worker()]);await context.close();console.log(JSON.stringify({theme,checked:results.length}));
}}finally{await browser.close();rmSync(temp,{recursive:true,force:true});}
const failures=results.filter(r=>r.errors.length),report={version:'0.4.80',engine:'Chromium actual-source projection; controlled original/recycle/recovery and prior playback/job states; native and hosted acceptance separate',profiles,states,checked:results.length,failed:failures.length,results};writeFileSync(resolve(out,'audit.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checked:report.checked,failed:report.failed,failures},null,2));if(failures.length)process.exitCode=1;
