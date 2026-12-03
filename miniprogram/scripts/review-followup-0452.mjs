// Optional Chromium projection of actual WXML/WXSS. Run npm run verify first.
// These checks do not emulate native WeChat components, permissions or storage quotas.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const {chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const temporary=mkdtempSync(resolve(tmpdir(),'bird-followup-0452-')),out=resolve(root,process.env.BIRD_FOLLOWUP_OUT||'docs/design/hotfix-0.4.52');mkdirSync(out,{recursive:true});
const profiles=[{id:'narrow',width:320,height:568},{id:'phone',width:390,height:844},{id:'landscape',width:780,height:360},{id:'tablet',width:900,height:780}];
const profilesPath=resolve(temporary,'profiles.json');writeFileSync(profilesPath,JSON.stringify({profiles}));
execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),process.env.BIRD_HOTFIX_0453?'--hotfix-0453':'--followup-0452'],{cwd:root,env:{...process.env,BIRD_LAYOUT_OUT:temporary,BIRD_LAYOUT_PROFILES:profilesPath,BIRD_CAPTURE_DATA_OUT:'1'},stdio:'pipe'});
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox','--allow-file-access-from-files']});
const results=[];
try{
 for(const file of readdirSync(temporary).filter(f=>f.endsWith('.html')).sort()){
  const match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL(resolve(temporary,file)).href);await page.evaluate(()=>document.fonts.ready);await page.waitForFunction(()=>[...document.images].every(image=>image.complete));
  // Finish finite UI transitions before judging settled geometry or taking stills.
  await page.evaluate(()=>{for(const animation of document.getAnimations())try{animation.finish();}catch{}});
  if(file.startsWith('journalReader')){
   const selectors=['.reader-body','.reader-heading','.reader-error','.reader-navigation','.reader-footer','.reader-font-note'];
   const measurements=await page.evaluate(selectors=>selectors.map(selector=>{const node=document.querySelector(selector);return node?{height:node.getBoundingClientRect().height}:null;}),selectors);
   const fixture=JSON.parse(readFileSync(resolve(temporary,file.replace('.html','.data.json')),'utf8'));
   let definition;global.Page=value=>definition=value;const source=require.resolve(resolve(root,'.test-build/journal/reader/index.js'));delete require.cache[source];
   global.wx={canIUse:()=>false,getStorageSync:()=>'',nextTick:f=>f(),getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,safeArea:{bottom:height}}),createSelectorQuery:()=>({in(){return this;},select(){return this;},boundingClientRect(){return this;},exec(callback){callback(measurements);}})};
   require(source);const host={data:fixture.data,_active:true,_measuring:false,_fontGeneration:0,_document:fixture.document,setData(values){Object.assign(this.data,values);},project(){}};
   definition.measureStage.call(host);host._active=false;host.measureStage=()=>{};definition.project.call(host);
   await page.evaluate(({stageHeight,pageHeight,pageWidth})=>{
    for(const node of document.querySelectorAll('.reader-canvas,.reader-swiper,.reader-leaf'))node.style.height=stageHeight+'px';
    for(const wrapper of document.querySelectorAll('.projection-page-view')){const paper=wrapper.querySelector('.reader-page'),old=paper.getBoundingClientRect().height;wrapper.style.width=pageWidth+'px';wrapper.style.height=pageHeight+'px';paper.style.transformOrigin='0 0';paper.style.transform='scale('+(pageHeight/old)+')';}
   },host.data);
  }
  if(file.startsWith('personalCalendar'))await page.locator('.observation-calendar').scrollIntoViewIfNeeded();
  if(file.startsWith('personalSettings'))await page.locator('.settings-section-label').filter({hasText:'本机存储与备份'}).scrollIntoViewIfNeeded();
  if(file.startsWith('editorBackground'))await page.locator('.background-actions').scrollIntoViewIfNeeded();
  const audit=await page.evaluate(()=>{
   const visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&getComputedStyle(node).display!=='none';
   const missing=[...document.images].filter(image=>visible(image)&&!image.naturalWidth).map(image=>image.getAttribute('src'));
   const footer=document.querySelector('.reader-footer')?.getBoundingClientRect();
   const arrows=[...document.querySelectorAll('.reader-arrow')].map(node=>{const box=node.getBoundingClientRect(),style=getComputedStyle(node);return {width:box.width,height:box.height,minHeight:style.minHeight,disabled:node.disabled};});
   const counter=document.querySelector('.reader-page-index'),counterFamily=counter?getComputedStyle(counter).fontFamily:'';
   const actions=[...document.querySelectorAll('.gallery-caption .gallery-actions>button')].map(node=>({label:node.textContent.trim(),y:node.getBoundingClientRect().y}));
   const top=document.querySelector('.finder-top')?.getBoundingClientRect(),bottom=document.querySelector('.finder-bottom')?.getBoundingClientRect(),finderOverlap=!!top&&!!bottom&&Math.max(0,Math.min(top.right,bottom.right)-Math.max(top.left,bottom.left))>1&&top.bottom>bottom.top;
   const disabledChevron=[...document.querySelectorAll('.reader-arrow[disabled]')].map(node=>{const color=getComputedStyle(node).color,background=getComputedStyle(node).backgroundColor;return {color,background,missing:!node.querySelector('.reader-chevron')||color===background};});
   const badges=[...document.querySelectorAll('.book-page-remove')].map(node=>{const box=node.getBoundingClientRect(),strip=node.closest('.book-page-strip')?.getBoundingClientRect();return !!strip&&(box.top<strip.top-.5||box.bottom>strip.bottom+.5);});
   const pageActions=[...document.querySelectorAll('.book-action-row>button')].map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,right:n.getBoundingClientRect().right}));
   return {finderOverlap,pageActions,disabledChevron,badgeClipped:badges.some(Boolean),overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)>innerWidth+1,missing,readerActionsClipped:!!footer&&footer.bottom>innerHeight+1,arrows,counterFamily,readerControlsWrong:arrows.some(arrow=>Math.abs(arrow.width-arrow.height)>.1)||/Georgia|(?:^|,)\s*serif\s*(?:,|$)/i.test(counterFamily),deckActionsAligned:!actions.length||actions.every(action=>Math.abs(action.y-actions[0].y)<1)};
  });
  const result={file,width,height,...audit,errors};results.push(result);
  if(width===390&&['journalUp','journalDelete','editorInk','editorPages','journalReader','personalCalendarOther','personalSettings'].some(kind=>file.startsWith(kind+'-')))await page.screenshot({path:resolve(out,file.replace('.html','.png'))});
  await page.close();
 }
}finally{await browser.close();}
const failures=results.filter(result=>result.finderOverlap||result.badgeClipped||result.disabledChevron.some(arrow=>arrow.missing)||result.overflow||result.missing.length||result.readerActionsClipped||result.readerControlsWrong||!result.deckActionsAligned||result.errors.length);
writeFileSync(resolve(out,'audit.json'),JSON.stringify({version:JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version,scope:'Chromium source projections; native acceptance remains pending.',profiles,checked:results.length,failed:failures.length,results},null,2)+'\n');
console.log(JSON.stringify({checked:results.length,failed:failures.length,failures},null,2));if(failures.length)process.exitCode=1;
