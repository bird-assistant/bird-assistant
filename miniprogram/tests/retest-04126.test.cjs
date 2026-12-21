const test=require('node:test'),assert=require('node:assert/strict');
const {host,build,environment}=require('./helpers/received-books.cjs');
test('the forum and journal both mount the redrawing canvas requested for explicit photo writing',()=>{
 const fs=require('node:fs');
 for(const path of ['pages/community','journal/editor']){
  const markup=fs.readFileSync('miniprogram/'+path+'/index.wxml','utf8');
  assert.equal((markup.match(/<canvas (?=[^>]*id="journal-ai-canvas")(?=[^>]*type="2d")[^>]*>/g)||[]).length,1);
 }
});
test('the forum entry sends signed-out visitors to account and preserves a draft',()=>{
 environment();let path;wx.navigateTo=o=>{path=o.url};
 const p=host('pages/community');p.data.body='previous';p.data.view='feed';
 p.beginPost();assert.match(path,/social.*account/);assert.equal(p.data.view,'feed');assert.equal(p.data.body,'previous');
});
test('speech bytes have a complete WAV header and an exact duration',()=>{
 const {frameSpeechPcm}=build('services/transcription-network');
 for(const n of [16000,39820,480000,488000]){
  const pcm=new Uint8Array(n*2);pcm[0]=13;const bytes=frameSpeechPcm(pcm.buffer),v=new DataView(bytes);
  assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint16(22,true),1);
  assert.equal(v.getUint32(40,true),n*2);assert.equal(v.getUint32(4,true),n*2+36);
  assert.equal(v.getUint8(44),13);assert.equal(frameSpeechPcm(bytes),bytes);
 }
 for(const n of [31000,32001,976002])assert.throws(()=>frameSpeechPcm(new ArrayBuffer(n)));
});
test('wait disables both the recognizer and frame pump on entry and restart',()=>{
 environment();const p=host('pages/identify');let stopped=0,frames=0,pumpStopped=0;
 p._visible=true;p._camera={onCameraFrame(){frames++}};p._live={stop(){stopped++}};
 p._buffer={stop(){pumpStopped++},wake(){}};
 Object.assign(p.data,{mode:'quick',liveActive:true,cameraReady:true,view:'live',demo:false,paused:false});
 p.mode({currentTarget:{dataset:{id:'wait'}}});p.startCaptureBuffer();p.toggleVision();
 assert.equal(frames,0);assert.equal(pumpStopped,1);assert.equal(stopped,1);assert.equal(p.data.liveActive,false);assert.equal(p.data.bufferReady,false);assert.equal(p._buffer,null);
});
test('a brief confirming frame can reference only the same spatially consistent subject',()=>{
 const {nearbyConfirmation}=build('services/vision-live'),a={id:3,at:4500,box:{x1:.3,x2:.6,y1:.2,y2:.7}};
 assert.ok(nearbyConfirmation(a,a,5100));assert.equal(nearbyConfirmation(a,a,6000),false);
 assert.equal(nearbyConfirmation(a,{...a,id:4},4800),false);
 assert.equal(nearbyConfirmation(a,{...a,box:{...a.box,x1:.61,x2:.8}},4600),false);
});
test('both sheet heights return directly to expanded regional news',()=>{
 environment();for(const collapsed of [true,false]){
  const p=host('travel/components/field-map',true);
  Object.assign(p.data,{listOpen:true,previewCollapsed:true,sheetCollapsed:collapsed});
  p.centerMap=()=>{};p.refreshPreview=()=>{};p.returnToPreview();
  assert.equal(p.data.listOpen,false);assert.equal(p.data.previewCollapsed,false);
 }
});
test('all two-picture styles offer an actual alternating caption layout in all page ratios',()=>{
 environment();const m=build('services/journal-model');
 for(const ratio of ['1:1','3:4','4:3'])for(const style of ['minimal','magazine','nature'])for(const pair of [[1200,800],[800,1200],[800,800]]){
  const assets=pair.map((width,i)=>({id:String(i),src:'/user/a.jpg',width,height:950,label:'湖畔观察 '+i}));
  const d=m.makeJournal(assets,'林间',ratio,style,3);
  const [a,b]=d.elements.filter(e=>e.type==='photo'),caption=p=>d.elements.find(e=>e.photoId===p.id);
  assert.ok(a.y+a.h<b.y);assert.ok(caption(a).x>=a.x+a.w);assert.ok(caption(b).x+caption(b).w<=b.x+.01);
  for(const p of [a,b])assert.ok(Math.abs(p.w/p.h-p.iw/p.ih)<.001);
 }
});
test('the web evidence tab requests an actual comparison on first tap and retains public results on failure',async t=>{
 environment();const p=host('travel/components/bird-finder',true);p.triggerEvent=()=>{};
 Object.assign(p.data,{mode:'ai',_active:true,origin:{latitude:40,longitude:116},birds:[{id:'sparrow',name:'麻雀'}],compareOpen:true,rows:[{id:'sparrow',name:'麻雀',error:'',limited:false,places:[{displayLocation:{latitude:40,longitude:116},km:1,records:1,latest:'2026-12-15',placeName:'湖畔'}]}]});
 const api=build('services/community'),calls=[];
 t.mock.method(api,'api',async path=>{calls.push(path);if(calls.length===1)return {version:1,configured:true};throw {statusCode:503};});
 await p.showEvidence({currentTarget:{dataset:{panel:'web'}}});
 assert.equal(calls.length,2);assert.match(p.data.adviceNotice,/网页检索/);assert.match(p.data.publicHint,/湖畔/);p.showEvidence({currentTarget:{dataset:{panel:'public'}}});assert.equal(p.data.comparison.total,1);assert.equal(calls.length,2);
});
test('forum photo redraw reaches the writing gateway with only selected bounded bytes',async()=>{
 environment();const p=host('pages/community'),g=build('services/journal-gateway'),fs=wx.getFileSystemManager();
 const copy='/user/redraw.jpg',canvas={getContext(){return {fillRect(){},drawImage(){}}},createImage(){return {width:2400,height:1200,set src(v){assert.equal(v,'/user/photo.jpg');this.onload()}}}};
 let wire,deleted;
 wx.createSelectorQuery=()=>({in(page){assert.equal(page,p);return this},select(s){assert.equal(s,'#journal-ai-canvas');return this},fields(){return this},exec(done){done([{node:canvas}]);}});
 wx.canvasToTempFilePath=o=>{assert.equal(o.destWidth,1024);assert.equal(o.destHeight,512);o.success({tempFilePath:copy})};
 fs.readFile=o=>{assert.equal(o.filePath,copy);o.success({data:'YWJj'})};fs.unlink=o=>{deleted=o.filePath};
 wx.request=o=>{wire=o.data;o.success({statusCode:200,data:{ok:true}});return {abort(){}}};
 const gateway=g.journalGatewayTransport({endpoint:'https://example.invalid/api/v1/journal/suggestions',session:async()=>'session',prepare:input=>g.prepareJournalPhotos(p,input)});
 const answer=await gateway.generate({version:1,requestId:'forum',purpose:'post',prompt:'湖畔',maxChars:100,images:[{id:'selected',label:'一',path:'/user/photo.jpg'}]}).result;
 assert.ok(answer.ok);assert.equal(deleted,copy);assert.equal(canvas.width,1);assert.equal(JSON.stringify(wire).includes('/user/'),false);
 assert.deepEqual(wire.images,[{id:'selected',label:'一',dataUrl:'data:image/jpeg;base64,YWJj'}]);
});
for(const mode of ['confirmed','changed-user','cancel','public','write-failed'])test('private photo recovery '+mode,async t=>{
 const {files,fail}=environment(),api=build('services/community'),dialogs=build('services/app-dialogs');
 api.setSession(true);const p=host('field/hub'),repo=build('services/repository').localRepository(),id='local-test';
 Object.assign(p.data,{screen:'record',id,record:{id,visibility:mode==='public'?'public':'private',media:true,date:'2026-12-15',time:'08:10',place:'湖畔',speciesName:'黑天鹅',note:'一只'}});
 let count=0,release=0;const fs=wx.getFileSystemManager();fs.copyFileSync=(a,b)=>files.set(b,Buffer.from(files.get(a)));
 t.mock.method(dialogs,'showAppModal',async()=>({confirm:mode!=='cancel'}));
 t.mock.method(api,'privatePhoto',async()=>{count++;if(mode==='changed-user')api.setSession(false);if(mode==='write-failed')fail.write=true;return {path:'/user/photo.jpg',release(){release++}}});
 await p.restoreObservation();fail.write=false;
 const staged=()=>[...files.keys()].filter(k=>k.includes('restored-observations'));
 if(mode==='confirmed'){
  const row=repo.list()[0];assert.ok(row,p.data.error);assert.equal(row.birdName,'黑天鹅');assert.equal(row.notes,'一只');assert.equal(row.observedDate,'2026-12-15');assert.equal(row.restoredFrom,id);assert.equal(row.visibility,'private');assert.deepEqual(files.get(row.imagePath),files.get('/user/photo.jpg'));
  await p.restoreObservation();assert.equal(repo.list().length,1);assert.equal(staged().length,1);
 }else{assert.equal(repo.list().length,0);assert.equal(staged().length,0);}
 assert.equal(count,['cancel','public'].includes(mode)?0:1);assert.equal(release,count);assert.equal(p.data.restoringPhoto,false);
});
test('landscape edits use the available width without switching the library to a sidebar',()=>{
 const layout=build('services/journal-workspace');
 const a=layout.journalWorkspace(667,311);assert.ok(a.editorSplit);assert.ok(!a.journalSplit);assert.equal(a.editorPaneWidth+a.inspectorWidth,667);
 for(const [w,h] of [[667,311],[320,500],[365,744],[820,1080]]){
  const split=layout.journalWorkspace(w,h).editorSplit,r=layout.journalEditorPanes(h,1200,split);
  assert.ok(Math.abs(r.stageHeight+layout.editorChrome(h)+(split?0:r.controlsHeight)-h)<.02);
 }
});
for(const mode of ['enabled','disabled','failure','late','session'])test('video posting from a cached forum capability '+mode,async t=>{
 environment();const p=host('pages/community'),api=build('services/community');api.setSession(true);
 Object.assign(p.data,{view:'compose',body:'本机草稿',postClipsEnabled:false});let opens=0,probes=0;
 wx.navigateTo=o=>{assert.equal(o.url,'/field/post-clip/index');opens++};
 t.mock.method(api,'api',async path=>{probes++;assert.match(path,/clips\/capabilities$/);if(mode==='late')p._composeGeneration++;if(mode==='session')api.setSession(false);if(mode==='failure')throw Error('offline');return {enabled:mode!=='disabled'}});
 await p.composeClip();assert.equal(probes,1);assert.equal(opens,mode==='enabled'?1:0);
 assert.equal(p.data.body,'本机草稿');assert.equal(p.data.checkingClips,false);
 if(mode==='disabled'||mode==='failure')assert.match(p.data.clipStatus,/暂不支持|重试/);
});

test('the calendar reserves 44px week rows and keeps the footer above navigation',()=>{
 environment();host('components/date-calendar',true);
 const {calendarBodyHeight}=build('components/date-calendar/index');
 for(const height of [327,375,568,640,667,730,731,800,814,852,931,1180]){
  for(const single of [false,true]){
   const inset=single&&height>=420?84:0,h=calendarBodyHeight(height,single,inset);
   const rows=(h-44-30-(single?0:height<=730?44:52))/44;
   assert.ok(Number.isInteger(rows)&&rows>=1&&rows<=6);
   assert.ok(height-inset-h>=(height<=480?116:height<=730?151:222)+48);
  }
 }
});

test('an unselected element never presents a partially clipped media row on a phone',()=>{
 const {journalEditorPanes,editorChrome}=build('services/journal-workspace');
 for(const [h,bottom] of [[500,18],[572,18],[603,0],[724,24],[744,18],[749,34],[851,21]]){
  for(const paper of [216,342,1200]){
   const {stageHeight,controlsHeight,mediaGap}=journalEditorPanes(h,paper,false,false,bottom);
   assert.ok(Math.abs(stageHeight+editorChrome(h)+controlsHeight-h)<.02);
   assert.ok(controlsHeight>=179+bottom+8);
   const mediaTop=179+mediaGap;
   assert.ok(mediaTop>=controlsHeight+7||mediaTop+48+bottom+8<=controlsHeight);
  }
 }
});

test('writing rejects mismatched server receipts and diagnostics expose counts alone, including legacy servers',async t=>{
 environment();const g=build('services/journal-gateway'),lines=[];
 wx.getDeviceInfo=()=>({platform:'devtools'});t.mock.method(console,'log',(...args)=>lines.push(args));
 const input={version:1,requestId:'forum',purpose:'post',prompt:'secret',maxChars:100,images:[{id:'local-a',label:'private',path:'/user/a'},{id:'local-b',label:'private',path:'/user/b'}]};
 const gateway=g.journalGatewayTransport({endpoint:'https://example.invalid/api/v1/journal/suggestions',session:async()=>'token',prepare:async b=>b.images.map(({id,label})=>({id,label,dataUrl:'private'}))});
 for(const imageReceipt of [undefined,['local-a','local-b'],['local-b','local-a'],[],null]){
  wx.request=o=>{o.success({statusCode:200,data:{imageReceipt}});return {abort(){}}};
  const reply=gateway.generate(input).result;
  if(imageReceipt===undefined||imageReceipt?.[0]==='local-a')await reply;
  else await assert.rejects(reply,e=>e.code==='IMAGE_MISMATCH');
 }
 assert.deepEqual(lines.map(([name,line])=>[name,JSON.parse(line)]),['unreported',2,'mismatch','mismatch','mismatch'].map(serverImages=>['[Bird writing]',{status:200,sentImages:2,serverImages}]));
});

test('successive writing preparations on one page serialize canvas access and release after failures',async()=>{
 environment();const p=host('pages/community'),g=build('services/journal-gateway'),fs=wx.getFileSystemManager();
 const draws=[];let release,bytes='YWJj';
 const canvas={getContext(){return {fillRect(){},drawImage(image){draws.push(image.path);}}},createImage(){return {width:100,height:50,set src(v){this.path=v;if(v==='/empty')this.width=0;this.onload()}}}};
 wx.createSelectorQuery=()=>({in(){return this},select(){return this},fields(){return this},exec(done){done([{node:canvas}])}});
 wx.canvasToTempFilePath=o=>{const finish=()=>o.success({tempFilePath:'/user/redrawn.jpg'});if(draws.length===1)release=finish;else finish();};
 fs.readFile=o=>o.success({data:bytes});fs.unlink=()=>{};
 const draw=path=>g.prepareJournalPhotos(p,{images:[{id:'image',label:'照片',path}]});
 const one=draw('/one'),two=draw('/two');await new Promise(setImmediate);assert.deepEqual(draws,['/one']);release();
 await Promise.all([one,two]);assert.deepEqual(draws,['/one','/two']);
 await assert.rejects(draw('/empty'),/图片尺寸/);
 bytes='';await assert.rejects(draw('/blank'),/完整图片/);
 bytes='YWJj';assert.equal((await draw('/retry')).length,1);
});
