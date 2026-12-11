const {test,afterEach}=require('node:test'),assert=require('node:assert/strict');
const H=require('./helpers/originals.cjs'),{registerPage}=require('./helpers/page-lifecycle.cjs');
const model=H.build('services/journal-model'),ai=H.build('services/journal-ai'),history=H.build('services/writing-history');
const tap=id=>({currentTarget:{dataset:{id}}});
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
afterEach(()=>ai.installJournalAiTransport(null));
function page(route='pages/identify/index'){
 H.setup();wx.nextTick=f=>f();wx.pageScrollTo=()=>{};wx.getWindowInfo=()=>({windowWidth:365,windowHeight:814,screenHeight:814,statusBarHeight:24});
 let d;global.Page=v=>d=v;const f=require.resolve('../.test-build/'+route+'.js');delete require.cache[f];require(f);
 const p={data:structuredClone(d.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
 for(const[k,v]of Object.entries(d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 p._active=true;p._visible=true;return registerPage(p);
}
function photo(p,id){const a={id,path:id+'.jpg',kind:'photo',name:id+'.jpg',source:'album',sample:false,selected:true,included:true,birdName:'',notes:'',observedDate:'',observedTime:'',placeName:''};p.data.assets.push(a);p.data.view='review';p.activateEvidence(id);return a;}
function loaded(a,width,height){return {currentTarget:{dataset:{id:a.id,path:a.path}},detail:{width,height}};}
function audioFactory(){const players=[];wx.createInnerAudioContext=()=>{const callbacks={},p={duration:12,currentTime:0,src:'',onPlay:f=>callbacks.play=f,onPause:f=>callbacks.pause=f,onEnded:f=>callbacks.end=f,onError:f=>callbacks.error=f,onCanplay:f=>callbacks.ready=f,onTimeUpdate:f=>callbacks.tick=f,play(){callbacks.play?.();},pause(){callbacks.pause?.();},stop(){},destroy(){},seek(n){this.currentTime=n;},callbacks};players.push(p);return p;};return players;}
function audio(p,id,duration){const a={id,path:id+'.wav',kind:'audio',name:id+'.wav',source:'album',sample:false,selected:true,included:true,duration,birdName:'',notes:''};p.data.assets.push(a);return a;}
function journal(p,name='本机原稿'){const d=model.makeJournal([],name,'3:4','minimal');p.openDocument(d,false);return p.data.doc;}
function record(doc,id='retained-record',feature='journal'){
 const input={version:1,requestId:id,prompt:JSON.stringify({instructions:'仅整理给定的观察，不补写事实。'}),purpose:'观察正文',maxChars:120,images:[]};
 const suggestion={version:1,requestId:id,title:'已有观察',body:'原有观察仍需进一步核对。',design:{style:'minimal',variant:1}};
 history.rememberWriting(feature,doc.id,input,suggestion);return {input,suggestion};
}

test('a delayed photo load cannot assign the previous file dimensions to the newly selected original',()=>{
 const p=page(),a=photo(p,'landscape'),b=photo(p,'portrait');p.reviewImageLoaded(loaded(a,1600,400));
 assert.equal(p.data.currentId,b.id);assert.equal(p.data.reviewImageReady,false);assert.equal(p._reviewPhotoSize,null);assert.equal(b.resolution,undefined);
});
test('a load queued before hiding cannot update the hidden photo plane',()=>{
 const p=page(),a=photo(p,'hidden');p._visible=false;p.reviewImageLoaded(loaded(a,800,400));assert.equal(p.data.reviewImageReady,false);assert.equal(p._reviewPhotoSize,null);
});
test('the current photo still gains its actual natural dimensions and resolution',()=>{
 const p=page(),a=photo(p,'current');p.reviewImageLoaded(loaded(a,600,1000));assert.equal(p.data.reviewImageReady,true);assert.deepEqual(p._reviewPhotoSize,{width:600,height:1000});assert.equal(a.resolution,'600 × 1000 px');assert.equal(p.data.previewHeight,p.data.reviewPhotoWidth*1000/600);
});
test('a failed current photo exposes retry without destroying its analysis or accepting a stale failure',()=>{
 const p=page(),a=photo(p,'unavailable');p.data.analysis={analysisId:'keep-result',subjects:[]};p.reviewImageFailed(loaded(a,0,0));assert.equal(p.data.reviewImageFailed,true);assert.equal(p.data.reviewImageReady,false);assert.equal(p.data.analysis.analysisId,'keep-result');p.retryReviewImage();assert.equal(p.data.reviewImageFailed,false);const b=photo(p,'other');p.reviewImageFailed(loaded(a,0,0));assert.equal(p.data.currentId,b.id);assert.equal(p.data.reviewImageFailed,false);
});
for(const finish of ['stop','ended'])test('known audio duration survives '+finish+' and the elapsed position resets honestly',()=>{
 const p=page(),a=audio(p,'song',12),players=audioFactory();p.activateEvidence(a.id);p.preview();players[0].currentTime=3;players[0].callbacks.tick();
 assert.equal(p.data.reviewAudioCurrent,3);if(finish==='stop')p.stopAudio();else players[0].callbacks.end();
 assert.equal(p.data.reviewAudioCurrent,0);assert.equal(p.data.reviewAudioDuration,12);assert.equal(p.data.reviewAudioLength,'00:12');assert.equal(p.data.reviewAudioPlaying,false);
});
test('removing a paired recording selects the remaining recording with its own duration before playback',()=>{
 const p=page(),a=audio(p,'twelve',12),b=audio(p,'twenty-seven',27);photo(p,'with-audio');p.data.importMode='both';p.data.pairedAudioId=a.id;p.projectCombined();assert.equal(p.data.reviewAudioDuration,12);
 p.removeEvidence(tap(a.id));assert.equal(p.data.pairedAudio.id,b.id);assert.equal(p.data.reviewAudioDuration,27);assert.equal(p.data.reviewAudioCurrent,0);assert.equal(p.data.reviewAudioLength,'00:27');
});
test('an old scrub completion cannot seek the newly selected recording',()=>{
 const p=page(),a=audio(p,'first',12),b=audio(p,'second',12),players=audioFactory();p.activateEvidence(a.id);p.preview();p.previewAudioSeek({...tap(a.id),detail:{value:6}});p.activateEvidence(b.id);p.preview();p.seekAudio({...tap(a.id),detail:{value:8}});assert.equal(players[1].currentTime,0);assert.equal(p.data.reviewAudioCurrent,0);
});
test('an old scrub cancellation cannot reset a different recording or cancel its new drag',()=>{
 const p=page(),a=audio(p,'old-cancel',12),b=audio(p,'new-cancel',12),players=audioFactory();p.activateEvidence(a.id);p.previewReviewAudio(tap(a.id));p.previewAudioSeek({...tap(a.id),detail:{value:6}});p.activateEvidence(b.id);p.previewReviewAudio(tap(b.id));players[1].currentTime=3;players[1].callbacks.tick();p.cancelAudioSeek(tap(a.id));assert.equal(p.data.reviewAudioCurrent,3);p.previewAudioSeek({...tap(b.id),detail:{value:7}});p.cancelAudioSeek(tap(a.id));assert.equal(p._audioSeeking,true);assert.equal(p.data.reviewAudioCurrent,7);p.cancelAudioSeek(tap(b.id));assert.equal(p.data.reviewAudioCurrent,3);
});
for(const action of ['play','stop'])test('a queued old-audio '+action+' tap cannot interrupt the current recording',()=>{
 const p=page(),a=audio(p,'old-tap',12),b=audio(p,'new-tap',12),players=audioFactory();p.activateEvidence(a.id);p.previewReviewAudio(tap(a.id));p.activateEvidence(b.id);p.previewReviewAudio(tap(b.id));players[1].currentTime=3;players[1].callbacks.tick();if(action==='play')p.previewReviewAudio(tap(a.id));else p.stopAudio(tap(a.id));assert.equal(p.data.reviewAudioPlaying,true);assert.equal(p.data.reviewAudioCurrent,3);assert.equal(players[1].currentTime,3);
});
test('opening another journal closes the previous journal history overlay and clears its cached rows',()=>{
 const p=page('journal/editor/index'),d=journal(p);record(d);p.openAi();p.openAiHistory();assert.equal(p.data.aiHistoryOpen,true);journal(p,'另一份原稿');assert.equal(p.data.aiHistoryOpen,false);assert.deepEqual(p.data.aiHistory,[]);
});
test('a deleted journal history row cannot be restored from the stale rendered list',()=>{
 const p=page('journal/editor/index'),d=journal(p);record(d);p.openAi();p.openAiHistory();history.deleteWritingRecord('journal',d.id,'retained-record');p.restoreAiHistory(tap('retained-record'));assert.equal(p.data.aiSuggestion,null);
});
test('an invalid history tap cannot authorize an older suggestion after the account changes',()=>{
 const p=page('journal/editor/index');journal(p);p.openAi();const before=p._aiSessionRevision;H.community.setSession(false);p.restoreAiHistory(tap('no-longer-present'));assert.equal(p._aiSessionRevision,before);
});
test('current journal history restores only a preview and sends no new generation',()=>{
 const p=page('journal/editor/index'),d=journal(p),saved=record(d);let calls=0;ai.installJournalAiTransport({generate(){calls++;assert.fail('history is not generation');}});p.openAi();p.openAiHistory();const before=model.journalFingerprint(p.data.doc);p.restoreAiHistory(tap(saved.suggestion.requestId));assert.equal(p.data.aiSuggestion.body,saved.suggestion.body);assert.equal(p.data.aiHistoryOpen,false);assert.equal(model.journalFingerprint(p.data.doc),before);assert.equal(calls,0);
});
test('a generation tap arriving after the forum writer closes sends no request',async()=>{
 const p=page('pages/community/index');p.data.view='compose';p.data.body='保留的原文';let calls=0;ai.installJournalAiTransport({generate(input){calls++;return {result:Promise.resolve({version:1,requestId:input.requestId,title:'候选',body:'整理后的文字',design:{style:'minimal',variant:1}}),cancel(){}};}});p.openWriting();p.closeWriting();await p.prepareWriting();assert.equal(calls,0);assert.equal(p.data.body,'保留的原文');
});
test('a forum reply from the previous account cannot become an applicable preview',async()=>{
 const p=page('pages/community/index');p.data.view='compose';p.data.body='保留的原文';let finish;ai.installJournalAiTransport({generate(input){return {result:new Promise(r=>finish=()=>r({version:1,requestId:input.requestId,title:'旧账号结果',body:'旧账号的建议',design:{style:'minimal',variant:1}})),cancel(){}};}});p.openWriting();const pending=p.prepareWriting();await flush();assert.ok(finish);H.community.setSession(false);finish();await pending;assert.equal(p.data.writingSuggestion,null);assert.equal(p.data.body,'保留的原文');
});
test('forum history rechecks the current durable draft instead of trusting a deleted rendered row',()=>{
 const p=page('pages/community/index');p.data.view='compose';p.data.body='原文';p.openWriting();record({id:p.data.draftId},'forum-record','forum');p.openWritingHistory();assert.equal(p.data.writingHistory.length,1);history.deleteWritingRecord('forum',p.data.draftId,'forum-record');p.restoreWritingHistory(tap('forum-record'));assert.equal(p.data.writingSuggestion,null);assert.equal(p.data.body,'原文');
});
test('a cached forum history row cannot be restored into a different draft or session',()=>{
 const p=page('pages/community/index');p.data.view='compose';p.data.body='原文';p.openWriting();record({id:p.data.draftId},'old-forum-record','forum');p.openWritingHistory();p.data.draftId='different-draft';p.restoreWritingHistory(tap('old-forum-record'));assert.equal(p.data.writingSuggestion,null);H.community.setSession(false);p.restoreWritingHistory(tap('old-forum-record'));assert.equal(p.data.writingSuggestion,null);assert.equal(p.data.body,'原文');
});
test('current forum history remains a reusable preview without starting a generation',()=>{
 const p=page('pages/community/index');p.data.view='compose';p.data.body='原文';p.openWriting();const saved=record({id:p.data.draftId},'current-forum-record','forum');p.openWritingHistory();p.restoreWritingHistory(tap(saved.suggestion.requestId));assert.equal(p.data.writingSuggestion.body,saved.suggestion.body);assert.equal(p.data.body,'原文');p.applyWriting();assert.equal(p.data.body,saved.suggestion.body);
});
test('audio scrubbing becomes available only when native metadata is ready and ends cleanly during a drag',()=>{
 const p=page(),a=audio(p,'metadata',12),players=audioFactory();p.activateEvidence(a.id);assert.equal(p.data.reviewAudioDuration,12);assert.equal(p.data.reviewAudioSeekable,false);p.previewReviewAudio();assert.equal(p.data.reviewAudioSeekable,true);p.previewAudioSeek({...tap(a.id),detail:{value:7}});assert.equal(p._audioSeeking,true);players[0].callbacks.end();assert.equal(p._audioSeeking,false);assert.equal(p.data.reviewAudioPlaying,false);assert.equal(p.data.reviewAudioSeekable,false);assert.equal(p.data.reviewAudioCurrent,0);assert.equal(p.data.reviewAudioDuration,12);
});
test('a replacement path under the same photo id cannot receive dimensions from the removed path',()=>{
 const p=page(),a=photo(p,'replaced'),stale=loaded(a,1,1000);a.path='replacement.jpg';p.data.imagePath=a.path;p.reviewImageLoaded(stale);assert.equal(p.data.reviewImageReady,false);assert.equal(a.resolution,undefined);p.reviewImageLoaded(loaded(a,800,400));assert.equal(p.data.reviewImageReady,true);
});
test('an audio play tap queued before hiding cannot restart playback on the hidden page',()=>{
 const p=page(),a=audio(p,'background',12),players=audioFactory();p.activateEvidence(a.id);p._visible=false;p.previewReviewAudio();p.preview();assert.equal(players.length,0);assert.equal(p.data.reviewAudioPlaying,false);
});
