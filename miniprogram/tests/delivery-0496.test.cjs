const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const H=require('./helpers/originals.cjs'),{windowSafeInsets,windowHeader,layout}=H.build('services/layout');
const routes=[['field/help','_keyboard'],['field/note-ai','_keyboard'],['journal/web','keyboard'],['journal/discussion','keyboardChanged'],['field/post-clip','keyboardChanged'],['field/media-studio','keyboardChanged'],['encounter/review','keyboard']];
const full=()=>({windowWidth:390,windowHeight:844,screenWidth:390,screenHeight:844,screenTop:0,statusBarHeight:24,pixelRatio:3,safeArea:{left:0,right:390,top:24,bottom:810,width:390,height:786}});
function environment(){
 const e=H.setup();let window=full();const keyboard=new Set();
 global.wx.getWindowInfo=()=>structuredClone(window);global.wx.getMenuButtonBoundingClientRect=()=>({left:window.windowWidth-96,top:window.statusBarHeight+6,bottom:window.statusBarHeight+38});
 global.wx.onKeyboardHeightChange=fn=>keyboard.add(fn);global.wx.offKeyboardHeightChange=fn=>keyboard.delete(fn);
 return {...e,keyboard,window:()=>window,resize(v){window={...window,...v};}};
}
function host(route,component=false){
 let def;global[component?'Component':'Page']=v=>def=v;H.vmModule(route+'/index');delete global[component?'Component':'Page'];
 const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();}};
 for(const[k,v]of Object.entries(component?def.methods:def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 return {p,def};
}
const body=p=>p.data.height??p.data.bodyHeight;

for(const [route,method]of routes)test(route+' remains correct when native resize arrives before input focus',()=>{
 const e=environment(),{p}=host(route);p.onLoad({});p._visible=true;p._active=true;
 e.resize({windowHeight:544});p.onResize();p.viewportFocus();p[method]({height:300,detail:{height:300}});assert.equal(body(p),476);
 p.viewportReset();
});
test('screen-origin keyboard geometry respects an already clipped app window',()=>{
 const {EditorViewport}=H.build('services/editor-viewport'),p=new EditorViewport(),w={screenHeight:844,screenTop:68,windowHeight:600};
 assert.equal(p.measure(w),600);assert.equal(p.keyboardChanged(240,w),536);
 assert.equal(p.measure({...w,windowHeight:536}),536);assert.equal(p.keyboardChanged(0,w),600);
});
test('current window geometry follows real resizing even while an input stays focused',()=>{
 const {EditorViewport}=H.build('services/editor-viewport'),p=new EditorViewport();p.focus({screenHeight:1000,screenTop:0,windowHeight:600});
 assert.equal(p.measure({screenHeight:1000,screenTop:0,windowHeight:800}),800);
 assert.equal(p.keyboardChanged(300,{screenHeight:1000,screenTop:0,windowHeight:800}),700);
});


test('checked finder navigation reports native completion and preserves the exact chosen point',async()=>{
 const e=environment(),nav=H.build('services/find-birds-navigation');nav.takeFindBirdIntent();
 global.wx.switchTab=o=>{assert.equal(o.url,'/pages/home/index');o.success({});};
 const value={point:{latitude:39.9,longitude:116.4}};await nav.openFindBirdsChecked(value);assert.deepEqual(nav.takeFindBirdIntent(),value);assert.equal(e.calls.length,0);
});
test('a failed older finder jump cannot erase a newer navigation intent',async()=>{
 environment();const nav=H.build('services/find-birds-navigation'),calls=[];nav.takeFindBirdIntent();global.wx.switchTab=o=>calls.push(o);
 const old=nav.openFindBirdsChecked({originLabel:'old'}),latest={originLabel:'new',point:{latitude:0,longitude:0}};nav.openFindBirds(latest);calls[0].fail({errMsg:'controlled refusal'});await assert.rejects(old);assert.deepEqual(nav.takeFindBirdIntent(),latest);
});
test('a lost finder callback is bounded and clears only its own pending intent',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});environment();const nav=H.build('services/find-birds-navigation');nav.takeFindBirdIntent();global.wx.switchTab=()=>{};
 const pending=nav.openFindBirdsChecked({originLabel:'unconfirmed'}),checked=assert.rejects(pending,/尚未确认/);t.mock.timers.tick(10001);await checked;assert.equal(nav.takeFindBirdIntent(),null);
});
test('legacy finder entry accepts only complete, finite world coordinates',()=>{
 environment();const {p}=host('field/nearby');p.open=async()=>{};
 for(const options of [{},{lat:' ',lon:'110'},{lat:'91',lon:'110'},{lat:'30',lon:'181'},{lat:'Infinity',lon:'0'}]){p.onLoad(options);assert.deepEqual(structuredClone(p._intent),{});}
 p.onLoad({lat:'0',lon:'0'});assert.deepEqual(structuredClone(p._intent),{point:{latitude:0,longitude:0}});
});
test('legacy finder failure is retryable and late completion cannot repaint a hidden entry',async()=>{
 const e=environment(),{p}=host('field/nearby');p._active=true;
 global.wx.switchTab=o=>o.fail({errMsg:'controlled refusal'});await p.open();assert.equal(p.data.busy,false);assert.match(p.data.error,/可以重试/);
 let finish;global.wx.switchTab=o=>{finish=o.success;};const again=p.open();p.onHide();const before=structuredClone(p.data);finish({});await again;assert.deepEqual(p.data,before);assert.equal(e.calls.length,0);
});


test('zero-area native rectangles do not reserve the whole window',()=>{
 assert.deepEqual(windowSafeInsets({...full(),safeArea:{left:0,right:0,top:0,bottom:0}}),{left:0,right:0,bottom:0});
});
test('landscape cut-outs are not guessed inside an offset-width split window',()=>{
 assert.deepEqual(windowSafeInsets({...full(),screenWidth:844,safeArea:{left:44,right:800,top:24,bottom:810}}),{left:0,right:0,bottom:34});
});
test('a stale portrait capsule cannot inflate a landscape header',()=>{
 const w={...full(),windowWidth:780,windowHeight:360,screenWidth:780,screenHeight:360,statusBarHeight:0,safeArea:{bottom:360}};
 assert.equal(windowHeader(w,{left:294,top:50,bottom:82}).headerHeight,44);
 assert.equal(windowHeader(w,{left:684,top:6,bottom:38}).headerHeight,44);
});

for(const [route,method]of routes)for(const order of ['resize-first','keyboard-first']){
 test(route+' avoids an overlay/resized keyboard once ('+order+')',()=>{
  const e=environment(),{p}=host(route);p.onLoad({});p._visible=true;p._active=true;p.viewportFocus();
  const before=new Map(e.files),calls=e.calls.length;assert.equal(body(p),742);
  if(order==='resize-first'){e.resize({windowHeight:544});p.onResize();assert.equal(body(p),476);}
  p[method]({detail:{height:300},height:300});
  assert.equal(body(p),476);
  e.resize({windowHeight:544});p.onResize();assert.equal(body(p),476);
  assert.deepEqual(e.files,before,'layout cannot change saved content');assert.equal(e.calls.length,calls,'layout cannot send requests');
  p.viewportBlur();p[method]({detail:{height:0},height:0});e.resize({windowHeight:844});p.onResize();assert.equal(body(p),742);
  p.viewportReset();
 });
}
for(const [route]of routes)test(route+' fixed inputs disable native pushing and capture focus',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../miniprogram',route,'index.wxml'),'utf8');
 const tags=[...source.matchAll(/<(?:input|textarea)\b[^>]*>/g)].map(m=>m[0]);assert.ok(tags.length);
 for(const tag of tags){assert.match(tag,/adjust-position="{{false}}"/);assert.match(tag,/\bbindfocus="/);assert.match(tag,/\bbindblur="/);}
});
test('a window ending above the home indicator contains no physical-bottom inset',()=>{
 const w=full();assert.deepEqual(windowSafeInsets(w),{left:0,right:0,bottom:34});
 assert.equal(windowSafeInsets({...w,windowHeight:600}).bottom,0);
 assert.equal(windowSafeInsets({...w,windowHeight:776,screenTop:68}).bottom,34);
 assert.equal(windowSafeInsets({...w,windowHeight:742,screenTop:68}).bottom,0);
});
test('legacy clients with no screenTop retain the bounded fallback',()=>{
 const w=full();delete w.screenTop;assert.equal(windowSafeInsets({...w,windowHeight:600}).bottom,34);
 assert.equal(windowSafeInsets({...w,windowHeight:10}).bottom,10);
 assert.equal(windowSafeInsets({...w,safeArea:{bottom:810}}).bottom,34);
});
test('insets are logical pixels, independent of device pixel ratio',()=>{
 const w=full();assert.deepEqual(windowSafeInsets({...w,pixelRatio:2}),windowSafeInsets({...w,pixelRatio:3.5}));
});
test('stale portrait rectangles and invalid metrics fail without NaN or negative insets',()=>{
 for(const patch of [{safeArea:{left:0,right:390,top:24,bottom:Infinity}},{safeArea:{bottom:NaN}},{safeArea:{left:-3,right:390,top:24,bottom:810}},{screenHeight:390},{safeArea:{left:0,right:390,top:820,bottom:810}}]){
  assert.deepEqual(windowSafeInsets({...full(),...patch}),{left:0,right:0,bottom:0});
 }
 assert.deepEqual(windowSafeInsets({...full(),windowWidth:0,windowHeight:0}),{left:0,right:0,bottom:0});
});
test('local window headers subtract screenTop and reject non-finite capsules',()=>{
 const w=full();assert.equal(windowHeader({...w,screenTop:68,windowHeight:776},{left:294,top:30,bottom:62}).status,0);
 assert.equal(windowHeader(w,{left:294,top:30,bottom:Infinity}).headerHeight,68);
 const landscape={...w,windowWidth:844,windowHeight:390,screenWidth:844,screenHeight:390,statusBarHeight:0,safeArea:{left:44,right:800,top:0,bottom:369}};
 const m=windowHeader(landscape,null);assert.equal(m.left,62);assert.equal(m.right,60);assert.equal(windowSafeInsets(landscape).bottom,21);
});
test('very short custom windows cannot yield negative page heights',()=>{
 const e=environment();e.resize({windowHeight:20});assert.equal(layout().height,0);assert.equal(layout(true).height,0);
});
test('native header/tab methods and page geometry use the same current insets',()=>{
 const e=environment(),header=host('components/app-header',true).p,tabs=host('custom-tab-bar',true).p;
 for(const patch of [{windowHeight:844,screenTop:0},{windowHeight:600,screenTop:0},{windowHeight:776,screenTop:68}]){
  e.resize(patch);header.resizeHeader();tabs.resizeInsets();assert.equal(tabs.data.safeBottom,layout().tabHeight-66);assert.equal(header.data.headerHeight,layout().headerHeight);
 }
});
const dialog={id:1,kind:'modal',title:'保留这次输入',content:'',options:[],editable:true,value:'原文字',placeholder:'',confirmText:'保存',cancelText:'取消',showCancel:true,danger:false,thumbnails:[],descriptions:[],icons:[]};
for(const order of ['resize-first','keyboard-first'])test('shared dialog and floating-note bounds agree across keyboard modes ('+order+')',()=>{
 const snapshots=[];
 for(const mode of ['overlay','resize']){
  const e=environment(),{p,def}=host('components/field-overlay',true);p.show();p.data.dialog=structuredClone(dialog);p.viewport();p.viewportFocus();
  if(mode==='resize'&&order==='resize-first'){e.resize({windowHeight:544});def.pageLifetimes.resize.call(p);}
  p.keyboardChanged(300);
  if(mode==='resize'){e.resize({windowHeight:544});def.pageLifetimes.resize.call(p);}
  const note=H.build('services/floating-note').noteBounds(p.viewport(),true);
  snapshots.push({height:p.data.dialogMaxHeight,top:p.data.dialogTop,body:p.data.dialogBodyHeight,noteMaxY:note.maxY,bottom:p.data.dialogBottom});
  assert.equal(p.data.dialogSafe,0);assert.equal(p.data.dialogValue,'');
 }
 assert.deepEqual({...snapshots[0],bottom:0},snapshots[1]);assert.equal(snapshots[0].bottom,300);assert.equal(snapshots[1].bottom,0);
});
test('display diagnostics whitelist fields and make no content or network reads',()=>{
 const e=environment(),{displayReport}=H.build('field/services/display-report');let fileReads=0,storageReads=0;
 global.wx.getDeviceInfo=()=>({brand:'HUAWEI',model:'Pura 70 Pro+',system:'HarmonyOS',platform:'android',deviceId:'secret-device',latitude:12,account:'secret-account'});
 global.wx.getAppBaseInfo=()=>({version:'8.0.test',SDKVersion:'3.17.1',fontSizeSetting:18,secret:'secret-base'});
 const oldFS=global.wx.getFileSystemManager;global.wx.getFileSystemManager=()=>{fileReads++;return oldFS();};global.wx.getStorageSync=()=>{storageReads++;return '';};
 const report=displayReport('dark'),value=JSON.stringify(report);
 assert.equal(report.device.model,'Pura 70 Pro+');assert.equal(report.window.width,390);assert.equal(report.insets.bottom,34);assert.equal(report.client.fontSizeSetting,18);
 assert.doesNotMatch(value,/secret-|latitude|account|token|notes|path/);assert.equal(e.calls.length,0);assert.equal(fileReads,0);assert.equal(storageReads,0);
});
test('display diagnostics bound unusual device strings and tolerate unavailable APIs',()=>{
 environment();const {displayReport}=H.build('field/services/display-report');
 global.wx.getDeviceInfo=()=>({model:'\u202e'+'x'.repeat(200)+'\n'});global.wx.getAppBaseInfo=()=>{throw Error('unavailable private detail');};
 const report=displayReport('unexpected');assert.equal(report.device.model.length,80);assert.doesNotMatch(report.device.model,/[\n\u202e]/);assert.equal(report.client.theme,'unknown');assert.equal(report.client.SDKVersion,'');
 global.wx.getWindowInfo=()=>{throw Error('unavailable');};const missing=displayReport('light');assert.equal(missing.window.width,null);assert.deepEqual(missing.insets,{left:0,right:0,bottom:0});
});
test('help opens diagnostics on demand; a hidden page cannot show a late copy success',()=>{
 const e=environment();global.wx.getDeviceInfo=()=>({model:'Controlled phone'});global.wx.getAppBaseInfo=()=>({SDKVersion:'3.17.1'});
 const {p}=host('field/help');p.onLoad({});p._visible=true;assert.equal(p.data.deviceInfo,null);p.device();assert.equal(p.data.deviceOpen,true);
 let success;global.wx.setClipboardData=o=>{assert.match(o.data,/"schema": "bird-display-v1"/);success=o.success;};
 p.copyDevice();p.onHide();assert.equal(p.data.deviceInfo,null);assert.equal(p.data.deviceOpen,false);success({});assert.equal(p.data.deviceNotice,'');assert.equal(e.calls.length,0);p.onUnload();
});
test('all 792 recording URLs, attributions, licences and iteration order survive catalogue sharing',()=>{
 const catalog=H.build('field/services/guide-audio-catalog').GUIDE_AUDIO;assert.equal(Object.keys(catalog).length,792);
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(catalog)).digest('hex'),'fab96ed6f7d6393ef4b7e71e6fc3cce9ee2d20d5381ac525a2cc6649fcd0b677');
});
test('offline audio generator round-trips Unicode and rejects incomplete attribution',async()=>{
 const {formatGuideAudio}=await import('../scripts/guide-audio-format.mjs'),ts=require('typescript'),catalog={'avibase-1234ABCD':{u:'https://example.invalid/a.mp3',s:'来源',c:'作者甲',l:'CC BY 4.0',p:'https://example.invalid/page',m:'audio/mpeg'}},exports={};
 new Function('exports',ts.transpileModule(formatGuideAudio(catalog),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports);
 assert.deepEqual(exports.GUIDE_AUDIO,catalog);
 assert.throws(()=>formatGuideAudio({'avibase-1234ABCD':{...catalog['avibase-1234ABCD'],l:undefined}}),/Unexpected/);
});



test('partial safe rectangles accept omitted or explicitly undefined optional edges',()=>{
 const w={...full(),safeArea:{left:undefined,right:undefined,top:undefined,bottom:810}};
 assert.deepEqual(windowSafeInsets(w),{left:0,right:0,bottom:34});
 assert.deepEqual(windowSafeInsets({...w,safeArea:{...w.safeArea,left:NaN}}),{left:0,right:0,bottom:0});
});
test('display diagnostics preserve a partial native bottom inset after whitelisting',()=>{
 const e=environment();e.resize({safeArea:{bottom:810}});
 const report=H.build('field/services/display-report').displayReport('light');
 assert.deepEqual(report.insets,{left:0,right:0,bottom:34});
 assert.equal(report.safeArea.left,null);assert.equal(report.safeArea.bottom,810);assert.equal(e.calls.length,0);
});
