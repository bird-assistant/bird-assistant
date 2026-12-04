// Actual-source browser projections. Native WeChat layout, bridge FPS and service acceptance are separate.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const {chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const packed=process.env.BIRD_CHROMIUM_MODULE?(await import(pathToFileURL(process.env.BIRD_CHROMIUM_MODULE).href)).default:null;
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||(packed?await packed.executablePath():undefined),headless:true,args:[...(packed?.args||['--no-sandbox']),'--allow-file-access-from-files']});
const out=resolve(root,'docs/design/delivery-0.4.66/browser'),temp=mkdtempSync(resolve(tmpdir(),'bird-0466-browser-'));mkdirSync(out,{recursive:true});
const defaultStates=['notesList','notesEdit','notesShare','notesOpen','notesSmall','notesKeyboard','birdLibrary','libraryMotion','libraryRailMotion','librarySettled','backupReady','backupImport','sharedJournal','sharedJournalSecond','sharedJournalPrivate','sharedJournalUnavailable','finderDensity','finderDensityFallback','finderFilters','finderAI','personalSettings','personalHome','growth','mapIdle','singleSighting','forum','forward','chatTools','journalReader','editorPhotoMetadata','captureRecovery','captureRecoveryLater','captureRecoveryEmpty','captureRecoveryDamaged','collectionOffline','collectionSearch','collectionEmpty','collectionLong','personalTools','journalShare','receivedEmpty','receivedList','receivedLater','receivedBusy','receivedError','receivedSend','receivedSendReady','receivedReader','receivedReaderSecond','receivedReaderFonts','receivedReaderZoom','receivedReaderResume','receivedReaderSaveError','receivedReaderLongTitle','receivedReaderBusy','receivedContents','receivedContentsBookmarks','receivedContentsSearch','receivedContentsEmpty','receivedContentsLong','receivedContentsKeyboard'];
defaultStates.push('editorAudio','editorVideo','editorMediaHome','journalMediaReader','receivedMediaReader','mediaPlayerAudio','mediaPlayerVideo','mediaPlayerError','mediaPlayerPlaying','badgeEarned','badgeLocked','badgeShareBusy','badgeShareError','tripLocationReady','tripLocationUnavailable','finderLocationReady','finderLocationUnavailable');
const states=process.env.BIRD_DELIVERY_STATES?process.env.BIRD_DELIVERY_STATES.split(','):defaultStates;
const profileFile=process.env.BIRD_DELIVERY_PROFILES||'scripts/delivery-0465-profiles.json';
const profiles=JSON.parse(readFileSync(resolve(root,profileFile),'utf8')).profiles,results=[],animations=[];
try{
 for(const theme of ['light','dark']){
  const folder=resolve(temp,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--delivery-0466'],{cwd:root,env:{...process.env,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_CAPSULE:'1',BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_PROFILES:profileFile,BIRD_LAYOUT_STATES:states.join(',')},stdio:'pipe'});
  const context=await browser.newContext({deviceScaleFactor:2});
  for(const file of readdirSync(folder).filter(f=>f.endsWith('.html')).sort()){
   const [,widthText,heightText]=file.match(/-(\d+)x(\d+)\.html$/),width=+widthText,height=+heightText,kind=file.split('-')[0],profile=profiles.find(p=>file.includes('-'+p.id+'-'));
   // Browser emulation does not supply a native safe-area API. Project that known fixture value explicitly.
   const path=resolve(folder,file);writeFileSync(path,readFileSync(path,'utf8').replaceAll('env(safe-area-inset-bottom)',profile.safeBottom+'px'));
   const page=await context.newPage();await page.setViewportSize({width,height});await page.goto(pathToFileURL(path).href);await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(280);
   const audit=await page.evaluate((kind)=>{
    const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden',rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};},box=s=>{const n=document.querySelector(s);return n&&rect(n);},inside=(a,b)=>a.x>=b.x-.6&&a.y>=b.y-.6&&a.right<=b.right+.6&&a.bottom<=b.bottom+.6;
    const icons=[...document.querySelectorAll('.art-frame')].filter(visible),badIcons=icons.filter(n=>{const r=rect(n);return r.width<9||r.width>45||Math.abs(r.width-r.height)>.5;}).map(n=>({class:n.className,...rect(n)}));
    const controls=['.memo-history','.memo-minimize','.notes-trash-button','.shared-pagination button','.received-navigation button','.received-import','.received-primary','.received-pin','.received-reader-action','.received-page-arrow','.received-contents-close','.received-contents-pin'],clipped=[];
    for(const selector of controls)for(const button of document.querySelectorAll(selector)){if(!visible(button))continue;const icon=button.querySelector('.art-frame');if(icon&&!inside(rect(icon),rect(button)))clipped.push({selector,button:rect(button),icon:rect(icon)});}
    const library=box('.library-entry'),libraryBook=box('.library-book'),libraryOutside=!!library&&(library.right>innerWidth-96||!!libraryBook&&!inside(libraryBook,library));
    const history=box('.memo-history'),minimize=box('.memo-minimize'),panel=box('.companion-open');
    const painted=[...document.querySelectorAll('.guide-library .atlas-tabs>button,.guide-library .atlas-rail button')].filter(n=>getComputedStyle(n).backgroundColor!=='rgba(0, 0, 0, 0)').map(n=>n.className);
    const badIndicators=[...document.querySelectorAll('.atlas-tab-indicator,.atlas-rail-indicator')].filter(n=>parseFloat(getComputedStyle(n).borderRadius)<8||getComputedStyle(n).transform!=='none').map(n=>n.className);
    const finderTop=box('.finder-top'),finderBottom=box('.finder-bottom'),finderOverlap=!!finderTop&&!!finderBottom&&finderTop.x<finderBottom.right-1&&finderTop.right>finderBottom.x+1&&finderTop.y<finderBottom.bottom-1&&finderTop.bottom>finderBottom.y+1;
    const modes=[...document.querySelectorAll('.finder-mode')].map(rect),modeWrap=modes.length===3&&Math.max(...modes.map(r=>r.y))-Math.min(...modes.map(r=>r.y))>1;
    const switchTrack=box('.notes-companion-switch'),switchThumb=box('.notes-switch-thumb');
    const expected=kind.startsWith('received')?'.received-books':kind==='personalTools'?'.menu-row-library':kind.startsWith('captureRecovery')?'.capture-recovery-page':kind.startsWith('collection')?'.journal-collection':kind==='mapIdle'?'.field':kind==='birdLibrary'?'.guide-library':kind.startsWith('mapBirdAudio')?'.species-actions':'';const wrongScreen=!!expected&&!document.querySelector(expected);
    const cap=box('.qa-capsule'),overlap=(a,b)=>a.x<b.right-.5&&a.right>b.x+.5&&a.y<b.bottom-.5&&a.bottom>b.y+.5,capsuleClipped=cap?[...document.querySelectorAll('.header button,.header .heading,.community-topbar button')].filter(visible).filter(n=>overlap(rect(n),cap)).map(n=>({class:n.className,...rect(n)})):[];
    const stage=box('.received-stage'),bookPage=box('.received-stage .reader-page'),readerClipped=!!stage&&!!bookPage&&!document.querySelector('.received-zoom')&&!inside(bookPage,stage);
    const contentsTarget=document.querySelector('.contents-row-current'),contentsViewport=box('.received-contents-scroll'),contentsCurrentHidden=!!contentsTarget&&!!contentsViewport&&kind==='receivedContentsLong'&&!overlap(rect(contentsTarget),contentsViewport);const contents=box('.received-contents'),contentsSearch=box('.received-contents-search'),contentsClose=box('.received-contents-close'),contentsScroll=box('.received-contents-scroll'),contentsOutside=!!contents&&(contents.x<-.5||contents.right>innerWidth+.5||contents.y<-.5||contents.bottom>innerHeight+.5),contentsClipped=!!contents&&(!!contentsSearch&&!inside(contentsSearch,contents)||!!contentsClose&&!inside(contentsClose,contents)||!!contentsScroll&&contentsScroll.height<1),readerControls=box('.received-controls'),footerButtons=[...document.querySelectorAll('.received-footer>button')].map(rect),footerMisaligned=footerButtons.length===3&&(Math.max(...footerButtons.map(r=>r.y))-Math.min(...footerButtons.map(r=>r.y))>.5||Math.max(...footerButtons.map(r=>r.height))-Math.min(...footerButtons.map(r=>r.height))>.5),smallReaderLabels=[...document.querySelectorAll('.received-reader-action')].filter(visible).filter(n=>parseFloat(getComputedStyle(n).fontSize)<14).map(n=>n.className);
    const mediaPlayer=box('.clip-panel'),badgePanel=box('.badge-detail-panel'),activePanel=mediaPlayer||badgePanel,activeBody=box(mediaPlayer?'.clip-body':'.badge-detail-body');
    const panelOutside=!!activePanel&&(activePanel.x<-.5||activePanel.right>innerWidth+.5||activePanel.y<-.5||activePanel.bottom>innerHeight+.5||!!cap&&activePanel.y<cap.bottom-.5),panelBodyClipped=!!activePanel&&!!activeBody&&!inside(activeBody,activePanel);
    const required=kind.startsWith('mediaPlayer')?'.clip-panel':kind.startsWith('badge')?'.badge-detail-panel':kind.startsWith('tripLocation')?'.trip-area-label':kind.startsWith('finderLocation')?'.finder-area-label':kind==='journalMediaReader'||kind==='receivedMediaReader'?'.reader-media-card':kind.startsWith('editor')&&['editorAudio','editorVideo','editorMediaHome'].includes(kind)?'.editor-media-card':'';
    const missingNewState=!!required&&!document.querySelector(required);
    const newControls=['.clip-close','.clip-action','.badge-detail-close','.badge-feature-button','.badge-share-actions button','.badge-save-card'];
    const badNewControls=newControls.flatMap(selector=>[...document.querySelectorAll(selector)].filter(visible).filter(n=>{const r=rect(n);return r.width<36||r.height<36||activePanel&&(r.x<activePanel.x-.5||r.right>activePanel.right+.5);}).map(n=>({selector,...rect(n)})));
    let inaccessibleNewControl=false;const scroller=document.querySelector(mediaPlayer?'.clip-body':'.badge-detail-body'),last=scroller&&[...scroller.querySelectorAll('button')].at(-1);if(scroller&&last){const previous=scroller.scrollTop,bounds=rect(scroller),target=rect(last);if(target.bottom>bounds.bottom)scroller.scrollTop+=target.bottom-bounds.bottom+2;inaccessibleNewControl=!inside(rect(last),rect(scroller));scroller.scrollTop=previous;}
    return {inaccessibleNewControl,panelOutside,panelBodyClipped,missingNewState,badNewControls,contentsCurrentHidden,wrongScreen,readerClipped,contentsOutside,contentsClipped,footerMisaligned,smallReaderLabels,capsuleClipped,libraryOutside,overflow:document.documentElement.scrollWidth>innerWidth+1,missing:[...document.images].filter(n=>visible(n)&&!n.naturalWidth).map(n=>n.getAttribute('src')),badIcons,clipped,painted,badIndicators,finderOverlap,modeWrap,
     toolbarOverlap:!!history&&!!minimize&&history.right>minimize.x+.5,noteOutside:!!panel&&(panel.x<-.5||panel.right>innerWidth+.5||panel.y<-.5||panel.bottom>innerHeight+.5),switchOutside:!!switchTrack&&!!switchThumb&&!inside(switchThumb,switchTrack)};
   },kind);
   results.push({theme,kind,profile:profile.id,width,height,...audit});
   if(kind==='personalTools')await page.locator('.menu-row-library').scrollIntoViewIfNeeded();
   if(width===390||width===320&&['editorAudio','editorVideo','mediaPlayerAudio','mediaPlayerVideo','mediaPlayerError','badgeEarned','badgeLocked','badgeShareError','tripLocationReady','finderLocationReady'].includes(kind)||height===360&&['editorAudio','mediaPlayerAudio','mediaPlayerVideo','badgeEarned','tripLocationReady','finderLocationReady'].includes(kind)||width===320&&(['notesOpen','notesSmall','birdLibrary','finderDensity','personalTools','receivedSend','receivedReader','receivedReaderSecond','receivedList','receivedContents','receivedContentsKeyboard','receivedReaderLongTitle'].includes(kind)||kind.startsWith('mapBirdAudio'))||height===360&&(kind.startsWith('receivedReader')||kind.startsWith('receivedContents')))await page.screenshot({path:resolve(out,`${theme}-${kind}-${width}.png`)});
   if(kind==='birdLibrary'&&width===390){
    const {libraryJelly,libraryJellyStyle}=require(resolve(root,'.test-build/field/services/library-motion.js'));
    for(const vertical of [false,true]){
     const selector=vertical?'.atlas-rail-indicator':'.atlas-tab-indicator',count=vertical?await page.locator('.atlas-rail button').count():3;
     await page.locator(selector).evaluate((n,data)=>{n.className='atlas-'+(data.vertical?'rail':'tab')+'-indicator';n.setAttribute('style',data.style);},{vertical,style:libraryJellyStyle(libraryJelly(0,0,count,0),vertical)});
     await page.waitForTimeout(280);
     await page.locator(selector).evaluate((n,data)=>{n.setAttribute('style',data.style);n.classList.add('atlas-jelly-'+(data.vertical?'v':'h')+'-a');},{vertical,style:libraryJellyStyle(libraryJelly(0,2,count,0),vertical)});
     await page.waitForTimeout(100);
     const stretch=await page.locator(selector).evaluate(n=>({radius:getComputedStyle(n).borderRadius,transform:getComputedStyle(n).transform,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height}));
     await page.screenshot({path:resolve(out,`${theme}-${vertical?'rail':'tabs'}-in-motion.png`)});
     await page.waitForTimeout(420);
     const settled=await page.locator(selector).evaluate(n=>({radius:getComputedStyle(n).borderRadius,transform:getComputedStyle(n).transform,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height}));
     animations.push({theme,vertical,stretch,settled});
    }
   }
   await page.close();
  }
  await context.close();
 }
}finally{await browser.close();}
const failures=results.filter(r=>r.inaccessibleNewControl||r.panelOutside||r.panelBodyClipped||r.missingNewState||r.badNewControls.length||r.contentsCurrentHidden||r.wrongScreen||r.readerClipped||r.contentsOutside||r.contentsClipped||r.footerMisaligned||r.smallReaderLabels.length||r.capsuleClipped.length||r.libraryOutside||r.overflow||r.missing.length||r.badIcons.length||r.clipped.length||r.painted.length||r.badIndicators.length||r.finderOverlap||r.modeWrap||r.toolbarOverlap||r.noteOutside||r.switchOutside);
const report={version:'0.4.66',engine:'Chromium source projection; native WeChat acceptance remains pending',browser:browser.version(),profiles,checked:results.length,failed:failures.length,animations,results};
writeFileSync(resolve(out,process.env.BIRD_DELIVERY_AUDIT||'audit.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checked:results.length,failed:failures.length,failures,animations},null,2));if(failures.length)process.exitCode=1;
