// Run from project root after building the tests and rendering the light and dark HTML fixtures.
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const {chromium}=require('playwright');
const {elasticTabStyle}=require(path.resolve('.test-build/services/elastic-tabs.js'));
const dirs=process.argv.slice(2),result=[];
async function test(dir){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu']});
 try{
 const page=await browser.newPage(),views=JSON.parse(fs.readFileSync(path.join(dir,'source-routes.json')));
 for(const name of ['narrow-320x568','pura-365x814','iphone-393x852','android-412x915']){
 const load=async state=>{
 const v=views.find(v=>v.filename===state+'-'+name+'.html');
 if(!v)throw Error(name+' missing '+state);
 await page.setViewportSize({width:v.width,height:v.height});await page.goto(pathToFileURL(path.resolve(dir,v.filename)).href);return v.theme;
 };
 const theme=await load('inboxDirect');
 const trajectory=await page.evaluate(([a,b,c])=>{
 const e=document.querySelector('.direct-indicator');
 const box=()=>{const r=e.getBoundingClientRect();return [r.left,r.width].map(Math.round)};
 e.style.cssText=a;box();for(const t of e.getAnimations())t.finish();
 const samples=[box()];
 for(const style of [b,c]){
 e.style.cssText=style;box();const animations=e.getAnimations();if(!animations.length)throw Error('missing transition');
 for(const t of animations){t.pause();t.currentTime=80}samples.push(box());
 for(const t of animations)t.finish();samples.push(box());
 }
 return samples;
 },[elasticTabStyle(0,0,3,true),elasticTabStyle(0,2,3),elasticTabStyle(2,2,3,true)]);
 await load('journalDeck');
 const arrival=await page.evaluate(()=>{
 const e=document.querySelector('.deck-active .deck-card');
 return ['left','right'].map(dir=>{
 e.classList.add('deck-arrival-'+dir);
 e.getBoundingClientRect();
 const a=e.getAnimations().find(a=>a.animationName==='deck-from-'+dir);
 if(!a)throw Error('missing arrival');
 a.pause();const coords=[0,120,360].map(ms=>{a.currentTime=ms;const b=e.getBoundingClientRect();return Math.round(b.left+b.width/2)});
 e.classList.remove('deck-arrival-'+dir);e.getBoundingClientRect();return coords;
 });
 });
 const shutter={};
 for(const state of ['identifyZoomOpen','identifyCollapsed','identifyLive','identifyTarget','cameraAudio']){
 await load(state);shutter[state]=await page.evaluate(()=>{const b=document.querySelector('.shutter')?.getBoundingClientRect();return b&&[b.x+b.width/2,b.y+b.height/2,b.width].map(Math.round)});
 }
 result.push({theme,name,trajectory,arrival,shutter});
 }
 }finally{await browser.close()}
}
(async()=>{
 await Promise.all(dirs.map(test));
 const failed=result.filter(({trajectory:t,arrival:[a,b],shutter:s})=>!(t[0][1]<t[1][1]&&t[2][1]>t[3][1]&&t[4][0]>t[0][0]&&Math.abs(t[0][1]-t[4][1])<=1&&a[0]<a[1]&&a[1]<a[2]&&b[0]>b[1]&&b[1]>b[2]&&Object.keys(s).length===5&&Object.values(s).every(Boolean)&&new Set(Object.values(s).map(v=>String(v))).size===1));
 fs.writeFileSync(path.join(dirs[0],'motion.json'),JSON.stringify(result,null,2));
 console.log(result.length,'runs',failed.length,'flagged');if(failed.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
