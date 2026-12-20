// Actual WXML/WXSS projections; native map, keyboard and permissions remain device checks.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const out=resolve(root,process.env.BIRD_FINDER_OUT||'docs/design/finder-0.4.55');mkdirSync(out,{recursive:true});
const temporary=mkdtempSync(resolve(tmpdir(),'bird-finder-0455-')),profiles=[{id:'narrow',width:320,height:568},{id:'phone',width:390,height:844},{id:'landscape',width:780,height:360},{id:'tablet',width:900,height:780}];
const profilesPath=resolve(temporary,'profiles.json');writeFileSync(profilesPath,JSON.stringify({profiles}));
const version=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version;
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox','--allow-file-access-from-files']}),results=[];
try{
 const {drawClusterIcon}=require(resolve(root,'.test-build/travel/services/map-icons.js')),badgePage=await browser.newPage();
 await badgePage.addScriptTag({content:'window.drawFinderBadge='+drawClusterIcon.toString()});
 const badgeImages=await badgePage.evaluate(()=>Object.fromEntries([1,3,8,9,99,12345].map(count=>{const canvas=document.createElement('canvas');window.drawFinderBadge(canvas,count);return [count,canvas.toDataURL('image/png')];})));await badgePage.close();
 const badgeFile=resolve(temporary,'badges.json');writeFileSync(badgeFile,JSON.stringify(badgeImages));
 for(const theme of ['light','dark']){
 const folder=resolve(temporary,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--finder-0455'],{cwd:root,env:{...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_PROFILES:profilesPath,BIRD_ISOLATED_COMPONENTS:'1',BIRD_FINDER_BADGES:badgeFile},stdio:'pipe'});
 for(const file of readdirSync(folder).filter(name=>name.endsWith('.html')).sort()){
  const match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),page=await browser.newPage({viewport:{width,height}});await page.goto(pathToFileURL(resolve(folder,file)).href);await page.evaluate(()=>{for(const a of document.getAnimations())try{a.finish();}catch{}});
  const audit=await page.evaluate(()=>{
   const box=selector=>document.querySelector(selector)?.getBoundingClientRect(),top=box('.finder-top'),bottom=box('.finder-bottom'),orb=box('.orb'),search=box('.search-panel'),filter=box('.finder-filter-body'),origin=box('.choice-panel'),field=box('.finder');
   const overlaps=(a,b)=>!!a&&!!b&&a.right>b.left+1&&a.left<b.right-1&&a.bottom>b.top+1&&a.top<b.bottom-1;
   const visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden';
   const topScroll=getComputedStyle(document.querySelector('.finder-top')).overflowY==='auto';
   return {topOutside:!!top&&!!field&&(top.top<field.top||top.bottom>field.bottom+1),overlap:overlaps(top,bottom),orbOverlap:overlaps(bottom,orb)||overlaps(origin,orb),searchEscapes:!topScroll&&!!search&&(search.left<top.left||search.right>top.right||search.bottom>top.bottom),filterOutside:!topScroll&&!!filter&&(filter.left<0||filter.right>innerWidth||filter.bottom>innerHeight-66),originOutside:!!origin&&(origin.top<0||origin.bottom>innerHeight),overflow:document.documentElement.scrollWidth>innerWidth+1,missing:[...document.images].filter(node=>visible(node)&&!node.naturalWidth).map(node=>node.getAttribute('src')),orbGap:bottom&&orb?orb.top-bottom.bottom:null,searchHeight:box('.search-field')?.height};
  });results.push({theme,file,width,height,...audit});
  if(width===390&&['finderEmpty','finderSearch','finderOrigin','finderFilters','finderRecords'].some(state=>file.startsWith(state+'-')))await page.screenshot({path:resolve(out,theme+'-'+file.replace('.html','.png'))});
  await page.close();
 }
}}finally{await browser.close();}
const failures=results.filter(r=>r.topOutside||r.overlap||r.orbOverlap||r.searchEscapes||r.filterOutside||r.originOutside||r.overflow||r.missing.length);
writeFileSync(resolve(out,'audit.json'),JSON.stringify({version,scope:'Source projections of real components; native acceptance pending.',profiles,checked:results.length,failed:failures.length,results},null,2)+'\n');
console.log(JSON.stringify({checked:results.length,failed:failures.length,failures},null,2));if(failures.length)process.exitCode=1;
