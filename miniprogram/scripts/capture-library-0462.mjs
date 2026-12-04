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
const temp=mkdtempSync(resolve(tmpdir(),'bird-library-0462-')),out=resolve(root,'docs/design/delivery-0.4.62');mkdirSync(out,{recursive:true});
writeFileSync(resolve(temp,'profiles.json'),JSON.stringify({profiles:[{id:'phone',width:390,height:844,statusBarHeight:44,safeBottom:34}]}));
execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--delivery-0462'],{cwd:root,env:{...process.env,BIRD_LAYOUT_OUT:temp,BIRD_LAYOUT_PROFILES:resolve(temp,'profiles.json'),BIRD_LAYOUT_STATES:'birdLibrary',BIRD_LAYOUT_THEME:'light'},stdio:'pipe'});
const path=resolve(temp,'birdLibrary-phone-390x844.html');writeFileSync(path,readFileSync(path,'utf8').replaceAll('env(safe-area-inset-bottom)','34px'));
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||(packed?await packed.executablePath():undefined),args:[...(packed?.args||['--no-sandbox']),'--allow-file-access-from-files'],headless:true});
const frames=[];
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}),page=await context.newPage();await page.goto(pathToFileURL(path).href);await page.evaluate(()=>document.fonts.ready);
 const client=await context.newCDPSession(page),started=Date.now();client.on('Page.screencastFrame',event=>{void client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});const file=resolve(temp,'frame-'+String(frames.length).padStart(4,'0')+'.jpg');writeFileSync(file,Buffer.from(event.data,'base64'));frames.push({file,at:Date.now()-started});});await client.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:780,maxHeight:1688,everyNthFrame:1});
 const {libraryIndicator}=require(resolve(root,'.test-build/field/services/library-motion.js'));
 const steps=[[200,false,0,2],[900,false,2,1],[1600,false,1,0],[2300,true,0,2],[3000,true,2,4],[3700,true,4,1]].map(([at,vertical,from,to])=>({at,vertical,to,stretch:libraryIndicator(from,to,vertical),settled:libraryIndicator(to,to,vertical,true)}));
 await page.evaluate(steps=>{
  const label=document.createElement('div');label.textContent='CSS source replay · catalogue held static · native checks pending';label.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:10000;background:#122a21e8;color:white;padding:7px 5px;text-align:center;font:10px sans-serif';document.body.append(label);
  for(const step of steps)setTimeout(()=>{const track=document.querySelector(step.vertical?'.atlas-rail-indicator':'.atlas-tab-indicator'),buttons=[...document.querySelectorAll(step.vertical?'.atlas-rail button':'.atlas-tabs>button')],selected=step.vertical?'atlas-order-selected':'atlas-tab-selected';buttons.forEach((button,index)=>button.classList.toggle(selected,index===step.to));track.setAttribute('style',step.stretch);setTimeout(()=>track.setAttribute('style',step.settled),130);},step.at);
 },steps);
 await page.waitForTimeout(4700);await client.send('Page.stopScreencast');if(frames.length<30)throw Error('Source replay capture was too sparse to present as animation.');
 await context.close();
}finally{await browser.close();}
const list=frames.map((frame,index)=>`file '${frame.file}'\nduration ${Math.max(.02,((frames[index+1]?.at||4700)-frame.at)/1000)}`).join('\n')+`\nfile '${frames.at(-1).file}'\n`;
writeFileSync(resolve(temp,'frames.txt'),list);execFileSync('ffmpeg',['-loglevel','error','-y','-f','concat','-safe','0','-i',resolve(temp,'frames.txt'),'-c:v','libx264','-pix_fmt','yuv420p','-r','30','-movflags','+faststart',resolve(out,'library-selectors-source-replay.mp4')],{stdio:'pipe'});
writeFileSync(resolve(out,'motion.json'),JSON.stringify({version:'0.4.62',kind:'Chromium CSS source replay',frames:frames.length,durationMs:4700,settleDelayMs:130,nativeFps:'not measured',catalogue:'held static to keep both tracks visible'},null,2)+'\n');console.log('Captured '+frames.length+' source frames. Native FPS remains unmeasured.');
