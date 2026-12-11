const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const color=require('../.test-build/services/color.js');
const model=require('../.test-build/services/journal-model.js');
const {journalSelection}=require('../.test-build/services/journal-photo.js');
const {LocalAudioPlayback}=require('../.test-build/services/audio-playback.js');
const {mediaReviewLayout}=require('../.test-build/services/media-review.js');
function page(name){let def;global.Page=v=>def=v;const file=require.resolve('../.test-build/'+(name==='pages/journal'?'journal/editor':name)+'/index.js');delete require.cache[file];require(file);const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return p;}
function windowFake(){global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:290,top:30,bottom:62}),getStorageSync:()=>'',setStorageSync(){},nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};}
function picker(){let def;global.Component=v=>def=v;const file=require.resolve('../.test-build/components/color-picker/index.js');delete require.cache[file];require(file);const p={data:structuredClone(def.data),events:[],setData(v){Object.assign(this.data,v);},triggerEvent(...v){this.events.push(v);}};for(const[k,v]of Object.entries(def))if(k.startsWith('_'))p[k]=structuredClone(v);for(const[k,v]of Object.entries(def.methods))p[k]=v.bind(p);require('./helpers/sheet-events-04109.cjs')(p,def.methods);return p;}
const tap=(key,value)=>({currentTarget:{dataset:{key,value}}});
test('HSV and RGB round trips preserve saturated colors and grayscale across the whole picker',()=>{
 for(const r of [0,1,63,128,254,255])for(const g of [0,1,63,128,254,255])for(const b of [0,1,63,128,254,255]){const hex=color.rgbColor(r,g,b),hsv=color.colorHsv(hex);assert.equal(color.hsvColor(hsv.h,hsv.s,hsv.v),hex);}
 assert.equal(color.hexColor('#AbC'),'#aabbcc');assert.equal(color.hexColor('url(x)'),'');assert.equal(color.hexColor('#fffffff'),'');
 const p=picker();p.projectHsv(218,0,0);p.hsv({currentTarget:{dataset:{key:'v'}},detail:{value:80}});assert.equal(p.data.h,218);p.hsv({currentTarget:{dataset:{key:'s'}},detail:{value:75}});assert.equal(p.data.draft,color.hsvColor(218,75,80));
 p.hex({detail:{value:'#abc'}});assert.equal(p.data.hexDraft,'#abc');assert.equal(p.data.draft,'#aabbcc');p.hex({detail:{value:'#abcd'}});p.apply();assert.equal(p.events.length,0);
});
test('a palette drag measures once, follows the newest touch and ignores a measurement after dismissal',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const p=picker();let measured,queries=0;p.createSelectorQuery=()=>({select:()=>({boundingClientRect(fn){measured=fn;return{exec(){queries++;}};}})});
 p.surfaceStart({touches:[{clientX:0,clientY:0}]});p.surface({touches:[{clientX:75,clientY:25}]});measured({left:0,top:0,width:100,height:100});assert.equal(queries,1);assert.equal(p.data.s,75);assert.equal(p.data.v,75);
 p.surface({touches:[{clientX:1000,clientY:-100}]});t.mock.timers.tick(32);assert.equal(p.data.s,100);assert.equal(p.data.v,100);assert.equal(queries,1);p.surfaceEnd();const before=p.data.draft;measured({left:0,top:0,width:2,height:2});assert.equal(p.data.draft,before);
});
test('palette cancellation is nondestructive; applying a custom photo or text color is one undoable edit and a stale target is rejected',t=>{
 t.mock.timers.enable({apis:['setTimeout']});windowFake();const p=registerPage(page('journal/editor'));p.onLoad();p._active=true;const d=model.makeJournal([{id:'photo',src:'wxfile://original',label:'Bird',sample:false,persisted:true}],'Journal');p.openDocument(d,true);p.data.selectedId=d.elements.find(e=>e.type==='photo').id;p.refresh();
 const before=JSON.stringify(p.data.doc);p.openPalette(tap('borderColor'));p.closePalette();assert.equal(JSON.stringify(p.data.doc),before);assert.equal(p._past.length,0);
 p.openPalette(tap('borderColor'));p.applyPalette({detail:{color:'#a527db'}});assert.equal(p.data.selected.borderColor,'#a527db');assert.equal(p._past.length,1);p.undo();assert.equal(JSON.stringify(p.data.doc),before);p.redo();assert.equal(p.data.selected.borderColor,'#a527db');
 p.openPalette(tap('borderColor'));p.data.selectedId=d.elements.find(e=>e.type==='text').id;p.refresh();const stale=JSON.stringify(p.data.doc);p.applyPalette({detail:{color:'#000000'}});assert.equal(JSON.stringify(p.data.doc),stale);
 p.openPalette(tap('color'));p.applyPalette({detail:{color:'#381fc2'}});assert.equal(p.data.selected.color,'#381fc2');assert.ok(model.validJournal(p.data.doc));
});
test('green frames have a contrasting selection outside their actual width, without changing exported photo appearance',()=>{
 const d=model.makeJournal([{id:'p',src:'wxfile://p',label:'Bird',sample:false,persisted:true}],'Journal'),e=d.elements.find(e=>e.type==='photo');e.borderWidth=8;e.borderColor='#285b49';const before=JSON.stringify(d),dark=journalSelection(e,d,.5);assert.equal(dark.selectionInk,'#ffffff');assert.match(dark.selectionStyle,/inset:-7px/);assert.equal(JSON.stringify(d),before);e.borderColor='#a8e7a4';assert.equal(journalSelection(e,d,.5).selectionInk,'#14251b');
});
test('audio pauses and resumes one player, seeks within real duration, and late callbacks never change a new owner',()=>{
 const players=[],states=[],errors=[];global.wx={createInnerAudioContext:()=>{const p={currentTime:2,duration:12,plays:0,pauses:0,destroyed:0,onEnded(fn){this.end=fn;},onError(fn){this.error=fn;},onTimeUpdate(fn){this.tick=fn;},onPlay(fn){this.started=fn;},onPause(fn){this.paused=fn;},play(){this.plays++;},pause(){this.pauses++;},seek(n){this.currentTime=n;},stop(){this.error();},destroy(){this.destroyed++;}};players.push(p);return p;}};
 const playback=new LocalAudioPlayback(()=>errors.push(1),s=>states.push(s));playback.toggle('one');playback.toggle('one');assert.equal(players.length,1);assert.equal(states.at(-1).playing,false);playback.toggle('one');assert.equal(players[0].plays,2);playback.seek(99);assert.equal(states.at(-1).current,12);playback.seek(-2);assert.equal(states.at(-1).current,0);
 playback.toggle('two');const count=states.length;players[0].tick();players[0].started();players[0].paused();players[0].error();assert.equal(states.length,count);assert.equal(errors.length,0);assert.equal(players[0].destroyed,1);playback.stop();assert.deepEqual(states.at(-1),{playing:false,current:0,duration:0,seekable:false});
});
test('review resizing uses half or two-thirds for media, retains its evidence and notes, and stops an in-flight scrub cleanly',()=>{
 windowFake();const p=page('pages/identify');p.data.view='review';p.data.assets=[{id:'mine',path:'wxfile://original'}];p.data.notes='Keep these notes';p.data.analysis={analysisId:'keep'};const before=JSON.stringify([p.data.assets,p.data.notes,p.data.analysis]);
 for(const[w,h,split,main]of [[390,700,false,390],[940,580,true,470],[1108,680,true,739],[1108,300,false,1108]]){global.wx.getWindowInfo=()=>({windowWidth:w,windowHeight:h+88,screenHeight:h+88,statusBarHeight:24});p.resizeMedia();assert.equal(p.data.mediaSplit,split);assert.equal(p.data.mediaMainWidth,main);assert.equal(JSON.stringify([p.data.assets,p.data.notes,p.data.analysis]),before);}
 p.data.reviewAudioDuration=12;p.data.reviewAudioCurrent=2;p.data.reviewAudioSeekable=true;p.previewAudioSeek({detail:{value:6}});assert.equal(p._audioSeeking,true);p._player={stop:()=>p.setData({reviewAudioCurrent:0,reviewAudioTime:'00:00'})};p.stopAudio();assert.equal(p._audioSeeking,false);assert.equal(p.data.reviewAudioCurrent,0);assert.equal(mediaReviewLayout(759,700).mediaSplit,false);
});
test('selection motion pauses for a real resize and resumes after its undoable edit finishes',t=>{
 t.mock.timers.enable({apis:['setTimeout']});windowFake();const p=registerPage(page('journal/editor'));p.onLoad();p._active=true;const d=model.makeJournal([{id:'p',src:'wxfile://original',label:'Bird',sample:false,persisted:true}],'Journal');p.openDocument(d,true);const id=d.elements.find(e=>e.type==='photo').id;
 p.dragStart({currentTarget:{dataset:{id,resize:'yes'}},touches:[{clientX:100,clientY:100}]});assert.equal(p.data.selectionPaused,true);p.dragMove({currentTarget:{dataset:{id}},touches:[{clientX:110,clientY:115}]});p.dragEnd();assert.equal(p.data.selectionPaused,false);assert.equal(p._past.length,1);p.undo();assert.equal(p.data.doc.elements.find(e=>e.id===id).w,d.elements.find(e=>e.id===id).w);
 p.openPalette(tap('borderColor'));assert.equal(p.data.colorOpen,true);const context=structuredClone(p._paletteContext);p.onResize();assert.equal(p.data.colorOpen,true);assert.deepEqual(p._paletteContext,context);p.onHide();assert.equal(p.data.colorOpen,false);assert.equal(p._paletteContext,null);
});
test('shared hub back closes a vote first, then saves the reply target before navigating; comparison retains its original choice event',()=>{
 windowFake();const calls=[],hub=page('field/hub');hub.data.body='Keep draft';hub.data.replyTarget={id:'parent',name:'Birdwatcher'};hub.storeReplyDraft=()=>calls.push(['save',hub.data.body,hub.data.replyTarget.id]);hub.closePoll=()=>{calls.push(['poll']);hub.data.pollOpen=false;};global.wx.navigateBack=o=>{calls.push(['back']);o?.fail?.();};global.wx.switchTab=o=>calls.push(['tab',o.url]);hub.data.pollOpen=true;hub.chromeBack();assert.deepEqual(calls,[['poll']]);hub.chromeBack();assert.deepEqual(calls.slice(1),[['save','Keep draft','parent'],['back'],['tab','/pages/community/index']]);
 const compare=page('field/compare');global.wx.getWindowInfo=()=>({windowWidth:940,windowHeight:666,screenHeight:666,statusBarHeight:24});compare.data.subject={src:'wxfile://my-photo',box:{x1:0,y1:0,x2:1,y2:1}};compare.data.ids=['duck','sparrow'];compare.data.candidates=['duck'];compare.resizeColumns();assert.equal(compare.data.compareSplit,true);const events=[];compare.getOpenerEventChannel=()=>({emit:(...e)=>events.push(e)});compare.choose({currentTarget:{dataset:{id:'not-in-candidates'}}});assert.deepEqual(events,[]);compare.choose({currentTarget:{dataset:{id:'duck'}}});assert.deepEqual(events,[['choose',{id:'duck'}]]);
});
