// Actual WXML/WXSS projections with controlled fixtures; not a native camera/model/FPS test.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,mkdtempSync,copyFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const out=resolve(root,'docs/design/followup-0.4.61');mkdirSync(out,{recursive:true});
const temp=mkdtempSync(resolve(tmpdir(),'bird-followup-0461-')),profiles=[{id:'narrow',width:320,height:568},{id:'phone',width:390,height:844},{id:'fold',width:900,height:780},{id:'landscape',width:780,height:360}];
writeFileSync(resolve(temp,'profiles.json'),JSON.stringify({profiles}));
const selected=new Set(['notesList','notesEdit','notesShare','notesOpen','notesLongList','notesSmall','notesKeyboard','notesSwipe','notesTrashList','identifyLive','identifyReview','identifyFragments','birdLibrary','libraryMotion','libraryRailMotion','threadedPost','threadedPostExpanded','replyAttachment','forum','mapTripSetup','mapTripAdvice','personalSettings','personalCalendarSigned','personalPlaces','growth','accountLogin','accountPrivacy','inboxActivity','friendsRequests','groupSettings','forward','chatTools','journalReader','editorPhotoMetadata','dailyQuiz','comparisonPage','finderFilters']);
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox','--allow-file-access-from-files']}),results=[];
try{for(const theme of ['light','dark']){
 const folder=resolve(temp,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--followup-0461'],{cwd:root,env:{...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_PROFILES:resolve(temp,'profiles.json'),BIRD_LAYOUT_ALERTS:'unread'},stdio:'pipe'});
 const context=await browser.newContext({deviceScaleFactor:1.5});
 for(const file of readdirSync(folder).filter(name=>name.endsWith('.html')).sort()){
  const match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),kind=file.slice(0,file.indexOf('-')),page=await context.newPage();await page.setViewportSize({width,height});
  await page.goto(pathToFileURL(resolve(folder,file)).href);await page.evaluate(()=>document.fonts.ready);
  if(kind==='replyAttachment')await page.locator('.reply-composer').scrollIntoViewIfNeeded();
  if(kind==='notesProfileCalendar'||kind==='personalCalendarSigned')await page.locator('.observation-calendar').scrollIntoViewIfNeeded().catch(()=>{});
  const audit=await page.evaluate(()=>{
   const visible=n=>n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden',box=s=>document.querySelector(s)?.getBoundingClientRect(),style=s=>{const n=document.querySelector(s);return n?getComputedStyle(n):null;};
   const panel=box('.companion-open'),resize=box('.memo-resize'),history=box('.memo-toolbar .memo-history'),remove=style('.reply-photo-remove'),excerpt=style('.note-excerpt'),editor=style('.note-body-input');
   const badIcons=[...document.querySelectorAll('.art-frame')].filter(visible).map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})).filter(b=>b.w<10||b.w>44||Math.abs(b.w-b.h)>.2);
   return {overflow:document.documentElement.scrollWidth>innerWidth+2,missing:[...document.images].filter(n=>visible(n)&&!n.naturalWidth).map(n=>n.getAttribute('src')),badIcons,
    noteOutside:!!panel&&(panel.left< -1||panel.right>innerWidth+1||panel.bottom>innerHeight+1),resizeOutside:!!panel&&!!resize&&(resize.left<panel.left||resize.bottom>panel.bottom),historyMissing:!!panel&&!history,
    excerptWrong:!!excerpt&&excerpt.whiteSpace!=='pre-wrap',unequalCards:[...document.querySelectorAll('.note-swipe-row')].some(n=>Math.abs(n.getBoundingClientRect().height-124)>.2),
    removalWrong:!!remove&&(remove.backgroundColor!=='rgb(204, 68, 62)'||parseFloat(remove.width)!==20||parseFloat(remove.height)!==20||remove.borderRadius!=='50%'),
    roots:document.querySelectorAll('.reply-thread').length,children:document.querySelectorAll('.child-reply').length,editorBackground:editor?.backgroundColor,
    tabPainted:[...document.querySelectorAll('.guide-library .atlas-tabs>button,.guide-library .atlas-rail button')].some(n=>getComputedStyle(n).backgroundColor!=='rgba(0, 0, 0, 0)'),
    artSources:[...new Set([...document.querySelectorAll('.art-atlas')].map(n=>n.getAttribute('src')))]};
  });
  const allowedCrossing=['notesDragging','notesMagnet'].includes(kind);results.push({theme,kind,file,width,height,...audit,allowedCrossing});
  if(width===390&&selected.has(kind))await page.screenshot({path:resolve(out,theme+'-'+kind+'.png')});
  await page.close();
 }
 await context.close();
}
}finally{await browser.close();}
const failures=results.filter(r=>r.overflow||r.missing.length||r.badIcons.length||(r.noteOutside&&!r.allowedCrossing)||r.resizeOutside||r.historyMissing||r.excerptWrong||r.unequalCards||r.removalWrong||r.tabPainted||(r.kind==='threadedPost'&&r.children!==0)||(r.kind==='threadedPostExpanded'&&r.children>6));
writeFileSync(resolve(out,'audit.json'),JSON.stringify({version:'0.4.61',scope:'Actual-source browser projections. Native gestures, FPS, camera/model accuracy, freeze resolution, deployment and experience Upload remain separate.',profiles,checked:results.length,failed:failures.length,results},null,2)+'\n');
console.log(JSON.stringify({checked:results.length,failed:failures.length,failures},null,2));if(failures.length)process.exitCode=1;
