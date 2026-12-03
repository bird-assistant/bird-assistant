// Real source templates/styles. Camera photograph and model responses are illustrative fixtures.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const out=resolve(root,'docs/design/identification-0.4.57');mkdirSync(out,{recursive:true});
const temporary=mkdtempSync(resolve(tmpdir(),'bird-identification-0457-')),profiles=[{id:'narrow',width:320,height:568},{id:'phone',width:390,height:844},{id:'fold',width:900,height:780},{id:'landscape',width:780,height:360}];
const profilesPath=resolve(temporary,'profiles.json');writeFileSync(profilesPath,JSON.stringify({profiles}));
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox','--allow-file-access-from-files']}),results=[];
try{for(const theme of ['light','dark']){
 const folder=resolve(temporary,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--identification-0457'],{cwd:root,env:{...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_PROFILES:profilesPath},stdio:'pipe'});
 for(const file of readdirSync(folder).filter(name=>name.endsWith('.html')).sort()){
  const match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1.5});await page.goto(pathToFileURL(resolve(folder,file)).href);await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(80);
  const audit=await page.evaluate(()=>{const rect=s=>document.querySelector(s)?.getBoundingClientRect(),visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden',outside=b=>!!b&&(b.left< -1||b.right>innerWidth+1||b.top< -1||b.bottom>innerHeight+1),note=rect('.companion'),dialog=rect('.app-dialog');const rgb=s=>(s.match(/[\d.]+/g)||[]).map(Number),luminance=c=>{const a=c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return a[0]*.2126+a[1]*.7152+a[2]*.0722},contrast=[];for(const selector of ['.media-current-name','.memo-heading','.memo-save','.dialog-heading','.target-chip-number'])for(const el of document.querySelectorAll(selector)){if(!visible(el))continue;let parent=el,bg;while(parent){const color=rgb(getComputedStyle(parent).backgroundColor);if(color.length===3||color[3]>=.99){bg=color;break;}parent=parent.parentElement;}if(bg){const fg=luminance(rgb(getComputedStyle(el).color)),back=luminance(bg);contrast.push({selector,ratio:(Math.max(fg,back)+.05)/(Math.min(fg,back)+.05)});}}return {contrast,contrastFailure:contrast.some(c=>c.ratio<4.5),overlayMissing:!document.querySelector('.app-dialog,.companion'),overflow:document.documentElement.scrollWidth>innerWidth+2,noteOutside:outside(note),dialogOutside:outside(dialog),missing:[...document.images].filter(n=>visible(n)&&!n.naturalWidth).map(n=>n.getAttribute('src')),targets:[...document.querySelectorAll('.target-chip')].map(n=>n.textContent.trim()),zoomWidth:rect('.zoom-chip')?.width,photo:rect('.review-contained-photo')?.toJSON()};});
  results.push({theme,file,width,height,...audit});if(width===390)await page.screenshot({path:resolve(out,theme+'-'+file.replace('.html','.png')),fullPage:false});await page.close();
 }
}}finally{await browser.close();}
const failures=results.filter(r=>r.contrastFailure||r.overlayMissing||r.overflow||r.noteOutside||r.dialogOutside||r.missing.length);
writeFileSync(resolve(out,'audit.json'),JSON.stringify({version:JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version,scope:'Source projections only. Illustrative AI-created photos/results; native camera/keyboard/phone acceptance remains pending.',profiles,checked:results.length,failed:failures.length,results},null,2)+'\n');
console.log(JSON.stringify({checked:results.length,failed:failures.length,failures},null,2));if(failures.length)process.exitCode=1;
