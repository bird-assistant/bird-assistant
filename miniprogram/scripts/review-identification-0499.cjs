// Actual compiled Page actions + WXML/WXSS projection. Native/query bridges are controlled.
// This verifies source geometry/reachability, not WeChat camera layering or physical touch.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {fileURLToPath}=require('node:url');
const root=path.resolve(__dirname,'..'),H=require('../tests/helpers/originals.cjs');
const playwright=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve(process.env.BIRD_CAPTURE_OUT||path.join(root,'..','verification-0499','interaction'));
const engine=process.env.BIRD_CAPTURE_ENGINE||'webkit',theme=process.env.BIRD_LAYOUT_THEME||'light';
const profiles=JSON.parse(fs.readFileSync(process.env.BIRD_CAPTURE_PROFILES||path.join(root,'docs/testing/device-profiles.json'),'utf8')).profiles;
fs.mkdirSync(out,{recursive:true});
const report={version:require(path.join(root,'package.json')).version,scope:'Compiled production Page actions with a controlled native/query bridge and source WXML/WXSS; not native WeChat acceptance',engine,theme,profiles:[],failures:[]};
const candidate={rank:1,name:'欧亚喜鹊',score:.6,scoreType:'relative_similarity',scoreText:'相对相似度60%'};
const recordedFrame=process.env.BIRD_CAPTURE_MODEL_FRAME?JSON.parse(fs.readFileSync(process.env.BIRD_CAPTURE_MODEL_FRAME,'utf8')):null;
const rawTrack=(id,appearance='confirmed')=>({id,appearance,label:appearance==='lost'?'暂时丢失 · 预测位置':'候选 · 欧亚喜鹊',candidates:appearance==='lost'?[]:[candidate],box:{x1:.3,y1:.18,x2:.6,y2:.65},state:'candidate',model:'controlled UI fixture',scope:'',catalogVersion:''});
const embeddedAssets=new Map(),assetMimes={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
function embedAssets(html){return html.replace(/file:\/\/\/[^"'()<>\r\n]+/g,url=>{
 const file=fileURLToPath(url),mime=assetMimes[path.extname(file).toLowerCase()];if(!mime)return url;
 if(!embeddedAssets.has(file))embeddedAssets.set(file,'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64'));
 return embeddedAssets.get(file);
});}
(async()=>{
 const browser=await playwright[engine].launch({headless:true,args:engine==='chromium'?['--no-sandbox']:[],executablePath:engine==='chromium'?process.env.BIRD_CHROMIUM_EXECUTABLE:undefined});
 report.browserVersion=browser.version();
 const {assertProjectionStyleIsolation}=await import('./projection-style-scope.mjs');const probe=await browser.newPage();await assertProjectionStyleIsolation(probe);await probe.close();report.styleIsolation='selector boundaries; page/nested-component computed-color probe passed';
 try{for(const profile of profiles){
  const dir=path.join(out,profile.id);fs.mkdirSync(dir,{recursive:true});const page=await browser.newPage({viewport:{width:profile.width,height:profile.height},deviceScaleFactor:1});
  H.setup();const ticks=[],pending=[];let p,dirty=false,profileNow={...profile};
  wx.getWindowInfo=()=>({windowWidth:profileNow.width,windowHeight:profileNow.height,screenWidth:profileNow.width,screenHeight:profileNow.height,screenTop:0,statusBarHeight:profileNow.statusBarHeight??24,safeArea:{left:0,right:profileNow.width,top:profileNow.statusBarHeight??24,bottom:profileNow.height-(profileNow.safeBottom||0),width:profileNow.width,height:profileNow.height-(profileNow.safeBottom||0)-(profileNow.statusBarHeight??24)}});
  wx.getMenuButtonBoundingClientRect=()=>({left:profileNow.width-96,right:profileNow.width-8,top:(profileNow.statusBarHeight??24)+6,bottom:(profileNow.statusBarHeight??24)+38,width:88,height:32});
  wx.getAppBaseInfo=()=>({theme});wx.nextTick=f=>ticks.push(f);global.getCurrentPages=()=>p?[{route:'pages/identify/index',data:p.data}]:[];
  wx.createSelectorQuery=()=>{const selections=[];let current;return {in(){return this;},select(selector){current={selector};selections.push(current);return this;},boundingClientRect(callback){current.callback=callback;return this;},exec(callback){const task=page.evaluate(selectors=>selectors.map(selector=>{const el=document.querySelector(selector);if(!el)return null;const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}),selections.map(s=>s.selector)).then(rows=>{rows.forEach((row,i)=>selections[i].callback?.(row));callback?.(rows);});pending.push(task);}};};
  let def;global.Page=v=>def=v;const pageFile=path.join(root,'.test-build/pages/identify/index.js');delete require.cache[require.resolve(pageFile)];require(pageFile);delete global.Page;
  p={data:structuredClone(def.data),setData(values,done){Object.assign(this.data,values);dirty=true;done?.();}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
  p._visible=true;p.onResize();Object.assign(p.data,require(path.join(root,'.test-build/services/theme.js')).themeData());
  p._camera={setZoom(o){o.success?.({zoom:o.zoom});}};Object.assign(p.data,{cameraReady:true,bufferReady:true,paused:false,demo:false,liveActive:true,liveFrameStatus:'云端已收3帧 · 已返回3帧 · 1个目标',liveText:'候选 · 欧亚喜鹊',clueCollapsed:true,expanded:false,zoomEnabled:true,maxZoom:5,zoomText:'1.0',zoomRange:'1.0–5.0×',zoomShortcuts:require(path.join(root,'.test-build/services/camera-zoom.js')).zoomShortcuts(5)});
  if(recordedFrame){const vision=require(path.join(root,'.test-build/services/vision-live.js'));p._frame=recordedFrame;Object.assign(p.data,{liveTracks:vision.trackOverlays(recordedFrame.tracks,recordedFrame.width,recordedFrame.height,p.data.cameraPaneWidth,p.data.cameraPaneHeight),liveText:vision.primaryLiveTrack(recordedFrame.tracks)?.label||'暂未检出鸟形',liveFrameStatus:'本地CPU回放 · 真实检测结果 · 鸟种分类关闭'});}
  if(process.env.BIRD_CAMERA_SURFACE_FIXTURE==='1')Object.assign(p.data,{liveTracks:[],liveText:'受控运动画面 · 未运行鸟种识别',liveFrameStatus:'仅用于界面和编码检查'});
  const rows=[];let serial=0;
  async function render(stage){
   const state=path.join(dir,'state.json'),profileFile=path.join(dir,'profile.json');fs.writeFileSync(profileFile,JSON.stringify({profiles:[profileNow]}));
   for(let pass=0;pass<5;pass++){
    fs.writeFileSync(state,JSON.stringify({data:p.data,tab:true}));
    execFileSync(process.execPath,[path.join(root,'scripts/review-phone-layouts.mjs'),'--delivery-0498'],{cwd:root,env:{...process.env,BIRD_LAYOUT_STATES:'identifyTarget',BIRD_LAYOUT_PROFILES:profileFile,BIRD_LAYOUT_OUT:path.join(dir,'html'),BIRD_CAPTURE_REPLAY:state,BIRD_LAYOUT_THEME:theme},stdio:'pipe',maxBuffer:4*1024*1024});
    const file=path.join(dir,'html',`identifyTarget-${profileNow.id}-${profileNow.width}x${profileNow.height}.html`);fs.writeFileSync(file,embedAssets(fs.readFileSync(file,'utf8')));await page.goto('file://'+file);await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,async img=>{try{await img.decode();}catch{}}));});dirty=false;
    ticks.splice(0).forEach(f=>f());await Promise.all(pending.splice(0));
    if(!dirty&&!ticks.length&&!pending.length)break;if(pass===4)throw Error('Layout failed to settle: '+stage);
   }
   const geometry=await page.evaluate(()=>{const rect=selector=>{const el=document.querySelector(selector);if(!el)return null;const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight};};return {screen:rect('.live-screen'),console:rect('.capture-console'),tools:rect('.capture-tools-scroll'),content:rect('.capture-tools-content'),footer:rect('.capture-footer'),footerContent:rect('.capture-footer-content'),mode:rect('.live-mode'),caption:rect('.mode-caption'),shutter:rect('.shutter'),toggle:rect('.vision-toggle'),nestedDetailScrolls:document.querySelectorAll('wx-scroll-view.clue-detail').length};});
   const selectedContrast=await page.evaluate(()=>{const a=document.querySelector('.live-mode button.on'),b=document.querySelector('.live-mode .elastic-indicator');return a&&b?{foreground:getComputedStyle(a).color,background:getComputedStyle(b).backgroundColor}:null;});
   const missingImages=await page.locator('img').evaluateAll(nodes=>nodes.filter(img=>!img.complete||img.naturalWidth===0).map(img=>({className:img.className,src:img.getAttribute('src')?.slice(0,120)})));
   const issues=[];if(missingImages.length)issues.push('unloaded source images: '+JSON.stringify(missingImages));if(geometry.nestedDetailScrolls)issues.push('nested detail scroll');if(geometry.footerContent&&geometry.footer&&geometry.footerContent.height>geometry.footer.height+1)issues.push('footer content clipped');if(geometry.console&&geometry.screen&&geometry.console.bottom>geometry.screen.bottom+1)issues.push('console outside screen');
   const targets=page.locator('.capture-console button:visible');const count=await targets.count();let reached=0;
   for(let i=0;i<count;i++){
    const button=targets.nth(i);await button.evaluate(el=>el.scrollIntoView({block:'nearest',inline:'nearest'}));
    const visible=await button.evaluate(el=>{const r=el.getBoundingClientRect();let top=0,bottom=innerHeight;for(let p=el.parentElement;p;p=p.parentElement){const style=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(style.overflowY)){const b=p.getBoundingClientRect();top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}}return r.top>=top-1&&r.bottom<=bottom+1;});
    if(visible)reached++;else issues.push('unreachable '+await button.textContent());
   }
   await page.locator('.capture-tools-scroll').evaluate(el=>el.scrollTop=0);
   const filename=String(serial++).padStart(2,'0')+'-'+stage+'.png';if(process.env.BIRD_CAPTURE_KEEP_HTML==='1')fs.copyFileSync(path.join(dir,'html',`identifyTarget-${profileNow.id}-${profileNow.width}x${profileNow.height}.html`),path.join(dir,filename.replace('.png','.html')));await page.screenshot({path:path.join(dir,filename)});
   rows.push({stage,geometry,selectedContrast,targets:count,reached,data:{panel:p.data.capturePanelHeight,tools:p.data.captureToolsHeight,footer:p.data.captureFooterHeight,overflow:p.data.captureScrollable,expanded:p.data.expanded,collapsed:p.data.clueCollapsed,zoomOpen:p.data.zoomOpen,focus:p.data.focus},issues});
   if(issues.length&&profile.id!=='fold-cover')report.failures.push({profile:profile.id,stage,issues});
  }
  async function click(selector){const node=page.locator(selector).first();const action=await node.evaluate(el=>({handler:el.getAttribute('data-wx-catchtap')||el.getAttribute('data-wx-bindtap'),dataset:{...el.dataset}}));if(!action.handler||typeof p[action.handler]!=='function')throw Error('Missing production action '+selector);await node.click();p[action.handler]({currentTarget:{dataset:action.dataset}});}
  await render('collapsed');
  if(process.env.BIRD_CAPTURE_TAB_ONLY==='1'){
   await click('.live-mode button[data-id="wait"]');await new Promise(r=>setTimeout(r,160));await render('wait-mode');
   await click('.live-mode button[data-id="quick"]');await new Promise(r=>setTimeout(r,160));await render('quick-restored');
   report.profiles.push({id:profile.id,rows});fs.writeFileSync(path.join(dir,'audit.json'),JSON.stringify(rows,null,2));p.onUnload();await page.close();continue;
  }
  await click('.clue-handle');await render('open');await click('.expand-button');await render('details');
  if(process.env.BIRD_CAPTURE_MODEL_ONLY==='1'){
   report.profiles.push({id:profile.id,rows});fs.writeFileSync(path.join(dir,'audit.json'),JSON.stringify(rows,null,2));p.onUnload();await page.close();console.log(profile.id,rows.length,'recorded-model source states');continue;
  }
  const vision=require(path.join(root,'.test-build/services/vision-live.js')),tracks=[rawTrack(1,'lost'),...Array.from({length:5},(_,i)=>rawTrack(i+2))];
  Object.assign(p.data,{liveTracks:vision.trackOverlays(tracks,640,426,p.data.cameraPaneWidth,p.data.cameraPaneHeight),liveText:vision.primaryLiveTrack(tracks).label,recoveryCount:2});p.measureClues();await render('more-targets');
  await click('.expand-button');await render('details-closed');await click('.zoom-chip');await render('zoom-open');
  p.zoomStart({touches:[{clientX:180,clientY:500}]});p.zoomMove({touches:[{clientX:180,clientY:550}]});p.zoomEnd();await render('zoom-drag-closed');
  await click('.mode-caption');await render('help-open');await click('.advice-actions button:last-child');await render('help-closed');
  await click('.clue-tabs button[data-id="audio"]');await render('audio');await click('.clue-tabs button[data-id="visual"]');await render('visual');
  await click('.vision-toggle');await render('stopped');
  await click('.live-mode button[data-id="wait"]');if(p.data.mode!=='wait')throw Error('Wait mode action did not apply');await render('wait-mode');
  await click('.mode-caption');await render('wait-help');await click('.advice-actions button:last-child');await render('wait-help-closed');
  await click('.live-mode button[data-id="quick"]');if(p.data.mode!=='quick')throw Error('Quick mode action did not apply');await render('quick-restored');
  if(process.env.BIRD_CAPTURE_LIFECYCLE==='1'){
   p.captureData({captureRecoveryPending:3,captureRecoveryError:'原照片保留；恢复目录暂未读取，请检查后再试。',expanded:true,clueCollapsed:false});await render('recovery-notice');
   p.captureData({bufferCount:3,captureBurst:true,captureRemaining:5,bufferStatus:'已保留快门前线索 · 正在取样后5秒'});await render('buffer-growth');
   p.cameraError({detail:{errMsg:'相机权限暂不可用 · 受控错误场景'}});await render('camera-error');
   p.onHide();await render('background');p.onShow();await render('foreground');
   profileNow={...profileNow,width:profile.height,height:profile.width};await page.setViewportSize({width:profileNow.width,height:profileNow.height});p.onResize();await render('resized');
   p.onUnload();
  }
  report.profiles.push({id:profile.id,rows});fs.writeFileSync(path.join(dir,'audit.json'),JSON.stringify(rows,null,2));await page.close();console.log(profile.id,rows.length,'source interaction states');
 }}catch(error){report.error=String(error.stack||error);throw error;}finally{await browser.close();fs.writeFileSync(path.join(out,'audit.json'),JSON.stringify(report,null,2));}
 console.log(JSON.stringify({states:report.profiles.reduce((n,p)=>n+p.rows.length,0),failures:report.failures.length}));if(report.failures.length)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
