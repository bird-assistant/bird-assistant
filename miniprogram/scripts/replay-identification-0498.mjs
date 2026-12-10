// Compiled production RGBA encoder + multipart sender, through a browser Canvas adapter.
// This is a controlled replay, not the native WeChat camera or a hosted species call.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const arg=name=>process.argv[process.argv.indexOf(name)+1];
if(!process.argv.includes('--cases')||!process.argv.includes('--out'))throw Error('Usage: node scripts/replay-identification-0498.mjs --cases path/manifest.json --out directory');
const casesFile=resolve(arg('--cases')),out=resolve(arg('--out'));mkdirSync(out,{recursive:true});
const cases=JSON.parse(readFileSync(casesFile,'utf8')).cases,graph={},edges={};
function visit(file){const key=relative(resolve(root,'.test-build'),file).replaceAll('\\','/');if(graph[key])return key;graph[key]=readFileSync(file,'utf8');edges[key]={};for(const match of graph[key].matchAll(/require\(["']([^"']+)["']\)/g)){if(!match[1].startsWith('.'))throw Error('Unexpected external runtime import '+match[1]);const child=resolve(dirname(file),match[1]+(match[1].endsWith('.js')?'':'.js'));edges[key][match[1]]=visit(child);}return key;}
const entry=visit(resolve(root,'.test-build/services/vision-live.js'));
const engines=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright'),engine=process.env.BIRD_REPLAY_ENGINE||'chromium';
const browser=await engines[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.BIRD_CHROMIUM_EXECUTABLE:undefined,args:engine==='chromium'?['--no-sandbox']:[]});const rows=[];
try{const page=await browser.newPage();await page.setContent('<meta charset="utf-8"><canvas></canvas>');
 await page.evaluate(({graph,edges,entry})=>{const cache={};window.wx={getStorageSync:()=>'',base64ToArrayBuffer:s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer};window.loadReplay=key=>{if(cache[key])return cache[key].exports;const module={exports:{}};cache[key]=module;const req=name=>loadReplay(edges[key][name]);new Function('exports','require','module',graph[key])(module.exports,req,module);return module.exports;};window.replay=loadReplay(entry);},{graph,edges,entry});
 for(const item of cases)for(const maxSide of [480,720]){
  const source=readFileSync(resolve(dirname(casesFile),item.image));
  const row=await page.evaluate(async({image,maxSide})=>{
   const img=new Image();img.src='data:image/png;base64,'+image;await img.decode();const raw=document.createElement('canvas'),scale=Math.min(1,maxSide/Math.max(img.width,img.height));raw.width=Math.max(2,Math.round(img.width*scale));raw.height=Math.max(2,Math.round(img.height*scale));const source=raw.getContext('2d',{willReadFrequently:true});source.drawImage(img,0,0,raw.width,raw.height);const rgba=source.getImageData(0,0,raw.width,raw.height);
   let wire,failed='';const progress=[];wx.request=options=>{wire=options;queueMicrotask(()=>options.success({statusCode:202,data:'',header:{}}));return {abort(){}};};
   const canvas=document.createElement('canvas'),live=new replay.LiveVision({},canvas,()=>'quick',()=>{},()=>{},m=>failed=m,true,s=>progress.push(s));live.ready=true;live.connection={origin:'http://127.0.0.1:18001',header:{}};const start=performance.now();live.acceptFrame({width:raw.width,height:raw.height,data:rgba.data.buffer});await Promise.resolve();const encodeMs=performance.now()-start;
   if(failed||!wire)throw Error(failed||'No multipart frame was produced');const bytes=new Uint8Array(wire.data);let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));const result={width:raw.width,height:raw.height,maxSide,encodeMs,body:btoa(binary),contentType:wire.header['Content-Type'],progress:live.diagnostics()};live.stop();return result;
  },{image:source.toString('base64'),maxSide});
  const id=item.id+'-'+maxSide,body=Buffer.from(row.body,'base64');delete row.body;writeFileSync(resolve(out,id+'.multipart'),body);rows.push({...item,id,body:id+'.multipart',bodyBytes:body.length,bodySha256:createHash('sha256').update(body).digest('hex'),...row});
 }
}finally{await browser.close();}
writeFileSync(resolve(out,'manifest.json'),JSON.stringify({version:require(resolve(root,'package.json')).version,engine,scope:'Compiled production encoder and multipart transport through browser Canvas. Real licensed photo pixels; controlled transformations. No native/hosted-provider acceptance.',source:entry,sourceSha256:createHash('sha256').update(graph[entry]).digest('hex'),rows},null,2)+'\n');console.log(JSON.stringify({frames:rows.length,allSent:rows.every(r=>r.progress.accepted===1),maxEncodeMs:Math.max(...rows.map(r=>r.encodeMs))}));
