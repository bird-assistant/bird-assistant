const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,build,host}=require('./helpers/received-books.cjs');
function window(width=390,height=844,status=44,safe=34){const e=environment();wx.getStorageInfoSync=()=>({keys:[...e.store.keys()]});wx.getWindowInfo=()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:status,safeArea:{bottom:height-safe}});wx.getMenuButtonBoundingClientRect=()=>({left:width-96,top:status+6,bottom:status+38});return e;}
function component(path){const p=host(path,true);p.data.returnLabel='返回手帐';return p;}
function dialog(id=1,extra={}){return {id,kind:'modal',title:'恢复一份原稿',content:'Original content',options:[],editable:false,value:'',showCancel:true,...extra};}
function overlay(){const p=component('components/field-overlay');p.data.visible=true;p.data.dialog=dialog();return p;}

test('journal popups fit real capsule/navigation and bottom safe areas including zero status bars and narrow split windows',()=>{
 for(const profile of [[390,844,44,34],[780,360,0,21],[640,260,0,12],[280,640,24,20],[900,780,24,20]]){
  window(...profile);for(const name of ['mixer','movie-panel','media-player']){const p=component('journal/'+name);p.fit();const w=wx.getWindowInfo(),header=build('services/layout').layout(true).headerHeight;assert.equal(p.data.top,header+8);assert.ok(p.data.top+p.data.panelHeight<=w.windowHeight-profile[3]-12);assert.ok(p.data.bodyHeight>=0);assert.ok(p.data.bodyHeight<p.data.panelHeight);}
  const p=host('journal/storage');p.resize();assert.equal(p.data.previewTop,build('services/layout').layout(true).headerHeight+8);assert.ok(p.data.previewTop+p.data.previewHeight<=profile[1]-profile[3]-12);
 }
});
test('native dialog measurements reserve title and real action height while short text does not create an empty tall panel',()=>{
 window();const p=overlay();p.createSelectorQuery=()=>({select(){return this;},boundingClientRect(){return this;},exec(cb){cb([{height:44},{height:64},{height:72}]);}});p.fitDialog();assert.equal(p.data.dialogBodyHeight,72);assert.ok(p.data.dialogMaxHeight<844-88);
 p.createSelectorQuery=()=>({select(){return this;},boundingClientRect(){return this;},exec(cb){cb([{height:48},{height:64},{height:3000}]);}});p.fitDialog();assert.equal(p.data.dialogBodyHeight,p.data.dialogMaxHeight-48-64-74);
});
test('a stale native measurement after resize cannot overwrite the newer dialog layout',()=>{
 window();const p=overlay(),callbacks=[];p.createSelectorQuery=()=>({select(){return this;},boundingClientRect(){return this;},exec(cb){callbacks.push(cb);}});p.fitDialog();p.keyboardChanged(280);callbacks[1]([{height:44},{height:44},{height:110}]);assert.equal(p.data.dialogBodyHeight,110);callbacks[0]([{height:44},{height:44},{height:2000}]);assert.equal(p.data.dialogBodyHeight,110);
});
test('short landscape rename uses the keyboard Done action, keeps the current text and makes room for the input',()=>{
 window(640,260,0,12);const p=overlay();p.data.dialog=dialog(2,{editable:true});p.createSelectorQuery=()=>({select(){return this;},boundingClientRect(){return this;},exec(cb){cb([{height:44},null,{height:48}]);}});p.keyboardChanged(104);assert.equal(p.data.dialogKeyboardCompact,true);assert.equal(p.data.dialogBodyHeight,48);assert.ok(p.data.dialogTop+p.data.dialogMaxHeight/2<=260-104-12);
});
test('rapid management taps cannot queue duplicate confirmations or change the section under a pending choice',async t=>{
 window();const p=host('journal/storage');p._active=true;let finish,calls=0;t.mock.method(build('services/app-dialogs'),'showAppModal',()=>{calls++;return new Promise(r=>finish=r);});const pending=p.confirm({title:'One choice'});assert.equal(p.data.confirming,true);assert.equal((await p.confirm({title:'Repeated choice'})).confirm,false);p.choose({currentTarget:{dataset:{mode:'journals'}}});assert.equal(p.data.mode,'active');finish({confirm:false,cancel:true,content:'',errMsg:'ok'});await pending;assert.equal(calls,1);assert.equal(p.data.confirming,false);
});
test('the visible dialog host honors no-cancel notices and submits the latest keyboard value exactly once',async()=>{
 window();const p=overlay();let definition;global.Component=v=>definition=v;const file=require.resolve('../.test-build/components/field-overlay/index.js');delete require.cache[file];require(file);
 wx.onKeyboardHeightChange=()=>{};wx.offKeyboardHeightChange=()=>{};for(const[k,v]of Object.entries(definition.methods))p[k]=v.bind(p);definition.lifetimes.attached.call(p);
 const api=build('services/app-dialogs');let successes=0;const job=api.showAppModal({title:'Notice',editable:true,content:'Before',showCancel:false,success(){successes++;}});p.cancelDialog();assert.ok(p.data.dialog);p.confirmDialog({detail:{value:'Newest keyboard text'}});assert.equal((await job).content,'Newest keyboard text');assert.equal(successes,1);definition.lifetimes.detached.call(p);
});

test('a hidden dialog host resets the old keyboard footprint before its next confirmation',async()=>{
 window();let def;global.Component=v=>def=v;const f=require.resolve('../.test-build/components/field-overlay/index.js');delete require.cache[f];require(f);const p=overlay();for(const[k,v]of Object.entries(def.methods))p[k]=v.bind(p);wx.onKeyboardHeightChange=()=>{};wx.offKeyboardHeightChange=()=>{};def.lifetimes.attached.call(p);const api=build('services/app-dialogs'),first=api.showAppModal({title:'Before'});p.keyboardChanged(280);const shorter=p.data.dialogMaxHeight;def.pageLifetimes.hide.call(p);assert.equal((await first).confirm,false);p.show();const next=api.showAppModal({title:'After'});assert.equal(p.data.keyboardOpen,false);assert.ok(p.data.dialogMaxHeight>shorter);p.cancelDialog();await next;def.lifetimes.detached.call(p);
});
test('returning before a cancelled confirmation settles schedules a fresh management inventory',async t=>{
 window();const p=host('journal/storage');p._active=true;let finish,refreshes=0;t.mock.method(build('services/app-dialogs'),'showAppModal',()=>new Promise(r=>finish=r));t.mock.method(p,'refresh',async()=>refreshes++);const pending=p.confirm({title:'Pending'});p.onHide();p._active=true;finish({confirm:false,cancel:true,content:'',errMsg:'hidden'});await pending;assert.equal(p.data.confirming,false);assert.equal(refreshes,1);
});

test('a late hide-keyboard callback from an old notice cannot move a newer editable dialog',async()=>{
 window();let def;global.Component=v=>def=v;const f=require.resolve('../.test-build/components/field-overlay/index.js');delete require.cache[f];require(f);const p=overlay();for(const[k,v]of Object.entries(def.methods))p[k]=v.bind(p);const callbacks=[];wx.hideKeyboard=o=>callbacks.push(o);wx.onKeyboardHeightChange=()=>{};wx.offKeyboardHeightChange=()=>{};def.lifetimes.attached.call(p);const api=build('services/app-dialogs'),first=api.showAppModal({title:'Old notice'});assert.equal(callbacks.length,1);p.cancelDialog();await first;const next=api.showAppModal({title:'New name',editable:true,content:'Keep this text'});p.keyboardChanged(280);callbacks[0].success();assert.equal(p.data.keyboardOpen,true);assert.equal(p.data.dialogValue,'Keep this text');p.cancelDialog();await next;def.lifetimes.detached.call(p);
});
