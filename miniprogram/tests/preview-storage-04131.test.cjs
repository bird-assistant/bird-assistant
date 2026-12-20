const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const {build,fresh,environment}=require('./helpers/received-books.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const script=readFileSync(join(__dirname,'../scripts/storage-devtools.js'),'utf8');
const file=(path,size)=>({path,stats:{isFile:()=>true,size}});
const inventory=(rows,saved=[])=>({
 env:{USER_DATA_PATH:'http://usr'},getStorageInfoSync:()=>({currentSize:407,limitSize:10240,keys:['secret']}),
 getFileSystemManager:()=>({stat:o=>o.success({stats:rows}),getSavedFileList:o=>o.success({fileList:saved})})
});
function scan(wx){
 const context=vm.createContext({wx,console:{log:(...args)=>assert.doesNotMatch(args.join(''),/secret|\.jpg|\.log|wxfile|http:|\.mp4|\.png/)},setTimeout,clearTimeout});
 return ()=>vm.runInContext(script,context);
}
test('actual main and journal inventories keep the source reserve and all nine texture IDs resolve',async()=>{
 const {inspectProject}=await import('../scripts/release-preflight.mjs');
 const report=inspectProject();
 for(const name of ['journal','main']){
   const bucket=report.inventory.packages.find(b=>b.name===name);
   assert.ok(bucket.sourceBytes<=1984*1024, name+' must leave 64 KiB for Preview');
 }
 const {papers,paperSource}=build('services/journal-paper');
 const textures=papers.map(p=>paperSource(p.id)).filter(Boolean);
 assert.equal(textures.length,9);
 for(const path of textures){
   assert.match(path,/^\/journal\/assets\/textures\//);
   assert.ok(existsSync(join(__dirname,'../miniprogram',path)));
 }
});
test('a Windows CRLF checkout still reserves 64 KiB in both restricted packages',async()=>{
 const {inspectProject}=await import('../scripts/release-preflight.mjs');
 const {readdirSync}=require('node:fs');
 const base=join(__dirname,'../miniprogram');
 const {subpackages}=JSON.parse(readFileSync(join(base,'app.json'),'utf8'));
 const roots=subpackages.map(p=>p.root+'/').sort((a,b)=>b.length-a.length);
 const buckets=inspectProject().inventory.packages.filter(p=>['main','journal'].includes(p.name));
 const projected=new Map(buckets.map(p=>[p.name,p.sourceBytes]));
 function visit(prefix){
   for(const entry of readdirSync(join(base,prefix),{withFileTypes:true})){
     const path=prefix+entry.name;
     if(entry.isDirectory()){visit(path+'/');continue;}
     const pkg=roots.find(r=>path.startsWith(r))?.slice(0,-1)||'main';
     if(!projected.has(pkg)||!entry.isFile())continue;
     const bytes=readFileSync(join(base,path));
     if(bytes.includes(0))continue;
     let extra=0;
     for(let i=0;i<bytes.length;i++)if(bytes[i]===10&&bytes[i-1]!==13)extra++;
     projected.set(pkg,projected.get(pkg)+extra);
   }
 }
 visit('');
 assert.equal(projected.size,2);
 for(const [name,bytes] of projected)assert.ok(bytes<=1984*1024,name+' after CRLF conversion: '+bytes+' bytes');
});
test('a cold shelf export loads the journal package before decoding a texture',async t=>{
 const art=build('services/journal-art'),renderer=build('services/journal-render'),events=[];
 t.mock.method(art,'prepareOrnaments',async()=>{events.push('ready');});
 t.mock.method(build('services/journal-fonts'),'prepareJournalFonts',async()=>true);
 t.mock.method(build('services/canvas'),'loadCanvasImage',async(c,path)=>{events.push(path);return {};});
 const ctx={save(){},restore(){},drawImage(){},fillRect(){}};
 const canvas={getContext:()=>ctx};
 const doc={width:400,height:600,paper:'grid',elements:[],strokes:[]};
 await renderer.renderJournal(canvas,doc);
 assert.deepEqual(events,['ready','/journal/assets/textures/grid.png']);
 events.length=0;await renderer.renderJournal(canvas,doc,{transparent:true});
 assert.deepEqual(events,[]);
});
test('map PNGs never enter the journal output pool, even on bridge quota failure',async t=>{
 environment();
 const output=build('services/journal-output-storage');
 const trap=()=>{throw Error('unexpected persistent operation');};
 const png=t.mock.method(build('services/canvas-png'),'backingPng',trap);
 const recovery=t.mock.method(output,'withJournalQuotaRecovery',trap);
 const ctx={clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},measureText:()=>({width:30}),fillText(){}};
 const cache=new (build('travel/services/map-icons').MapIconCache)(async()=>({getContext:()=>ctx}),p=>removed.push(p));
 const removed=[],temp='wxfile://tmp/cluster.png';
 wx.canvasToTempFilePath=o=>{assert.equal(o.destWidth,96);assert.equal(o.destHeight,96);o.success({tempFilePath:temp});};
 await cache.prepare([89,89]);assert.equal(cache.get(89),temp);assert.equal(output.isJournalOutputActive(temp),false);
 wx.canvasToTempFilePath=o=>o.fail({errMsg:'writeFile:fail the maximum size of the file storage limit is exceeded'});
 await assert.rejects(cache.prepare([11]));assert.equal(cache.get(11),undefined);
 assert.equal(recovery.mock.callCount(),0);assert.equal(png.mock.callCount(),0);
 cache.close();assert.deepEqual(removed,[temp]);
});
test('two complete aggregate scans isolate changes, deduplicate native aliases and ignore an incomplete intervening scan',async()=>{
 const rows=[file('/miniprogramLog/secret.log',100),file('wxfile://usr/bird-post-draft/secret.jpg',500),file('/canvas-secret.png',5),file('unknown/secret.mp4',10000)];
 const saved=[{filePath:'http://usr/bird-post-draft/secret.jpg',size:500},{filePath:'wxfile://store/secret.mp4',size:60000}];
 rows[0].stats.lastModifiedTime=Math.floor(Date.now()/1000);
 rows[1].stats.lastModifiedTime=Date.now()-20*60*1000;
 const wx=inventory(rows,saved),run=scan(wx),a=await run();
 assert.equal(a.groups.runtimeLogs.modifiedLast15Min,1);assert.equal(a.groups.postDrafts.modifiedLast15Min,undefined);
 assert.equal(a.files,5);assert.equal(a.bytes,70605);assert.equal(a.groups.runtimeLogs.bytes,100);assert.equal(a.groups.savedVideo.largestBytes,60000);
 assert.equal(a.groups.otherVideo.bytes,10000);assert.equal(a.groups.postDrafts.bytes,500);assert.equal(a.groups.canvas.files,1);
 global.wx=wx;const app=await build('personal/services/file-storage-info').fileStorageInfo();
 assert.equal(app.partial,false);assert.equal(app.bytes,a.bytes);assert.equal(app.groups.find(g=>g.id==='runtimeLogs').bytes,100);
 assert.doesNotMatch(JSON.stringify(app),/secret/);
 rows[0]=file('/miniprogramLog/secret.log',250);rows.push(file('../outside',10));
 const partial=await run();assert.equal(partial.inventory,'partial');assert.equal(partial.delta,undefined);
 rows.pop();rows.splice(2,1);
 const b=await run();assert.equal(b.delta.files,-1);assert.equal(b.delta.bytes,145);
 assert.equal(b.delta.changes.runtimeLogs.bytes,150);assert.equal(b.delta.changes.canvas.files,-1);
 assert.deepEqual(Object.keys((await run()).delta.changes),[]);
 saved[0].size++;assert.equal((await run()).savedList,'partial');
});
function component(name){
 let definition;global.Component=value=>definition=value;fresh(name);
 const host={...definition.methods,data:structuredClone(definition.data),setData(value,done){Object.assign(this.data,value);done?.();}};
 return {host,definition};
}
test('five hours of DevTools inactivity do not repeat map bridge or badge work, show and touch still refresh',async t=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1000});
 environment();global.getCurrentPages=()=>[];wx.getDeviceInfo=()=>({platform:'devtools'});
 let refreshes=0,reads=0;
 const attention=build('services/notification-badges');
 t.mock.method(attention,'refreshAttention',async()=>{refreshes++;});
 t.mock.method(attention,'watchAttention',()=>()=>{});
 const {host:tab,definition:def}=component('custom-tab-bar/index');
 tab.resizeInsets=()=>{};def.lifetimes.attached.call(tab);
 const {host:map}=component('travel/components/field-map/index');
 map.data._visible=true;map.updateViewport=async()=>{reads++;};map.watchViewport();
 for(let i=0;i<300;i++){t.mock.timers.tick(60000);await tick();}
 assert.deepEqual([reads,refreshes],[1,1]);
 def.pageLifetimes.show.call(tab);map.mapTouchEnd();t.mock.timers.tick(1);await tick();
 assert.deepEqual([reads,refreshes],[2,2]);
 wx.getDeviceInfo=()=>({platform:'android'});def.pageLifetimes.show.call(tab);
 t.mock.timers.tick(60000);await tick();assert.equal(refreshes,4);
 def.pageLifetimes.hide.call(tab);t.mock.timers.tick(60000);assert.equal(refreshes,4);
 def.lifetimes.detached.call(tab);
});
test('unchanged map readings do not rewrite the saved position and an actual pan still saves',()=>{
 const {saveMapView}=build('services/map-view'),view={latitude:39,longitude:116,scale:12.5};
 let writes=0,saved;global.wx={getStorageSync:()=>saved,setStorageSync:(key,v)=>{saved=v;writes++;}};
 for(let i=0;i<7200;i++)saveMapView({...view});
 assert.equal(writes,1);saveMapView({...view,longitude:115});assert.equal(writes,2);assert.equal(saved.longitude,115);
});
test('desktop log recovery requires the exact local app and opt-in, preserves every file and refuses links or mixed media',async t=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync,readdirSync,linkSync,realpathSync,symlinkSync}=require('node:fs');
 const {devtoolsLogs}=await import('../scripts/devtools-logs.mjs');
 // The Windows runner can use a short 8.3 name for TEMP. Canonicalize only
 // the fixture root, leaving the production directory checks strict.
 const root=realpathSync.native(mkdtempSync(join(require('node:os').tmpdir(),'bird-simulator-')));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const simulator=join(root,'simulator');
 const appid='wx0123456789abcdef',usr=join(simulator,appid,'usr'),dir=join(usr,'miniprogramLog'),configFile=join(root,'config.json');
 const home=join(root,'home'),opts={home,configFile},move={...opts,archive:true};
 mkdirSync(home);mkdirSync(dir,{recursive:true});writeFileSync(configFile,JSON.stringify({appid}));
 writeFileSync(join(usr,'photo.png'),'photo');writeFileSync(join(dir,'report.log'),'test');
 assert.deepEqual(devtoolsLogs(dir,opts),{files:1,bytes:4,recognized:true});assert.deepEqual(readdirSync(home),[]);
 const alias=join(root,'redirect');
 symlinkSync(simulator,alias,'junction');
 assert.throws(()=>devtoolsLogs(join(alias,appid,'usr','miniprogramLog'),move),/Unexpected link or directory/);
 rmSync(alias,{recursive:true,force:true});
 assert.throws(()=>devtoolsLogs(usr,move));assert.throws(()=>devtoolsLogs(dir,{...move,home:usr}));
 writeFileSync(configFile,JSON.stringify({appid:'wxabcdef0123456789'}));assert.throws(()=>devtoolsLogs(dir,move));
 writeFileSync(configFile,JSON.stringify({appid}));
 writeFileSync(join(dir,'photo.jpg'),'x');assert.throws(()=>devtoolsLogs(dir,move));rmSync(join(dir,'photo.jpg'));
 linkSync(join(usr,'photo.png'),join(dir,'x.log'));assert.throws(()=>devtoolsLogs(dir,move));rmSync(join(dir,'x.log'));
 const result=devtoolsLogs(dir,move);assert.equal(result.bytes,4);assert.deepEqual(readdirSync(dir),[]);
 assert.equal(readFileSync(join(home,result.archiveFolder,'miniprogramLog','report.log'),'utf8'),'test');
 assert.equal(readFileSync(join(usr,'photo.png'),'utf8'),'photo');
});
