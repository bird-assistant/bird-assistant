// Actual bundled bytes + compiled loader; Chromium bridge adapter, not a phone emulator.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {verifyJournalFontAssets} from './journal-font-assets.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const {chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const out=resolve(root,process.env.BIRD_FONT_REVIEW_OUT||'docs/design/hotfix-0.4.52');mkdirSync(out,{recursive:true});
const assets=verifyJournalFontAssets(root),sources=Object.fromEntries(['journal-fonts','journal-font-catalog'].map(name=>[name,readFileSync(resolve(root,'.test-build/services',name+'.js'),'utf8')]));
const allParts=assets.flatMap(face=>face.parts.map(part=>({...part,path:face.packageRoot+'/assets/'+part.asset})));
let packaging={scope:'Repository payload integrity; official packer filter replay was not requested.'};
if(process.env.BIRD_CI_SOURCE){
 const official=process.env.BIRD_CI_SOURCE,list=JSON.parse(readFileSync(resolve(official,'dist/utils/white_ext_list.js'),'utf8').match(/exports.MiniProgramWhiteList=(\[[^\]]+\])/)[1]);
 const source=readFileSync(resolve(official,'dist/modules/corecompiler/summer/graph/basegraph.js'),'utf8'),start=source.indexOf('async compileOther('),method=source.slice(start,source.indexOf('async ',start+6));
 const bytes=new Map(allParts.map(part=>[part.path,readFileSync(resolve(root,'design/journal-fonts',part.path))]));bytes.set('typography/assets/discarded.woff2',Buffer.from('omitted'));
 const Graph=vm.runInNewContext('(class {'+method+'})',{path_1:{default:require('node:path')},progressRecorder_1:{silentRecorder:{}},packOptionsHelper_1:{default:{isIgnoredByRules:()=>false}},common_1:{compileOther:async(_project,files)=>Object.fromEntries(files.map(file=>[file,bytes.get(file)]))}});
 const graph=new Graph();Object.assign(graph,{root:'',resolver:{allExts:['js','json','wxml','wxss']},project:{getFileList:()=>[...bytes.keys()]},getWhiteListConfig:async()=>new Set(list)});
 const packed=await graph.compileOther([]);if(Object.keys(packed).sort().join('|')!==allParts.map(part=>part.path).sort().join('|'))throw Error('Official filter omitted a font shard');
 packaging={scope:'Unmodified miniprogram-ci 2.1.31 compileOther filter replay; not an upload/wxapkg build.',compilerSourceSha256:createHash('sha256').update(source).digest('hex'),kept:Object.keys(packed),woff2Kept:false};
}
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox']});let result;
try{
 const page=await browser.newPage({viewport:{width:900,height:1060},deviceScaleFactor:1});
 await page.setContent('<style>body{background:#f7f5ec;color:#285b49;font-family:Arial,sans-serif;padding:20px}h1{font-size:20px}.face{margin:14px 0;padding:14px 20px;background:white;border:1px solid #dce5d7;border-radius:10px}.label{font-size:13px;margin-bottom:8px}.sample{font-size:46px;line-height:1.35}.context{font-size:25px}</style><h1>0.4.52 · Bundled Chinese typefaces</h1><p>Actual packaged OpenType shards → compiled loader → FontFace / canvas<br>Chromium adapter. Native simulator / phone acceptance remains separate.</p>');
 await page.exposeFunction('readPackagedFont',file=>{const part=allParts.find(part=>file===part.path);if(!part)throw Error('Unknown font shard');return part.decoded.toString('base64');});
 await page.evaluate(sources=>{
  const packages=new Set();window.fontRequests=[];window.fontPackages=[];
  window.wx={getFileSystemManager:()=>({readCompressedFile(o){if(!packages.has(o.filePath.split('/')[0]))return o.fail({errMsg:'subpackage not loaded'});readPackagedFont(o.filePath).then(base64=>o.success({data:Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer}),o.fail);}}),arrayBufferToBase64(bytes){let s='';const a=new Uint8Array(bytes);for(let i=0;i<a.length;i+=16384)s+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(s);},loadFontFace(o){fontRequests.push({family:o.family,scope:o.scopes[0],sourceBytes:o.source.length});new FontFace(o.family,o.source,o.desc).load().then(face=>{document.fonts.add(face);o.success({status:'loaded'});},o.fail);}};
  const modules={'journal-remote-assets':{journalFontFolder:name=>name+'/assets',journalFontFile:(root,family,part)=>({root,extension:root==='typography'?'otf':'ttf',path:root+'/assets/'+family.toLowerCase()+'.part-'+String(part).padStart(2,'0')+'.br'}),readJournalFontFile:file=>{if(!packages.has(file.root)){packages.add(file.root);fontPackages.push(file.root);}return readPackagedFont(file.path);}}};const req=file=>modules[file.replace('./','')];
  for(const key of ['journal-font-catalog','journal-fonts']){const e={};new Function('exports','require','wx',sources[key])(e,req,wx);modules[key]=e;}
  window.journalFonts=modules['journal-fonts'];window.catalog=modules['journal-font-catalog'];
 },sources);
 result=await page.evaluate(async()=>{
  const labels={serif:'书页宋体 · Noto Serif CJK SC',hand:'手写笔记 · Long Cang',brush:'墨韵手书 · Ma Shan Zheng',running:'志莽行书 · Zhi Mang Xing',cursive:'流江毛草 · Liu Jian Mao Cao'},sample='黑天鹅',rows=[];
  const c=document.createElement('canvas');c.width=850;c.height=90;const ctx=c.getContext('2d');
  const hash=key=>{ctx.clearRect(0,0,850,90);ctx.fillStyle='#253c34';let x=10;const runs=key?catalog.journalFontRuns(key,sample):[{text:sample,family:'serif'}];for(const r of runs){ctx.font='400 46px '+r.family;ctx.fillText(r.text,x,60);x+=ctx.measureText(r.text).width;}return Array.from(ctx.getImageData(0,0,850,90).data).reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261);};
  const fallback=hash('');
  for(const[key,label]of Object.entries(labels)){
   const webview=await journalFonts.loadJournalFont(key),native=await journalFonts.loadJournalFont(key,'native');await document.fonts.ready;
   const stack=catalog.journalFontStack(key)+',serif',node=document.createElement('div');node.className='face';const title=document.createElement('div');title.className='label';title.textContent=label;const text=document.createElement('div');text.className='sample';text.style.fontFamily=stack;text.textContent=sample;const context=document.createElement('div');context.className='context';context.style.fontFamily=stack;context.textContent='雪枝与绿影中的两只鸟 · 把每一次发现，留在纸上。';node.append(title,text,context);document.body.append(node);
   text.replaceChildren(...catalog.journalFontRuns(key,sample).map(run=>{const span=document.createElement('span');span.style.fontFamily=run.family;span.textContent=run.text;return span;}));
   rows.push({key,webview,native,parts:catalog.journalFontCatalog[key].parts,fontFaceCheck:document.fonts.check('400 46px '+stack),canvasHash:hash(key)});
  }
  return {scope:'Chromium compiled-loader bridge and explicit shard Canvas runs; native acceptance remains pending.',rows,fallback,packageRequests:fontPackages,registrationRequests:fontRequests,maxSourceBytes:Math.max(...fontRequests.map(r=>r.sourceBytes))};
 });
 if(result.rows.some(row=>!row.webview||!row.native||!row.fontFaceCheck||row.canvasHash===result.fallback)||new Set(result.rows.map(row=>row.canvasHash)).size!==5||result.maxSourceBytes>700000)throw Error('Font rendering or packet verification failed');
 const pixels=[];
 for(const box of await page.locator('.sample').all())pixels.push(createHash('sha256').update(await box.screenshot()).digest('hex'));
 if(new Set(pixels).size!==5)throw Error('Text boxes rendered identical glyphs');
 await page.screenshot({path:resolve(out,'font-collection.png'),fullPage:true});
}finally{await browser.close();}
const report={version:'0.4.52',compiledLoaderSha256:createHash('sha256').update(sources['journal-fonts']).digest('hex'),packages:assets.map(face=>({root:face.packageRoot,family:face.family,compressedBytes:face.bytes,packageBytes:face.packageBytes,parts:face.parts.length,maxDecodedBytes:Math.max(...face.parts.map(p=>p.decodedBytes))})),packaging,...result};
writeFileSync(resolve(out,'font-audit.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({fonts:result.rows,maxSourceBytes:result.maxSourceBytes,packages:report.packages}));
