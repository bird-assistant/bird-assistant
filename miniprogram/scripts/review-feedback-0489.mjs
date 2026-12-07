// Real production CSS/model projections, not native gesture or FPS evidence.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const packed=process.env.BIRD_CHROMIUM_MODULE?(await import(pathToFileURL(process.env.BIRD_CHROMIUM_MODULE).href)).default:null;
const input=resolve(process.env.BIRD_FEEDBACK_HTML||'/tmp/bird0489-motion-source'),out=resolve(process.env.BIRD_FEEDBACK_OUT||'docs/design/visual-0.4.89/feedback');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:packed?await packed.executablePath():undefined,args:packed?.args||['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844}}),result={basis:'production CSS and model parameters in browser projection; no native gesture, FPS or end-to-end controller bridge claim',motions:[],switches:[],pressed:null,reducedMotion:[]};
const open=state=>page.goto(pathToFileURL(resolve(input,state+'-iphone-notch-390x844.html')).href);
try{
 for(const [state,selector,axis]of [['libraryMotion','.atlas-tab-indicator','horizontal'],['libraryRailMotion','.atlas-rail-indicator','vertical']]){
  await open(state);
  const animations=await page.evaluate(selector=>document.getAnimations().filter(a=>a.effect?.target?.matches(selector)).map(a=>({name:a.animationName,duration:a.effect.getTiming().duration})),selector);
  assert.equal(animations.length,1,'The fixture must animate the actual production jelly class, not a stretched static box');assert.equal(animations[0].duration,420);
  const frames=[];
  for(const ms of [0,70,140,210,280,420]){
   await page.evaluate(({selector,ms})=>{const a=document.getAnimations().find(a=>a.effect?.target?.matches(selector));a.pause();a.currentTime=ms;},{selector,ms});
   await page.evaluate(()=>new Promise(requestAnimationFrame));
   frames.push(await page.locator(selector).evaluate((n,ms)=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {ms,left:r.left,top:r.top,width:r.width,height:r.height,radius:s.borderRadius,transform:s.transform};},ms));
   if(axis==='horizontal')await page.locator('.atlas-tabs').screenshot({path:resolve(out,'jelly-'+ms+'.png')});
  }
  assert.ok(frames.every(f=>f.transform==='none'),'The two edges move without scaling a rounded box');
  const dimension=axis==='horizontal'?'width':'height',position=axis==='horizontal'?'left':'top';
  assert.ok(Math.max(...frames.map(f=>f[dimension]))-Math.min(...frames.map(f=>f[dimension]))>2);
  assert.ok(Math.abs(frames.at(-1)[position]-frames[0][position])>20);
  result.motions.push({state,axis,animation:animations[0],frames});
 }
 for(const state of ['notesList','notesSquare']){
  await open(state);
  const geometry=await page.evaluate(()=>{const button=document.querySelector('.notes-companion-switch'),track=document.querySelector('.notes-switch-track'),thumb=document.querySelector('.notes-switch-thumb'),box=n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};for(const a of document.getAnimations())try{a.finish();}catch{}return {on:button.classList.contains('is-on'),button:box(button),track:box(track),thumb:box(thumb)};});
  assert.ok(geometry.button.width>=44&&geometry.button.height>=44);assert.ok(geometry.thumb.left>=geometry.track.left&&geometry.thumb.right<=geometry.track.right&&geometry.thumb.top>=geometry.track.top&&geometry.thumb.bottom<=geometry.track.bottom);result.switches.push({state,...geometry});
 }
 await open('notesList');
 result.pressed=await page.locator('.note-row-more').first().evaluate(n=>{const before=getComputedStyle(n).opacity,hover=n.getAttribute('hover-class');if(!hover||hover==='none')throw Error('Missing source pressed state');n.classList.add(hover);return {hover,before,after:getComputedStyle(n).opacity,handler:n.getAttribute('data-wx-bindtap')};});
 assert.notEqual(result.pressed.after,result.pressed.before);assert.equal(result.pressed.handler,'rowOptions');await page.screenshot({path:resolve(out,'notes-pressed.png')});
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const [state,selector]of [['libraryMotion','.atlas-tab-indicator'],['libraryRailMotion','.atlas-rail-indicator']]){await open(state);const animation=await page.locator(selector).evaluate(n=>getComputedStyle(n).animationName);assert.equal(animation,'none');result.reducedMotion.push({state,animation});}
 writeFileSync(resolve(out,'feedback.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({motions:result.motions.length,samples:12,containedSwitches:2,pressedStates:1,reducedMotion:2}));
}finally{await page.close();await browser.close();}
