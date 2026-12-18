const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const {chromium}=require('playwright');
const dir=path.resolve(process.argv[2]),manifest=JSON.parse(fs.readFileSync(dir+'/source-routes.json'));
// Probe locally generated WXML/WXSS fixtures. Never load external pages or mutate application data.
const picked=manifest.filter(r=>new RegExp(process.argv[3]||'').test(r.filename)),rows=[];
if(!picked.length)throw Error('No matching source views');
let queue=[];
async function check(frame){
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const r=e=>e.getBoundingClientRect(),rect=e=>[r(e).x,r(e).y,r(e).width,r(e).height].map(Math.round);
 const visible=e=>!!(e&&e.offsetWidth&&e.offsetHeight&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).opacity!=='0');
 const width=innerWidth,height=innerHeight,st=frame.state;
 const out={initial:[],targets:[],name:frame.filename,path:frame.hostRoute,extra:document.documentElement.scrollWidth-width,broken:[...document.images].filter(i=>i.src&&!i.naturalWidth).length,missing:[],blocked:[],scrolls:[],risks:[],boxes:{},inspected:0};
 function describe(e){return e&&(e.getAttribute('class')||e.nodeName).trim().split(' ').filter(a=>!['component-button','overlay-button','button-with-icon'].includes(a)).slice(0,2).join(' ')}
 const limits=frame.visibleHeight||height;
 function hit(e,what){
   // Restore the scroll position on every checked ancestor. Only scroll real scroll views.
   const back=[];
   const before=r(e),mx=before.x+before.width/2,my=before.y+before.height/2;
   if((['journalDeck','mapBHome','chatKeyboard','groupKeyboard'].includes(st) || st==='identifyZoomOpen'&&e.matches('.zoom-chip,.zoom-preset,.shutter,.capture-side')) && (!e.contains(document.elementFromPoint(mx,my))||my>limits||before.left<-.5||before.right>width+.5||before.bottom>limits+.5))out.initial.push([what,rect(e)]);
   if(!e.disabled&&e.contains(document.elementFromPoint(mx,my))&&my<limits&&!e.matches('textarea,input')){
    const tag=e.dataset.hitCheck||String(out.targets.length);e.dataset.hitCheck=tag;
    out.targets.push([tag,what,Math.round(mx),Math.round(my)]);
   }
   for(let a=e.parentElement;a;a=a.parentElement){
    if(a.tagName!=='WX-SCROLL-VIEW')continue;
    const s=getComputedStyle(a);back.push([a,a.scrollTop,a.scrollLeft]);
    if(/auto|scroll/.test(s.overflowY)&&a.scrollHeight>a.clientHeight)a.scrollTop+=r(e).y+r(e).height/2-r(a).y-a.clientHeight/2;
    if(/auto|scroll/.test(s.overflowX)&&a.scrollWidth>a.clientWidth)a.scrollLeft+=r(e).x+r(e).width/2-r(a).x-a.clientWidth/2;
   }
   const b=r(e),x=b.x+b.width/2,y=b.y+b.height/2;
   let top=document.elementFromPoint(x,y);
   out.inspected++;
   if(!(top&&e.contains(top))||y>=limits)out.blocked.push([what,describe(e),rect(e),describe(top)]);
   else if(b.height<34||b.width<34)out.risks.push([what,'size',rect(e)]);
   for (const [a,y,x] of back.reverse()){a.scrollTop=y;a.scrollLeft=x;}
 }
 function controls(sel,required=true){
   for(const s of sel.split(',')){
    const group=all(s).filter(visible);
    if(required&&!group.length)out.missing.push(s);
    for(let e of group)hit(e,s);
   }
 }
 for(const s of ['.gallery-action-rail','.deck-active .deck-card','.journal-deck-frame','.library-shelf-links','.paper-cloud','.map-actions','.map-toolbar','.capture-console','.capture-tools-scroll','.capture-footer','.zoom-preset-list','.live-mode','.thread-messages','.chat-input','.chat-dock','.chat-heading','.message-scroll-window','.zoom-presets','.zoom-chip','.zoom-preset-content','.map-dock','.search-results','.sheet-frame','.dialog-heading','.dialog-input','.qa-capsule']){
  const e=$(s);if(visible(e))out.boxes[s]=[...rect(e),e.scrollWidth,e.scrollHeight];
 }
 if(st==='identifyZoomOpen'&&$('.zoom-preset-list')&&$('.zoom-preset-list').scrollWidth>$('.zoom-preset-list').clientWidth+1)out.initial.push(['zoom preset strip']);
 if(st==='journalDeck'&&$('.gallery-action-rail')&&$('.gallery-action-rail').scrollHeight>$('.gallery-action-rail').clientHeight+1)out.initial.push(['gallery rail']);
 const scrollers=all('wx-scroll-view').filter(e=>visible(e)&&/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.scrollHeight-e.clientHeight>2);
 for(const a of scrollers){
   const y=scrollY,start=a.scrollTop,max=a.scrollHeight-a.clientHeight;
   a.scrollTop=max; const stop=a.scrollTop; a.scrollTop=0;const back=a.scrollTop;a.scrollTop=start;
   out.scrolls.push([describe(a),a.clientHeight,max,Math.abs(stop-max)<2&&back===0&&y===scrollY]);
 }
 if(st==='journalDeck')controls('.library-tools-button,.library-new,.library-resume,[data-wx-bindtap="openDraft"],[data-wx-bindtap="openReader"],.gallery-delete,[data-wx-bindtap="shareJournal"]');
 if(st==='mapBHome')controls('.compact-actions button,.preview-main,.preview-locate,.map-dock .summary-main',false);
 if(st==='journalShare')controls('.journal-share .ui-close,.journal-share .sheet-measure button');
 if(st==='mapBHome')controls('[data-wx-bindtap="position"],[data-wx-bindtap="saveMapPlace"],.map-toolbar button,[data-wx-bindtap="findBirds"]');
 if(st==='mapBRecords')controls('[data-wx-bindtap="closeList"],[data-wx-bindtap="focusRecord"]');
 if(st==='mapBSearch')controls('.results-close,.species-result');
 if(st==='mapBInspectorBird')controls('[data-wx-bindtap="closeDetail"],[data-wx-bindtap="changeTab"]');
 if(['identifyZoomOpen','identifyLive','identifyTarget','identifyControls'].includes(st)){
   controls('.shutter,.capture-side,.live-mode button,.zoom-chip,.clue-handle');
   if(st==='identifyZoomOpen'&&!$('.zoom-disabled'))controls('.zoom-step,.zoom-preset');
 }
 if(st==='identifyPaused'||st==='identifyCameraError')controls('[data-wx-bindtap="resumeOrDemo"],.camera-cover-actions .quiet,.capture-side,.live-mode button');
 if(st==='mapBFiltersOpen')controls('.map-toolbar button,.filter-control');
 if(st==='dialogKeyboard')controls('.dialog-input,.dialog-heading button');
 if(st==='inbox'||st==='inboxDirect'||st==='inboxActivity'){
   controls('.inbox-tabs button');
   if(st!=='inboxActivity'){
    if($('.inbox-section-switch'))controls('.inbox-section-switch button');
    if(!$('.inbox-section-switch')||st==='inboxDirect')controls('.direct-filters button');
   }
 }
 if(['chat','group','chatLongInput','chatKeyboard','groupKeyboard','chatScrolled'].includes(st))controls('.chat-input textarea,.tool-toggle,.send-chat,.voice-toggle');
 if(st==='chatScrolled')controls('.latest-messages');
 if(st==='forum')controls('.forum-tab,.forum-messages,.drafts-entry,.feed-library-link');
 if(st==='groupSettings')controls('[data-wx-bindtap="closeSettings"],[data-wx-bindtap="selectSettingsTab"]');
 if(st==='libraryCalendar')controls('.calendar-panel .ui-close,[data-wx-bindtap="apply"]');
 if(st==='editorLayers')controls('.sheet-frame .ui-close,.sheet-frame .sheet-measure button:last-child',false);
 return out;
}
async function batch(){const b=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox','--disable-gpu']});try{
 async function run(){
 const p=await b.newPage({hasTouch:true});let frame;const errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
 while(frame=queue.shift()){await p.setViewportSize({width:frame.width,height:frame.height});await p.goto(pathToFileURL(path.join(dir,frame.filename)).href);
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));for(let a of document.getAnimations())try{a.finish()}catch{}});
 const row=await p.evaluate(check,frame);
 row.taps=0;row.missedTaps=[];
 if(process.env.TOUCH_PROBE&&row.targets.length){
  await p.evaluate(()=>{window.tapped=[];document.addEventListener('touchstart',e=>window.tapped.push(e.target.closest('[data-hit-check]')?.dataset.hitCheck||'?'),{capture:true,passive:true})});
  const index=(frame.width+(frame.theme==='dark'?1:0))%row.targets.length,[tag,sel,x,y]=row.targets[index];
  await p.touchscreen.tap(x,y);
  const landed=await p.evaluate(()=>window.tapped[0]);row.taps=1;
  if(landed!==tag)row.missedTaps.push([sel,x,y,landed]);
 }
 delete row.targets;rows.push({...row,errors:errors.splice(0)});
 }
 await p.close();
 }
 await Promise.all(Array.from({length:Number(process.env.PROBE_PAGES||4)},run))}finally{await b.close();}
}
(async()=>{
 for(let i=0;i<picked.length;i+=152){
   queue=picked.slice(i,i+152);
   await batch();
   console.log(rows.length+'/'+picked.length);
 }
 if(rows.length!==picked.length||new Set(rows.map(x=>x.name)).size!==picked.length)throw Error('Incomplete or duplicate views');
 fs.writeFileSync(dir+'/access.json',JSON.stringify(rows.sort((a,b)=>a.name.localeCompare(b.name)),null,1));const failures=rows.filter(x=>x.extra>0||x.broken||x.errors.length||x.blocked.length||x.missing.length||x.initial.length||x.missedTaps.length||x.scrolls.some(a=>!a.at(-1)));
 console.log(rows.length,'views,',failures.length,'flagged');
 if(failures.length)process.exitCode=1;
})().catch(e=>{console.log(e);process.exitCode=1;})
