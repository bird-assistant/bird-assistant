// Captures Chromium presentation of emitted selector CSS. Catalogue content is held static;
// this is a source replay, not native gesture, bridge latency or FPS evidence.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const packed=process.env.BIRD_CHROMIUM_MODULE?(await import(pathToFileURL(process.env.BIRD_CHROMIUM_MODULE).href)).default:null;
const temp=mkdtempSync(resolve(tmpdir(),'bird-library-0463-')),out=resolve(root,'docs/design/delivery-0.4.63');mkdirSync(out,{recursive:true});
writeFileSync(resolve(temp,'profiles.json'),JSON.stringify({profiles:[{id:'phone',width:390,height:844,statusBarHeight:44,safeBottom:34}]}));
execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--delivery-0463'],{cwd:root,env:{...process.env,BIRD_LAYOUT_OUT:temp,BIRD_LAYOUT_PROFILES:resolve(temp,'profiles.json'),BIRD_LAYOUT_STATES:'birdLibrary',BIRD_LAYOUT_THEME:'light'},stdio:'pipe'});
const path=resolve(temp,'birdLibrary-phone-390x844.html');writeFileSync(path,readFileSync(path,'utf8').replaceAll('env(safe-area-inset-bottom)','34px'));
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||(packed?await packed.executablePath():undefined),args:[...(packed?.args||['--no-sandbox']),'--allow-file-access-from-files'],headless:true});
const frames=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}),page=await context.newPage();await page.goto(pathToFileURL(path).href);await page.evaluate(()=>document.fonts.ready);
 const client=await context.newCDPSession(page),started=Date.now();client.on('Page.screencastFrame',event=>{void client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});const file=resolve(temp,'frame-'+String(frames.length).padStart(4,'0')+'.jpg');writeFileSync(file,Buffer.from(event.data,'base64'));frames.push({file,at:Date.now()-started});});await client.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:780,maxHeight:1688,everyNthFrame:1});
 const {libraryJelly,libraryJellyStyle}=require(resolve(root,'.test-build/field/services/library-motion.js'));
 const counts=[3,await page.locator('.atlas-rail button').count()],previous=[null,null],phase=[0,0];
 const steps=[[200,false,0,2],[1000,false,2,1],[1800,false,1,0],[2450,false,0,2],[2520,false,2,0],[2590,false,0,1],[3500,true,0,2],[4300,true,2,4],[5100,true,4,1],[5800,true,1,8],[5870,true,8,2],[5940,true,2,6]].map(([at,vertical,from,to])=>{const axis=vertical?1:0,motion=libraryJelly(from,to,counts[axis],at,previous[axis]);previous[axis]=motion;return {at,vertical,to,style:libraryJellyStyle(motion,vertical),className:'atlas-jelly-'+(vertical?'v':'h')+'-'+(++phase[axis]%2?'a':'b')};});
 await page.evaluate(steps=>{
  const label=document.createElement('div');label.textContent='CSS 源码回放 · 名录固定 · 真机流畅度待验证';label.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:10000;background:#122a21e8;color:white;padding:7px 5px;text-align:center;font:10px sans-serif';document.body.append(label);
  for(const step of steps)setTimeout(()=>{const track=document.querySelector(step.vertical?'.atlas-rail-indicator':'.atlas-tab-indicator'),buttons=[...document.querySelectorAll(step.vertical?'.atlas-rail button':'.atlas-tabs>button')],selected=step.vertical?'atlas-order-selected':'atlas-tab-selected';buttons.forEach((button,index)=>button.classList.toggle(selected,index===step.to));track.setAttribute('style',step.style);track.className='atlas-'+(step.vertical?'rail':'tab')+'-indicator '+step.className;},step.at);
 },steps);
 await page.waitForTimeout(7000);await client.send('Page.stopScreencast');if(frames.length<30)throw Error('Source replay capture was too sparse to present as animation.');
 await context.close();
}finally{await browser.close();}
const list=frames.map((frame,index)=>`file '${frame.file}'\nduration ${Math.max(.02,((frames[index+1]?.at||7000)-frame.at)/1000)}`).join('\n')+`\nfile '${frames.at(-1).file}'\n`;
writeFileSync(resolve(temp,'frames.txt'),list);execFileSync('ffmpeg',['-loglevel','error','-y','-f','concat','-safe','0','-i',resolve(temp,'frames.txt'),'-c:v','libx264','-pix_fmt','yuv420p','-r','30','-movflags','+faststart',resolve(out,'library-selectors-source-replay.mp4')],{stdio:'pipe'});
writeFileSync(resolve(out,'motion.json'),JSON.stringify({version:'0.4.63',kind:'Chromium CSS source replay',frames:frames.length,durationMs:7000,durationPerInteractionMs:420,appServiceSettleTimers:0,nativeFps:'not measured',catalogue:'held static to keep both tracks visible'},null,2)+'\n');console.log('Captured '+frames.length+' source frames. Native FPS remains unmeasured.');
