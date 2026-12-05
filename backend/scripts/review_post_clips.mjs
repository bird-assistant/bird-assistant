// Local controlled actual-source web-console review. No live service or approval requests.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
if(!process.env.BIRD_REVIEW_CLIPS_FIXTURE)throw Error('Provide a controlled TestClient queue/media JSON fixture; never point this at a real service.');
const data=JSON.parse(readFileSync(process.env.BIRD_REVIEW_CLIPS_FIXTURE,'utf8')),out=resolve(process.env.BIRD_REVIEW_OUT||'/tmp/bird-admin-clip-review');mkdirSync(out,{recursive:true});
const {chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright'),browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox']}),results=[];
try{for(const width of [390,1200]){
 const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});let reads=0,mutations=0;
 await page.route('http://review.test/**',async route=>{
  const request=route.request(),url=new URL(request.url());if(request.method()!=='GET'){mutations++;return route.abort();}
  const path=url.pathname;
  if(path==='/admin/')return route.fulfill({contentType:'text/html',body:readFileSync(resolve(root,'src/bird_business/admin_web/index.html'))});
  if(path.startsWith('/admin/assets/')){const name=path.split('/').at(-1);if(!['console.js','data.js','console.css'].includes(name))return route.abort();return route.fulfill({contentType:name.endsWith('.css')?'text/css':'application/javascript',body:readFileSync(resolve(root,'src/bird_business/admin_web',name))});}
  const value=path==='/admin/session'?{csrf:'controlled'}:path==='/admin/data/overview'?data.overview:path==='/admin/queue'?data.queue:null;
  if(value)return route.fulfill({contentType:'application/json',body:JSON.stringify(value)});
  if(path.startsWith('/admin/photos/')){const id=path.slice('/admin/photos/'.length),index=Number(url.searchParams.get('index')||0),raw=data.photos?.[id]?.[index];if(raw)return route.fulfill({contentType:'image/jpeg',body:Buffer.from(raw,'base64')});}
  const clip=data.media[path.slice('/admin/clips/'.length)];if(path.startsWith('/admin/clips/')&&clip){reads++;const bytes=Buffer.from(clip.data,'base64'),range=request.headers().range,headers={'Accept-Ranges':'bytes','Cache-Control':'no-store'};if(range){const m=range.match(/^bytes=(\d+)-(\d*)$/);if(!m)return route.fulfill({status:416});const start=+m[1],end=m[2]?Math.min(+m[2],bytes.length-1):bytes.length-1;return route.fulfill({status:206,contentType:clip.kind==='video'?'video/mp4':'audio/mp4',headers:{...headers,'Content-Range':`bytes ${start}-${end}/${bytes.length}`},body:bytes.subarray(start,end+1)});}return route.fulfill({contentType:clip.kind==='video'?'video/mp4':'audio/mp4',headers,body:bytes});}
  return route.fulfill({status:404,contentType:'application/json',body:'{}'});
 });
 await page.goto('http://review.test/admin/');await page.getByRole('button',{name:'社区审核',exact:true}).click();await page.locator('.review-channel video').waitFor();assert.equal(await page.locator('.review-channel audio,.review-channel video').count(),2);assert.equal(reads,0,'Review must not autoplay/download before explicit action');const expectedPhotos=Object.values(data.photos||{}).reduce((n,rows)=>n+rows.length,0);assert.equal(await page.locator('.observation-layout .photo').count(),expectedPhotos);for(const link of await page.locator('.observation-layout .photo').all()){await link.scrollIntoViewIfNeeded();await link.locator('img').evaluate(img=>img.decode());}
 const audit=await page.evaluate(()=>{const players=[...document.querySelectorAll('.review-channel audio,.review-channel video')];return {overflow:document.documentElement.scrollWidth>innerWidth,players:players.map(p=>{const r=p.getBoundingClientRect(),s=p.closest('.review-channel').getBoundingClientRect();return {controls:p.controls,preload:p.preload,paused:p.paused,width:r.width,bounded:r.left>=s.left-.5&&r.right<=s.right+.5,approve:p.closest('.review-channel').querySelectorAll('button').length};})};});assert.equal(audit.overflow,false);assert.ok(audit.players.every(p=>p.controls&&p.preload==='none'&&p.paused&&p.width>0&&p.bounded&&p.approve===2));
 await page.evaluate(async()=>{const a=document.querySelector('audio'),v=document.querySelector('video');await a.play();await v.play();});assert.equal(await page.locator('audio').evaluate(p=>p.paused),true,'Only one review media may play');await page.evaluate(()=>document.querySelectorAll('audio,video').forEach(p=>p.pause()));await page.screenshot({path:resolve(out,'staff-'+width+'.png'),fullPage:true});assert.equal(mutations,0);results.push({width,...audit,onlyOnePlays:true,noMutation:true,noAutomaticDownload:true});await page.close();
}}finally{await browser.close();}
writeFileSync(resolve(out,'staff-audit.json'),JSON.stringify({version:'0.4.74',evidence:'Actual admin HTML/JS/CSS, controlled local TestClient default grouped queue and normalized clips; not a hosted staff action',passed:true,cases:results},null,2)+'\n');console.log(JSON.stringify({cases:results.length,passed:true,defaultGroupedQueue:true,mixedPhotos:true,onlyOnePlays:true,noMutation:true}));
