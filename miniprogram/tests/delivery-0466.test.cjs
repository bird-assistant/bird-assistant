const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,fresh,environment,journal,service,host,tap,rewrite}=require('./helpers/received-books.cjs');
const viewport=(width=390,height=844)=>{wx.getWindowInfo=()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:44,safeArea:{bottom:height-34}});wx.getMenuButtonBoundingClientRect=()=>({left:width-96,top:50,bottom:82});wx.nextTick=fn=>fn();};
const clip=(kind='audio',values={})=>build('services/journal-model').element(kind,{src:'/user/clip.'+(kind==='video'?'mp4':'mp3'),persisted:true,media:{version:1,title:'水岸现场',duration:12,start:1,end:10,loop:false,muted:false,format:kind==='video'?'mp4':'mp3',...values}});
function withClips(){const d=journal();d.elements.push(clip(),clip('video',{poster:'/user/poster.jpg',posterPersisted:true}));return build('services/journal-book').syncJournalPages(d);}
function mediaEnvironment(){const e=environment();viewport();e.files.set('/user/clip.mp3',Buffer.from('ID3'+'.'.repeat(45)));e.files.set('/user/clip.mp4',Buffer.from('....ftypisom'+'.'.repeat(45)));e.files.set('/user/poster.jpg',Buffer.from('poster fixture bytes'));e.f.copyFile=opts=>{if(e.fail.write)return opts.fail({errMsg:'disk full'});e.files.set(opts.destPath,Buffer.from(e.files.get(opts.srcPath)));opts.success({});};return e;}
const area=(label='北京市 · 海淀区')=>({version:1,available:true,label,district:'海淀区',precision:'district',scope:'selected-centre',source:{provider:'腾讯位置服务',retrievedAt:'2026-12-04T00:00:00Z'}});
const growth=()=>({id:'owner',badges:['初次记录'],featured:[],catalog:[{name:'初次记录',earned:true,pinned:false,current:1,goal:1},{name:'五步足迹',earned:false,pinned:false,current:2,goal:5}]});

test('journal clips validate real playback bounds while legacy photo books remain valid',()=>{
 mediaEnvironment();const m=build('services/journal-model'),d=withClips();assert.equal(m.validJournal(d),true);assert.equal(m.validJournal(journal()),true);
 for(const change of [{start:11,end:10},{end:20},{duration:301},{duration:NaN},{loop:'yes'},{format:'exe'}])assert.equal(build('services/journal-media-model').validJournalClip('audio',{...clip().media,...change}),false);
 assert.equal(build('services/journal-media-model').validJournalClip('video',{...clip('video').media,duration:61}),false);
});
test('all original clips and derived posters participate in media references including an inner page',()=>{
 mediaEnvironment();const d=withClips(),m=build('services/journal-model'),refs=m.journalMedia(d);assert.ok(refs.some(x=>x.src==='/user/clip.mp3'));assert.ok(refs.some(x=>x.src==='/user/clip.mp4'));const poster=refs.find(x=>x.src==='/user/poster.jpg');assert.ok(poster);poster.src='/user/remapped.jpg';assert.equal(d.elements.find(x=>x.type==='video').media.poster,'/user/remapped.jpg');
});
test('complete playable book files round-trip both media originals, posters, trim and page order',async()=>{
 const e=mediaEnvironment(),s=service(),d=withClips(),before=JSON.stringify(d),out=await s.exportReadOnlyJournal(d,'鸟友'),book=await s.importReadOnlyJournal(out.path),open=await s.openReadOnlyJournal(book.id);assert.equal(JSON.stringify(d),before);const rows=build('services/journal-book').journalPages(open.document),elements=rows[1].elements,audio=elements.find(x=>x.type==='audio'),video=elements.find(x=>x.type==='video');assert.ok(audio.src.endsWith('.mp3')&&video.src.endsWith('.mp4'));assert.deepEqual(e.files.get(audio.src),e.files.get('/user/clip.mp3'));assert.deepEqual(e.files.get(video.media.poster),e.files.get('/user/poster.jpg'));assert.equal(audio.media.start,1);assert.equal(audio.media.end,10);open.release();assert.ok(e.files.has('/user/clip.mp3')&&e.files.has(out.path));
});
test('a transported clip cannot masquerade as a photo extension or name an outside poster',async()=>{
 const e=mediaEnvironment(),s=service(),out=await s.exportReadOnlyJournal(withClips(),'鸟友'),original=Buffer.from(e.files.get(out.path));
 rewrite(e,out.path,m=>{const audio=m.document.elements.find(x=>x.type==='audio');m.media.find(x=>'bird-readonly:'+x.id===audio.src);audio.media.format='wav';});await assert.rejects(()=>s.importReadOnlyJournal(out.path));
 e.files.set(out.path,original);rewrite(e,out.path,m=>{m.document.elements.find(x=>x.type==='video').media.poster='https://outside.invalid/poster.jpg';});await assert.rejects(()=>s.importReadOnlyJournal(out.path));assert.ok(e.files.has('/user/clip.mp3'));
});
test('portable backup v5 retains playable extensions and undo-only originals together with notes',async()=>{
 const e=mediaEnvironment(),m=build('services/journal-model'),storage=build('services/journal-storage'),d=withClips(),older=m.journalContent(d);storage.saveJournalState(d,{version:1,past:[{document:older,selected:''}],future:[],selected:''});const backup=build('field/services/local-backup'),out=await backup.exportLocalBackup([d.id]);e.store.clear();const restored=await backup.restoreLocalBackup(out.path);assert.equal(restored.journals,1);const saved=m.readJournals().at(-1),media=m.journalMedia(saved);assert.ok(media.some(x=>x.src.endsWith('.mp3'))&&media.some(x=>x.src.endsWith('.mp4')));for(const path of media.filter(x=>x.src.includes('/restored-')).map(x=>x.src))assert.ok(e.files.has(path));assert.ok(e.files.has('/user/clip.mp3'));
});
test('static media previews show poster labels without loading video bytes or invented decoration assets',()=>{
 mediaEnvironment();const d=withClips(),before=JSON.stringify(d),preview=build('services/journal-thumbnail').journalThumbnail(d,300),audio=preview.elements.find(x=>x.type==='audio'),video=preview.elements.find(x=>x.type==='video');assert.match(audio.media.label,/音频/);assert.equal(audio.src,'');assert.equal(video.media.poster,'/user/poster.jpg');assert.doesNotMatch(JSON.stringify(preview),/decorations\/(audio|video)/);assert.equal(JSON.stringify(d),before);
});
test('static export confirmation can cancel before any canvas or output is created',async t=>{
 const e=mediaEnvironment(),dialogs=build('services/app-dialogs');t.mock.method(dialogs,'showAppModal',async()=>({confirm:false,cancel:true}));const before=e.writes.length;await assert.rejects(()=>build('journal/services/journal-export').saveJournalPngs(withClips(),{},'#unused'),/取消/);assert.equal(e.writes.length,before);assert.equal(await build('journal/services/journal-static').confirmStaticMedia(journal()),true);
});
function audioFactory(duration=12){const values=[];wx.createInnerAudioContext=()=>{const callbacks={},a={duration,currentTime:0,autoplay:false,volume:1,startTime:0,loop:false,stopped:0,destroyed:0,seeked:[],plays:0,onCanplay:f=>callbacks.ready=f,onError:f=>callbacks.error=f,onTimeUpdate:f=>callbacks.time=f,onEnded:f=>callbacks.ended=f,onPlay:f=>callbacks.play=f,destroy(){this.destroyed++;},stop(){this.stopped++;},seek(n){this.seeked.push(n);},play(){this.plays++;callbacks.play?.();},callbacks};Object.defineProperty(a,'src',{set(v){this.path=v;queueMicrotask(()=>callbacks.ready?.());}});values.push(a);return a;};return values;}
test('audio import verifies format, decodes duration and preserves the acknowledged original before returning',async()=>{
 const e=mediaEnvironment(),audio=audioFactory();wx.chooseMessageFile=o=>o.success({tempFiles:[{path:'/user/clip.mp3',name:'水岸.mp3'}]});const item=await build('journal/services/media-import').pickJournalMedia('audio',()=>true);assert.equal(item.type,'audio');assert.equal(item.persisted,true);assert.ok(item.src.endsWith('.mp3'));assert.deepEqual(e.files.get(item.src),e.files.get('/user/clip.mp3'));assert.equal(audio[0].destroyed,1);
});
test('wrong audio format, picker cancellation and copy failure never add a document element or delete source bytes',async()=>{
 const e=mediaEnvironment();audioFactory();wx.chooseMessageFile=o=>o.success({tempFiles:[{path:'/user/clip.mp3',name:'pretend.wav'}]});const s=build('journal/services/media-import');await assert.rejects(()=>s.pickJournalMedia('audio',()=>true),/格式/);wx.chooseMessageFile=o=>o.fail({errMsg:'chooseMessageFile:fail cancel'});assert.equal(await s.pickJournalMedia('audio',()=>true),null);wx.chooseMessageFile=o=>o.success({tempFiles:[{path:'/user/clip.mp3',name:'现场.mp3'}]});e.fail.write=true;await assert.rejects(()=>s.pickJournalMedia('audio',()=>true));assert.ok(e.files.has('/user/clip.mp3'));assert.ok(![...e.files.keys()].some(x=>x.includes('/journal-clips/')));
});
test('oversized or long video is rejected before preservation while a valid clip keeps its native poster',async()=>{
 const e=mediaEnvironment(),s=build('journal/services/media-import');wx.chooseMedia=o=>o.success({tempFiles:[{tempFilePath:'/user/clip.mp4',thumbTempFilePath:'/user/poster.jpg'}]});wx.getVideoInfo=o=>o.success({duration:61,width:720,height:405});await assert.rejects(()=>s.pickJournalMedia('video',()=>true),/60/);wx.getVideoInfo=o=>o.success({duration:10,width:720,height:405});wx.getImageInfo=o=>o.success({width:300,height:200});const item=await s.pickJournalMedia('video',()=>true);assert.equal(item.media.duration,10);assert.ok(e.files.has(item.media.poster)&&e.files.has(item.src));
});
test('claiming another journal player stops the prior one and trim-end stops native audio',()=>{
 mediaEnvironment();const contexts=audioFactory();wx.createVideoContext=()=>({pause(){},seek(){},play(){}});const a=host('journal/media-player',true),b=host('journal/media-player',true);for(const p of [a,b]){p.data.clip=clip();p.reset();}a.toggle();assert.equal(a.data.playing,true);b.toggle();assert.equal(a.data.playing,false);assert.equal(contexts[0].destroyed,1);contexts[1].currentTime=10;contexts[1].callbacks.time();assert.equal(b.data.playing,false);assert.equal(contexts[1].destroyed,1);assert.equal(b.data.percent,100);
});
test('clip loop seeks within its bounds and hiding or closing stops playback without touching originals',()=>{
 const e=mediaEnvironment(),contexts=audioFactory();wx.createVideoContext=()=>({pause(){},seek(){},play(){}});const p=host('journal/media-player',true);p.data.clip=clip('audio',{loop:true});p.reset();p.toggle();contexts[0].currentTime=10;contexts[0].callbacks.time();assert.deepEqual(contexts[0].seeked,[1]);p.stop();assert.equal(p.data.playing,false);assert.equal(contexts[0].destroyed,1);assert.ok(e.files.has('/user/clip.mp3'));
});
test('native video play callbacks do not stop their own active playback session',()=>{
 mediaEnvironment();let pauses=0;wx.createVideoContext=()=>({pause(){pauses++;},seek(){},play(){}});const p=host('journal/media-player',true);p.data.clip=clip('video');p.reset();p.toggle();const before=pauses;p.videoPlay();assert.equal(pauses,before);assert.equal(p.data.playing,true);p.stop();assert.ok(pauses>before);
});
test('only a clip on the current received page can open and derived media stops before it is released',async t=>{
 mediaEnvironment();t.mock.method(build('services/journal-fonts'),'prepareJournalFonts',async()=>true);const s=service(),out=await s.exportReadOnlyJournal(withClips(),'鸟友'),book=await s.importReadOnlyJournal(out.path),p=host('journal/received');p._active=true;await p.openBook(book.id);const audio=p._pages[1].elements.find(e=>e.type==='audio');const opened=[];let stopped=0;p.selectComponent=()=>({openMedia:id=>opened.push(id),stopPage:()=>stopped++,stop:()=>stopped++});p.openMedia({detail:{id:audio.id}});assert.deepEqual(opened,[]);p.turn(tap('delta',1));p.openMedia({detail:{id:audio.id}});assert.deepEqual(opened,[audio.id]);const before=stopped;p.release();assert.ok(stopped>before);assert.equal(p.data.playingClip,null);
});

test('administrative labels require provider provenance and distinguish a selected centre from a park',()=>{
 environment();const s=fresh('travel/services/place-label');assert.equal(s.checkedPlaceLabel(area()).district,'海淀区');for(const bad of [{...area(),scope:'exact-bird'},{...area(),district:''},{...area(),label:'bad\nlabel'},{...area(),source:{}}])assert.throws(()=>s.checkedPlaceLabel(bad));assert.equal(s.coarseSelection('当前地图中心'),true);assert.equal(s.coarseSelection('北京市海淀区清华园路一号'),false);
});
test('place queries coalesce, cache successful labels and isolate the session cache',async t=>{
 environment();const api=build('services/community'),s=fresh('travel/services/place-label');let calls=0,resolve;t.mock.method(api,'api',()=>{calls++;return new Promise(r=>resolve=r);});const a=s.lookupPlaceLabel({latitude:40,longitude:116}),b=s.lookupPlaceLabel({latitude:40,longitude:116});resolve(area());assert.equal((await a).label,(await b).label);assert.equal(calls,1);await s.lookupPlaceLabel({latitude:40,longitude:116});assert.equal(calls,1);api.setSession(false);const c=s.lookupPlaceLabel({latitude:40,longitude:116});resolve(area());await c;assert.equal(calls,2);
});
test('old server or unconfigured geocoder remains a usable origin and an explicit retry can refresh it',async t=>{
 environment();const api=build('services/community'),s=fresh('travel/services/place-label');let calls=0;t.mock.method(api,'api',async()=>{calls++;if(calls===1)throw Object.assign(Error('missing'),{statusCode:404});return area();});const point={latitude:41,longitude:117};assert.equal(await s.lookupPlaceLabel(point),null);assert.equal(await s.lookupPlaceLabel(point),null);assert.equal(calls,1);assert.equal((await s.lookupPlaceLabel(point,true)).district,'海淀区');
});
test('late origin labels cannot overwrite a newer trip location and a picked full address is retained',async t=>{
 environment();viewport();const api=build('services/community');fresh('travel/services/place-label');const pending=[];t.mock.method(api,'api',()=>new Promise(resolve=>pending.push(resolve)));const p=host('travel/trip');p._geoActive=true;p.changed=()=>{};p.setPoint({latitude:40.121,longitude:116.121},'当前地图中心');p.setPoint({latitude:40.122,longitude:116.122},'北京市海淀区清华园路一号');pending[1](area());await new Promise(setImmediate);pending[0](area('过期地区'));await new Promise(setImmediate);assert.equal(p.data.place,'北京市海淀区清华园路一号');assert.equal(p.data.placeArea,'北京市 · 海淀区');p.onHide();assert.equal(p._geoActive,false);
});

test('badge detail exposes real rules and clamps progress without fabricating an earned timestamp',()=>{
 environment();const s=build('field/services/badge-detail'),art=build('field/services/badge-art').BADGE_ART,record=growth();record.catalog[0].earnedAt='2026-01-02T01:02:00Z';record.catalog[0].earnedAtSource='unrecorded';assert.equal(s.badgeDetail(record,'初次记录',art).earnedLabel,'解锁时间尚未记录');record.catalog[0].earnedAtSource='event';assert.match(s.badgeDetail(record,'初次记录',art).earnedLabel,/2026-01-02/);const locked=s.badgeDetail(record,'五步足迹',art);assert.equal(locked.percent,40);assert.throws(()=>s.badgeShareText(locked),/解锁/);assert.equal(s.badgeDetail(record,'unknown',art),null);
});
test('badge friend/group sharing is an explicit text snapshot without private coordinates',()=>{
 environment();viewport();const dest=[];wx.navigateTo=o=>dest.push(o.url);const p=host('field/hub');p.data.screen='growth';p.data.record={...growth(),location:{latitude:39.12345,longitude:116.12345}};p.openBadge(tap('name','初次记录'));assert.equal(p.data.badgeDetail.name,'初次记录');p.shareBadgeFriend();const text=build('field/services/note-sharing').takeNoteForward();assert.match(text.body,/初次记录/);assert.doesNotMatch(text.body,/39\.12345|116\.12345/);assert.equal(dest[0],'/field/social/index?screen=forward&note=1');assert.equal(p.data.badgeDetail,null);
});
test('locked badge actions cannot prepare a share or change featured badges',async t=>{
 environment();viewport();const p=host('field/hub');p.data.screen='growth';p.data.record=growth();p.openBadge(tap('name','五步足迹'));let calls=0;p.badgePoster=async()=>{calls++;return '/unused';};await p.shareBadgeDiscussion();await p.saveBadgeCard();await p.pinDetailBadge();p.shareBadgeFriend();assert.equal(calls,0);assert.equal(build('field/services/note-sharing').takeNoteForward(),null);
});
test('badge share failures retain the selected badge and hide/show cannot publish a stale poster',async t=>{
 environment();viewport();const p=host('field/hub');p.data.screen='growth';p.data.record=growth();p.openBadge(tap('name','初次记录'));p.badgePoster=async()=>{throw Error('canvas failed');};await p.shareBadgeDiscussion();assert.equal(p.data.badgeDetail.name,'初次记录');assert.equal(p.data.badgeSharing,false);assert.match(p.data.badgeNotice,/生成失败/);let finish;p.badgePoster=()=>new Promise(resolve=>finish=resolve);const work=p.shareBadgeDiscussion();p.closeBadgeNow();finish('/user/poster.png');await work;assert.equal(build('services/community').takeCompose(),null);assert.equal(p.data.badgeDetail,null);
});


test('a successfully prepared badge poster opens the actual composer handoff with its image and title',async()=>{
 environment();viewport();const paths=[];wx.navigateTo=o=>paths.push(o.url);const p=host('field/hub');p.data.screen='growth';p.data.record=growth();p.openBadge(tap('name','初次记录'));p.badgePoster=async()=>'/user/badge-card.png';await p.shareBadgeDiscussion();assert.equal(paths[0],'/field/hub/index?screen=publish&id=compose');const compose=build('services/community').takeCompose();assert.equal(compose.photo,'/user/badge-card.png');assert.match(compose.title,/初次记录/);assert.match(compose.body,/保存第一条/);assert.equal(p.data.badgeDetail,null);
});

test('a v5 backup with a mismatched clip extension is rejected before any collection is changed',async()=>{
 const e=mediaEnvironment(),m=build('services/journal-model'),storage=build('services/journal-storage'),d=withClips();storage.saveJournalState(d,{version:1,past:[],future:[],selected:''});const backup=build('field/services/local-backup'),out=await backup.exportLocalBackup([d.id]),before=JSON.stringify(m.readJournals());rewrite(e,out.path,manifest=>{const clip=manifest.journals[0].elements.find(x=>x.type==='audio');manifest.media.find(x=>'bird-backup:'+x.id===clip.src).extension='.jpg';});await assert.rejects(()=>backup.restoreLocalBackup(out.path),/音视频格式/);assert.equal(JSON.stringify(m.readJournals()),before);assert.ok(e.files.has('/user/clip.mp3'));
});

test('0.4.126 • 6-second over-limit album video keeps source and saves validated smaller copy',async()=>{
 const e=mediaEnvironment(),s=build('journal/services/media-import'),stat=e.f.statSync;
 let called=0;const path='/user/large.mp4';e.files.set(path,Buffer.from('....ftypisom original'));
 e.f.statSync=p=>p===path?{isFile:()=>true,size:31*1024*1024}:stat(p);
 wx.chooseMedia=o=>o.success({tempFiles:[{tempFilePath:path}]});
 wx.getVideoInfo=o=>o.success({duration:6,width:o.src===path?3840:1280,height:o.src===path?2160:720});
 wx.compressVideo=o=>{called++;assert.equal(o.src,path);assert.ok(o.resolution<=1/3);o.success({tempFilePath:'/user/clip.mp4'});};
 const item=await s.pickJournalMedia('video',()=>true);assert.equal(item.iw,1280);assert.equal(item.media.duration,6);
 assert.equal(called,1);assert.equal(e.files.get(path).toString(),'....ftypisom original');
 assert.match(item.media.title,/压缩副本/);assert.deepEqual(e.files.get(item.src),e.files.get('/user/clip.mp4'));
});
test('0.4.126 • journal field recording never opens the chat picker',async()=>{
 const e=mediaEnvironment(),s=build('journal/services/media-import');wx.chooseMessageFile=()=>assert.fail('wrong picker');
 const a=await s.pickJournalMedia('audio',()=>true,{path:'/user/clip.mp3',durationMs:3234});
 assert.equal(a.media.duration,3.234);assert.deepEqual(e.files.get(a.src),e.files.get('/user/clip.mp3'));
});
