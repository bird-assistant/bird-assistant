// Uses compiled controllers and source templates, not WeChat's native view engine.
// Run after verify. Playwright and both browser engines live outside the mini-program.
const {chromium,webkit}=require('playwright');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const suite=require('./windows-04135.json');
const stress=process.env.WINDOW_SET==='stress';
const fromReport=process.argv.includes('--display-stdin');
function reportedProfile(){
 const input=fs.readFileSync(0,'utf8').replace(/^\uFEFF/,'');
 let report;
 try{report=JSON.parse(input);}catch{throw Error('Expected display report JSON on stdin');}
 const keyboard=process.env.BIRD_IME?Number(process.env.BIRD_IME):undefined;
 return require('./display-window.cjs').displayWindow(report,keyboard);
}
const profiles=fromReport?[reportedProfile()]:stress?suite.stressProfiles:suite.profiles;
const crossApp=process.env.WINDOW_SET==='routes';
const catalog=require('./routes-04138.json');
const states=process.env.WINDOW_SET==='sharing'?['forward','studioEmpty','studioPost','networkPublish','networkExportAllowed','receivedSend','receivedSendReady','finderRecords','finderDensity','finderAI','notesList','backupReady','personalCalendar','editorSquarePan','editorSquareSelected','editorSquareZoom','editorPages','journalDeck','flock','compose']:crossApp?[...new Set([...Object.values(catalog.routes),...catalog.additional])]:stress?suite.stressStates:suite.states;
const root=path.resolve(__dirname,'..');
const engine=process.env.BIRD_ENGINE||'chromium';
if(!['chromium','webkit'].includes(engine))throw Error('Choose chromium or webkit');
const out=path.resolve(process.env.BIRD_REVIEW_DIR||path.join(root,'.test-output',engine==='webkit'?'webkit-04135':'windows-04135'));
const chosen=(value,key)=>!process.env[key]||process.env[key].split(',').includes(value);
const windows=fromReport?profiles:profiles.filter(p=>chosen(p.id,'WINDOWS')),scenes=states.filter(s=>chosen(s,'SCENES'));
const themes=['light','dark'].filter(t=>chosen(t,'THEMES'));
if(!windows.length||!scenes.length||!themes.length)throw Error('Empty review selection');
fs.mkdirSync(out,{recursive:true});

async function measure({state,profile,scroll,pull}){
 const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
 const box=node=>{const b=node?.getBoundingClientRect();return b&&[b.left,b.top,b.right,b.bottom].map(v=>Math.round(v*10)/10)};
 const r=s=>box(q(s)), safe=innerHeight-profile.safeBottom;
 const header=profile.headerHeight??(profile.statusBarHeight+44);
 const edge=Number(q('meta[name=bird-visible-height]').content);
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 await document.fonts.ready;
 if(state==='dialogPressed')q('.dialog-actions .dialog-cancel')?.classList.add('dialog-pressed');
 if(['personalCalendar','personalBirds','personalFavorites'].includes(state))q('.album-tabs')?.scrollIntoView({block:'start'});
 if(state==='personalCalendar'&&document.querySelector('.checkin-action'))q('.checkin-action').scrollIntoView({block:'center'});
 if(state==='comparisonPage')q('.compare-heading')?.scrollIntoView({block:'center'});
 if(state==='editorPages'){
   const item=scroll?all('.book-page-item').at(-1):q('.book-page-item');
   const strip=q('.book-page-strip');
   if(item&&strip)strip.scrollLeft+=item.getBoundingClientRect().left-strip.getBoundingClientRect().left-1;
 }
 if(state==='composePhotos')q('.post-media-grid')?.scrollIntoView({block:'center'});
 const target=state==='journalPickerOpen'?q('.journal-picker .sheet-scroll'):state==='photoAssistant'?q('.ai-sheet .sheet-scroll'):['mapTripSetup','personalTransfer','backupReady'].includes(state)?document.scrollingElement:null;
 if(state==='photoRetry'){const id=q('.ai-sheet .sheet-scroll')?.getAttribute('scroll-into-view');if(id)document.getElementById(id)?.scrollIntoView({block:'start'});}
 if(state==='photoAssistant'||state==='photoClear')q('.ai-photo-line')?.scrollIntoView({block:'center'});
 if(state.startsWith('editor')){
  const content=q('.canvas-scroll');
  if(content){
   content.scrollLeft=Number(content.getAttribute('scroll-left'))||0;
   content.scrollTop=Number(content.getAttribute('scroll-top'))||0;
  }
 }
 if(state==='editorCaption')q('.text-position-options')?.scrollIntoView({block:'center'});
 if(scroll&&state==='composePhotos')all('.compose-order').at(-1)?.scrollIntoView({block:'center'});
 else if(scroll&&target)target.scrollTop=target.scrollHeight;
 await frame();await frame();
 const problems=[],v={},check=(condition,msg)=>{if(!condition)problems.push(msg)};
 const need=(name,selector,limit=safe,min=0)=>{
  const a=v[name]=r(selector);check(a&&a[2]>a[0]&&a[3]>a[1]&&a[0]>=-.5&&a[2]<=innerWidth+.5&&a[1]>=min-.5&&a[3]<=limit+.5,name);
  return a;
 };
 if(profile.headerHeight){
  const bar=r('.projection-app-header .header');
  if(bar)check(Math.abs(bar[3]-bar[1]-header)<1,'reported header');
 }
 const overflow=document.documentElement.scrollWidth-innerWidth,broken=all('img').filter(i=>i.src&&i.clientWidth&&!i.naturalWidth);
 check(overflow<=0,'width');check(!broken.length,'image');
 if(target)v.scrollMetrics=[target.scrollTop,target.scrollHeight,target.clientHeight];
 if(['notesOpen','notesKeyboard','notesDragging'].includes(state)){
  const panel=v.note=r('.companion-open');
  check(panel&&panel[1]>=header-1&&panel[3]<=Math.min(safe,edge)+.5,'note bounds');
  if(state==='notesKeyboard')check(edge===innerHeight-profile.ime,'note keyboard');
  if(state==='notesDragging')check(panel&&panel[0]<0&&-panel[0]<(panel[2]-panel[0])*.25,'note drag');
 }
 if(q('.journal-name-row .editor-overview')){
   const zoom=q('.editor-overview'),pad=q('.editor-pan');
   for(const el of [zoom,pad].filter(Boolean)){
     const b=el.getBoundingClientRect();
     const point=document.elementFromPoint(b.x+22,b.y+22);
     const blocked=!!point?.closest('.color-backdrop,.color-dialog');
     check(!el.matches('button')&&getComputedStyle(el).position==='relative'&&b.width===44&&b.height===44,'isolated editor touch control');
     if(state==='editorPalette')check(blocked,'palette must intercept stage taps');
     else if(!['photoAssistant','photoClear','photoRetry'].includes(state))check(el.contains(point),'touch control reachable');
   }
   const stage=q('.stage-sticky').getBoundingClientRect(),z=zoom.getBoundingClientRect();
   for(let x=stage.x+4;x<stage.right;x+=12)for(let y=stage.y+4;y<stage.bottom;y+=12){
     if(x<z.left||x>=z.right||y<z.top||y>=z.bottom)
       if(zoom.contains(document.elementFromPoint(x,y)))throw Error('zoom intercepts stage');
   }
   v.zoom=box(zoom);v.pan=box(pad);
 }
 if(state==='flock'){
   const layer=q('.pull-refresh');
   check(!layer.closest('wx-scroll-view')&&getComputedStyle(layer).position==='fixed'&&Math.abs(layer.getBoundingClientRect().top-header)<1,'independent pinned pull');
   for(const selector of ['.pull-refresh','.swan-lane','.refresh-caption']){
     const box=v[selector]=r(selector);
     check(box&&Math.abs((box[0]+box[2])/2-innerWidth/2)<=1&&box[3]>box[1],selector+' centre');
   }
   const dy=Number(pull||0);
   const caption=q('.refresh-caption').textContent.trim();
   const expected=dy===0?'正在更新鸟讯':dy>=64?'松开刷新':'下拉看看新鸟讯';
   v.caption=caption;v.laneOpacity=Number(getComputedStyle(q('.swan-lane')).opacity);
   check(caption===expected&&Math.abs(v.laneOpacity-(dy?Math.min(1,Math.floor(dy)/64):1))<.001,'pull stage');
   const strips=all('.swan-art');
   check(strips.length===3&&strips.every(i=>i.naturalWidth===18*i.naturalHeight&&i.naturalHeight>0),'swan artwork');
   const plumage=q('.pull-refresh').classList.contains('ui-dark')?'ivory':'black';
   check(strips[0]?.src.endsWith('/swan-'+plumage+'.png')&&strips.slice(1).every(i=>i.src.endsWith('/swan-cygnet.png')),'theme and cygnets');
   v.strips=strips.map(i=>{
     const clip=i.parentElement,b=clip.getBoundingClientRect(),art=i.getBoundingClientRect(),pose=(b.left-art.left)/b.width;
     check(getComputedStyle(clip).overflowX==='hidden'&&Math.abs(art.width-b.width*12)<.1&&art.height===b.height,'sprite crop');
     check(pose>=-.01&&pose<11.01&&Math.abs(pose-Math.round(pose))<.01,'partial pose');
     return [b.width,b.height,Math.round(pose)];
   });
 }
 if(state==='composePhotos'){
   const tiles=[...document.querySelectorAll('.post-media-grid .post-media-item')];
   v.tiles=tiles.map(t=>{const a=t.querySelector('.post-media-square').getBoundingClientRect(),b=t.querySelector('.compose-order text,.compose-order .wx-text,.compose-order> :nth-child(2)').getBoundingClientRect();
     const cross=t.querySelector('.post-media-cross').getBoundingClientRect(),details=t.querySelector('.post-media-details');
     check(Math.abs(cross.x+cross.width/2-a.right)<=3&&Math.abs(cross.y+cross.height/2-a.top)<=3,'attachment corner');
     if(details)check(getComputedStyle(details).alignItems==='center'&&details.getBoundingClientRect().height>=44,'parameter label centred');
     check(Math.abs(a.width-a.height)<1&&a.width>=87.9,'square tile');
     check(Math.abs(b.left+b.width/2-a.left-a.width/2)<1,'centred index');
     const pair=t.querySelectorAll('.compose-order button');
     check(pair.length===2&&pair[0].getBoundingClientRect().right<=pair[1].getBoundingClientRect().left+.5,'order targets');
     return [a.left,a.top,a.width,a.height];});
   check(tiles.length>=3,'three attachment fixture');
   const first=v.tiles.filter(b=>Math.abs(b[1]-v.tiles[0][1])<2);
   if(scroll){
     const last=tiles.at(-1);v.lastOrder=box(last.querySelector('.compose-order'));v.footer=r('.compose-footer');
     check([...last.querySelectorAll('.compose-order button')].filter(el=>!el.disabled).every(el=>{
       const [x,y,r,b]=box(el);return el.contains(document.elementFromPoint((x+r)/2,(y+b)/2));
     }),'last order buttons reachable');
   }
   check(first.length===(innerWidth<320?2:3),'column count');
 }
 if(state==='personalTransfer'){
   const buttons=all('.move-card button');
   check(buttons.length===6,'migration choices');
   for(const button of buttons){
     const b=button.getBoundingClientRect(),p=button.parentNode.getBoundingClientRect();
     check(b.height>=44&&Math.abs(b.left-p.left-(p.right-b.right))<1&&button.scrollWidth<=button.clientWidth+1,'migration button bounds');
   }
 }
 if(state==='pickerSelected'){
   const pin=need('marker','.fixture-pin'),map=r('wx-map.picker');
   need('locate','.picker-near');need('confirm','.picker-panel .picker-confirm');
   const dismiss=need('cancel','.picker-actions .picker-cancel');
   check(dismiss&&dismiss[3]-dismiss[1]>=44&&Math.abs(dismiss[1]-v.confirm[1])<1,'picker actions aligned');
   check(pin&&map&&Math.abs((pin[0]+pin[2]-map[0]-map[2])/2)<.6&&Math.abs(pin[3]-(map[1]+map[3])/2)<.6,'map fixture centre');
 }
 if(state==='comparisonPage'){
   const pane=v.pane=r('.comparison-scroll'),columns=v.columns=all('.comparison-scroll .column').map(box);
   check(columns.length===2&&columns[0][0]>=pane[0]-.5&&columns[1][2]<=pane[2]+.5&&columns[0][2]<columns[1][0],'side by side');
 }
 if(state==='editorPages'){
   const list=all('.book-page-item'),buttons=list.map(n=>[n.querySelector('.book-page-chip'),n.querySelector('.book-page-remove')]);
   v.pairs=buttons.map(pair=>pair.map(box));v.strip=r('.book-page-strip');
   const bar=v.actions=r('.book-action-row'), tools=v.tools=r('.editor-quick-tools');
   check(bar&&bar[3]<=safe+.5&&bar[1]>=v.strip[3],'page actions above inset');
   check(tools&&(tools[1]>=innerHeight-.5||tools[1]+44<=safe+.5),'no partial first tool row');
   check(list.length>1&&v.pairs.every(([a,b])=>a&&b&&b[0]>(a[2]+a[0])/2&&Math.abs((b[2]+b[0])/2-a[2])<1&&b[1]<a[1]&&b[2]-b[0]>=44&&b[3]-b[1]>=44),'page hit boxes');
   for(const n of list){const a=box(n.querySelector('.book-page-chip')),b=box(n.querySelector('.book-remove-symbol'));
     check(Math.abs((b[0]+b[2])/2-a[2])<1&&Math.abs((b[1]+b[3])/2-a[1])<=3,'corner cross');
   }
   const item=scroll?list.at(-1):list[0];
   check(buttons[list.indexOf(item)]?.every(el=>{
     const [x,y,r,b]=box(el);return el.contains(document.elementFromPoint((x+r)/2,(y+b)/2));
   }),'page targets reachable');
 }
 if(state==='collectionLong'){
  const row=v.read=r('.collection-row'),bin=v.remove=r('.collection-remove');
  check(row&&bin&&row[2]<=bin[0]&&bin[2]-bin[0]>=44&&bin[3]-bin[1]>=44,'separate remove');
 }
 if(['identifyLive','identifyTarget','identifyLongCandidate','identifyCollapsed'].includes(state)){
  const nav=r('.tab-shell');
  need('shutter','.shutter',nav?.[1]);need('mode','.live-mode',safe,header);
  if(!q('.native-camera')?.naturalWidth)problems.push('camera fixture');
 }
 if(['journalDeck','journalFirst','journalLast'].includes(state))need('cover','.deck-active .deck-cover');
 if(state.startsWith('journalPicker')){
  need('add','.journal-picker-footer button');need('list','.journal-picker .sheet-scroll');
  if(scroll){const last=v.last=box(all('.journal-book-row').at(-1));check(last&&last[3]<=v.list[3]+.5&&last[1]>=v.list[1]-.5,'last book');}
 }
 if(state==='photoClear'){
  const button=q('.ai-sheet .create-page');
  check(button?.disabled&&button?.textContent.includes('请先选择照片'),'empty selection');
 }
 if(state==='photoRetry'){
  need('error','.ai-validation');need('retry','.ai-sheet .create-page');
  check(q('.ai-sheet .create-page')?.textContent.includes('重试'),'retry action');
 }
 if(state==='photoAssistant'||state==='photoClear'){
  if(scroll)need('generate','.ai-sheet .create-page');
  else {
   const pick=need('selectAll','.ai-photo-all');
   need('generate','.ai-sheet .create-page');
   const photos=v.photos=all('.ai-photos .ai-photo').map(box);
   check(pick&&pick[3]-pick[1]>=43.9&&photos.length===4&&photos.every(b=>b[1]===photos[0][1]&&b[1]>=pick[3]&&b[3]<=safe+.5&&b[2]-b[0]>=44),'four photos');
  }
 }
 if(/^editor(Ink|Fonts|Portrait|Decor|Pages|Caption|SquareFit|SquareSelected|SquareZoom|SquarePan|MixedStory)$/.test(state)){
  const canvas=need('stage','.canvas-viewport'), controls=v.controls=r('.editor-controls');
  need('toolbar','.editor-toolbar');
  if(controls&&canvas[0]<controls[2]&&canvas[2]>controls[0]){
   check(Math.abs(controls[3]-innerHeight)<1,'inspector reaches bottom');
  }
  const tools=all('.journal-name-row button,.journal-name-row [aria-role="button"],.journal-name-row .editor-overview,.journal-name-row .editor-pan').map(box);
  check(!Array.from(q(".inspector-tabs").childNodes).some(n=>n.nodeType===3&&n.textContent.trim()),"stray tab text");
  check(tools.length>=2&&tools.every((b,i)=>b[2]-b[0]>=43.9&&b[3]-b[1]>=43.9&&b[3]<=v.toolbar[1]+.5&&b[0]>=0&&b[2]<=innerWidth&&(!i||b[0]>=tools[i-1][2])),'paper overlap');
  if(/editor(Fonts|SquareZoom|SquarePan)$/.test(state))check(!!q('.journal-name-row .editor-pan'),'pan outside paper');
  if(/editor(SquareFit|SquareSelected|MixedStory)$/.test(state)){
   const paper=need('paper','.journal-paper');
   check(!q('.editor-pan')&&paper&&paper[0]>=canvas[0]-1&&paper[2]<=canvas[2]+1&&paper[1]>=canvas[1]-1&&paper[3]<=canvas[3]+1,'fit whole paper');
   const photos=all('.journal-paper .photo-element');
   check(photos.length===4&&photos.every(el=>{
    const b=box(el),hit=document.elementFromPoint((b[0]+b[2])/2,(b[1]+b[3])/2);
    return hit&&el.contains(hit);
   }),'four tappable photos');
  }
  if(q('.journal-editor.ui-dark'))check(getComputedStyle(q('.canvas-viewport')).backgroundColor!=='rgb(255, 255, 255)','dark surround');
  const buttons=all('.editor-toolbar button').map(box);
  check(buttons.length>=4&&buttons.every(b=>b[0]>=v.toolbar[0]-.6&&b[2]<=v.toolbar[2]+.6&&b[3]-b[1]>=43.9),'toolbar buttons');
  if(state==='editorFonts'){
   const placements=all('.text-position-options .placement-button').map(box);
   check(placements.length===5&&placements.every(b=>b[0]>=controls[0]&&b[2]<=controls[2]&&b[2]-b[0]>=44),'placements');
  }
  check(canvas&&controls&&canvas[3]-canvas[1]>=110&&canvas[2]-canvas[0]>=200&&(canvas[3]<=controls[1]||canvas[2]<=controls[0]),'panes');
  if(state==='editorInk'){
   need('width','.ink-setting input[max="40"]');need('softness','.ink-setting input[max="100"]');
   need('tools','.ink-tool-row');v.sliders=all('.ink-tools wx-slider').map(box);check(v.sliders.length===2,'sliders');
  }
 }
 if(state==='editorInk'){
  check(all('.ink-tools wx-slider').every(e=>e.clientWidth>=110&&e.clientHeight>=44),'rail area');
 }
 if(/^journal(Media)?Reader/.test(state)){
  need('export','.reader-footer button:last-child');
  check(all('.reader-footer button').every(el=>{const [x,y,r,b]=box(el);return b-y>=43.9&&r<=innerWidth+.5&&x>=0&&b<=safe+.5;}),'reader footer above inset');v.canvas=r('.reader-canvas');v.chrome=['.reader-heading','.reader-navigation','.reader-footer'].map(r);
 }
 if(state==='mapTripSetup'){
  const action=need(scroll?'submit':'ask','.trip-submit button');
  check(action&&action[3]-action[1]>=43.9,'trip action');
  if(!scroll){need('origin','.trip-origin-compact .origin-name');need('history','.trip-history-link');}
 }
 if(['chatKeyboard','groupKeyboard','dialogKeyboard'].includes(state)){
  check(edge>0&&edge<innerHeight,'keyboard');v.edge=edge;
  need('aboveKeyboard',state==='dialogKeyboard'?'.app-dialog .dialog-actions':'.composer .send-chat',edge);
  if(state==='dialogKeyboard')need('input','.app-dialog .dialog-input',edge);
 }
 if(['mapBHome','mapBRecords','mapBPreviewCollapsed','mapBCollapsed'].includes(state)){
  const sheet=r('.map-dock,.record-sheet'),grip=r('.sheet-grab-mark'),title=r('.summary-heading,.sheet-title,.compact-records'),nav=r('.tab-shell');
  if(sheet&&title&&nav){v.map=[title[1]-sheet[1],grip&&grip[1]-sheet[1],sheet[3]-nav[1]].map(x=>x==null?null:Math.round(x*10)/10);check(Math.abs(v.map[2])<.51,'sheet gap');}
  else problems.push('map sheet');
 }
 return {overflow,broken:broken.length,problems,...v};
}

async function run(){
 const browser=engine==='webkit'
   ?await webkit.launch({executablePath:process.env.BIRD_WEBKIT||undefined})
   :await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 console.log(engine,browser.version());
 let count=0,failed=0;
 try{
  for(const profile of windows)for(const theme of themes){
   const dir=path.join(out,profile.id,theme);fs.mkdirSync(dir,{recursive:true});
   const cfg=path.join(dir,'window.json');fs.writeFileSync(cfg,JSON.stringify({profiles:[profile]}));
   const env={...process.env,BIRD_LAYOUT_CAMERA_PHOTO:pathToFileURL(path.join(root,'tests/fixtures/core-0498/magpie.jpg')).href,BIRD_LAYOUT_MAP_COLORS:'1',BIRD_BUNDLED_PHOTOS:'1',BIRD_LAYOUT_FONTS_READY:'1',BIRD_LAYOUT_IMAGE_DEFAULTS:'1',BIRD_LAYOUT_CAPSULE:'1',BIRD_LAYOUT_ROUTE_MANIFEST:'1',BIRD_LAYOUT_OUT:dir,BIRD_LAYOUT_PROFILES:cfg,BIRD_LAYOUT_STATES:scenes.join(','),BIRD_LAYOUT_FONT_DIR:path.join(out,'fonts'),BIRD_LAYOUT_THEME:theme};
   execFileSync(process.execPath,['scripts/review-phone-layouts.mjs','--delivery-0498','--followup'],{cwd:root,env});
   let i=0;const routes=JSON.parse(fs.readFileSync(path.join(dir,'source-routes.json'))),records=[];
   if(routes.length!==scenes.length)throw Error('Missing routes');
   if(crossApp)for(const [host,scene] of Object.entries(catalog.routes)){
     if(scenes.includes(scene)&&!routes.some(r=>r.state===scene&&(r.hostRoute===host||r.path===host)))throw Error('Missing host '+host);
   }
   await Promise.all(Array.from({length:3},async()=>{
    const page=await browser.newPage({viewport:{width:profile.width,height:profile.height},reducedMotion:'reduce'});
    try{while(i<routes.length){
     const {filename,state}=routes[i++];const file=path.join(dir,filename);
     await page.emulateMedia({reducedMotion:state==='flock'?'no-preference':'reduce'});
     await page.goto(pathToFileURL(file).href);
     if(state==='flock')await page.evaluate(async()=>{
       await document.fonts.ready;
       await Promise.all(document.querySelector('.forum-page').getAnimations({subtree:true})
         .filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished));
       const layer=document.querySelector('.pull-refresh');
       if(!layer||layer.closest('wx-scroll-view'))throw Error('Refresh depends on a native slot');
       document.querySelector('.forum-page').style.transform='translateY('+layer.getBoundingClientRect().height+'px)';
       const animations=document.querySelector('.swan-lane').getAnimations({subtree:true});
       if(animations.length!==6)throw Error('Missing travel or stride track');
       for(const a of animations){a.pause();a.currentTime=180;}
     });
     else await page.addStyleTag({content:'*{animation-duration:0s!important;transition-duration:0s!important}'});
     const phases=['composePhotos','editorPages','journalPickerOpen','photoAssistant','mapTripSetup','personalTransfer','backupReady'].includes(state)?[false,true]:[false];
     let initial;
     for(const scroll of phases){
      const data=await page.evaluate(measure,{state,profile,scroll,pull:process.env.BIRD_REVIEW_PULL_PX});
      if(scroll&&!['editorPages','composePhotos'].includes(state)&&(!data.scrollMetrics||Math.abs(data.scrollMetrics[1]-data.scrollMetrics[2]-data.scrollMetrics[0])>1))data.problems.push('scroll end');
      if(scroll&&data.add&&JSON.stringify(data.add)!==JSON.stringify(initial.add))data.problems.push('footer shifted');
      if(!scroll)initial=data;
      const image=filename.replace('.html',scroll?'-end.jpg':'.jpg');
      await page.screenshot({path:path.join(dir,image),quality:90,timeout:16000});
      if(!fs.statSync(path.join(dir,image)).size)throw Error('Empty screenshot');
      records.push({state,scroll,image,...data});
     }
     if(!process.env.KEEP_HTML)fs.unlinkSync(file);
    }}finally{await page.close();}
   }));
   for(const [a,b]of [['mapBHome','mapBPreviewCollapsed'],['mapBRecords','mapBCollapsed']]){
    const before=records.find(e=>e.state===a),after=records.find(e=>e.state===b);
    if(before?.map&&after?.map&&before.map.some((v,i)=>Math.abs(v-after.map[i])>.51))after.problems.push('map offsets');
   }
   records.sort((a,b)=>a.image.localeCompare(b.image));
   fs.writeFileSync(path.join(dir,'measurements.json'),JSON.stringify(records,null,1));
   const errors=records.filter(e=>e.problems.length);count+=records.length;failed+=errors.length;
   console.log(profile.id,theme,records.length,JSON.stringify(errors.map(e=>[e.state+(e.scroll?'*':''),e.problems])));
  }
 }finally{await browser.close();}
 console.log({count,failed});if(failed)process.exitCode=1;
}
run().catch(e=>{console.error(e);process.exitCode=1});
