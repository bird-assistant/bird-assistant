const {test}=require('node:test');
const assert=require('node:assert/strict');
const {personalLayout,messageClock}=require('../.test-build/services/personal-layout.js');
const {pairedEvidence}=require('../.test-build/services/media-review.js');
const community=require('../.test-build/services/community.js');
const socialLocal=require('../.test-build/services/social-local.js');
const {postImage}=require('../.test-build/services/post-media.js');
function page(name){let def;global.Page=v=>def=v;const file=require.resolve('../.test-build/'+name+'/index.js');delete require.cache[file];require(file);const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);return p;}
const tap=data=>({currentTarget:{dataset:data}});
function fake(){const values=new Map();global.wx={getStorageSync:k=>values.get(k),setStorageSync:(k,v)=>values.set(k,structuredClone(v)),getWindowInfo:()=>({windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:294,top:30,bottom:62}),canIUse:()=>false,nextTick:f=>f(),showToast:()=>{},setNavigationBarTitle:()=>{}};return values;}
test('composer reordering retains stable media identities, camera metadata, writing choices and the selected full preview',()=>{
 fake();const p=page('pages/community'),a=postImage('wxfile://a','photo','First'),b=postImage('wxfile://b','photo','Second'),c=postImage('wxfile://c','journal','Journal');a.fileMetadata={width:4000,height:3000};b.manualCamera={iso:'ISO 800'};p.data.writingPhotoIds=[a.id,b.id];p.draftChanged=()=>{};
 p.data.view='compose';p._visible=true;p.setImages([a,b,c],a.id);p.moveAttachment(tap({id:b.id,delta:-1}));assert.deepEqual(p.data.attachments,[b,a,c]);assert.equal(p.data.composeMediaIndex,0);assert.equal(p.data.image,b.path);assert.equal(p.data.manualCamera.iso,'ISO 800');assert.deepEqual(p.data.writingPhotoIds,[a.id,b.id]);
 p.composeMediaChange({detail:{current:1}});assert.equal(p.data.activeAttachment,a.id);assert.equal(p.data.activeMetadata.width,4000);assert.equal(p.data.image,a.path);
 p.moveAttachment(tap({id:a.id,delta:1}));assert.deepEqual(p.data.attachments,[b,c,a]);assert.equal(p.data.composeMediaIndex,2);
 const before=JSON.stringify(p.data.attachments);for(const delta of [1,2,NaN])p.moveAttachment(tap({id:a.id,delta}));assert.equal(JSON.stringify(p.data.attachments),before);p.data.busy=true;p.moveAttachment(tap({id:a.id,delta:-1}));assert.equal(JSON.stringify(p.data.attachments),before);
 p.data.busy=false;let preview;global.wx.previewImage=o=>preview=o;p.previewAttachment(tap({id:c.id}));assert.deepEqual(preview.urls,[b.path,c.path,a.path]);assert.equal(preview.current,c.path);
});
test('profile, studio and conversations respond to available width and height without changing drafts or selection',()=>{
 fake();const profile=page('pages/profile'),studio=page('field/studio'),chat=page('field/social');chat.data.screen='chat';chat.data.active=true;chat.data.registered=true;chat.data.text='Unsaved conversation';chat.data.id='peer';studio.data.title='Unsaved profile';profile.data.galleryTab='favorites';
 for(const[w,h,split]of [[390,844,false],[940,666,true],[1108,776,true],[1108,327,false],[759,900,false]]){global.wx.getWindowInfo=()=>({windowWidth:w,windowHeight:h,screenHeight:h,statusBarHeight:24,safeArea:{bottom:h-24}});profile.resizeProfile();studio.resizeStudio();chat.resizeSocial();assert.equal(profile.data.personalSplit,split);assert.equal(studio.data.personalSplit,split);assert.equal(chat.data.threadSplit,split);assert.equal(profile.data.galleryTab,'favorites');assert.equal(studio.data.title,'Unsaved profile');assert.equal(chat.data.text,'Unsaved conversation');assert.equal(chat.data.id,'peer');assert.equal(chat.data.personalHeight,h-chat.data.socialHeaderHeight);}
 assert.equal(personalLayout(760,380).personalSplit,true);assert.equal(personalLayout(1108,379).personalSplit,false);assert.equal(personalLayout(1108,700).personalRailWidth,369);assert.equal(messageClock('2026-11-29T23:30:00Z'),'07:30');assert.equal(messageClock('bad'),'');
});
test('wide conversation switching saves and restores each account-owned draft and refuses storage failures or unsent attachments',()=>{
 const values=fake();community.setSession(true);const p=page('field/social');Object.assign(p.data,{self:'me',screen:'chat',id:'one',active:true,registered:true});p._visible=true;p.restoreDraft();p.data.text='Draft one';p._reference='retry-one';p.loadReminder=async()=>{};p.refresh=async()=>{};p.resizeSocial=()=>{};
 socialLocal.saveConversationPrefs('me','group','two',{draft:'Draft two',reference:'retry-two'});p.switchThread(tap({kind:'group',id:'two'}));assert.equal(p.data.screen,'group');assert.equal(p.data.text,'Draft two');assert.equal(p._reference,'retry-two');assert.equal(socialLocal.conversationPrefs('me','chat','one').draft,'Draft one');
 p.switchThread(tap({kind:'chat',id:'one'}));assert.equal(p.data.text,'Draft one');assert.equal(p._reference,'retry-one');const write=global.wx.setStorageSync;global.wx.setStorageSync=()=>{throw new Error('quota');};p.data.text='Keep newer draft';p.switchThread(tap({kind:'group',id:'two'}));assert.equal(p.data.id,'one');assert.equal(p.data.text,'Keep newer draft');assert.match(p.data.localError,/quota|保存|空间/);global.wx.setStorageSync=write;
 p.data.pendingCard={kind:'observation',id:'private'};p.switchThread(tap({kind:'group',id:'two'}));assert.equal(p.data.id,'one');assert.equal(p.data.pendingCard.id,'private');assert.match(p.data.localError,/附件/);community.setSession(false);assert.equal(p.saveDraft(),false);assert.equal(p.data.text,'Keep newer draft');assert.ok(values.size);
});
test('conversation history keeps the latest anchor only while following the bottom and measures the scroll owner',()=>{
 fake();const p=page('field/social');Object.assign(p.data,{threadView:true,messageViewportHeight:240,lines:[{id:'last'}]});p.messageScrolled({detail:{scrollTop:10,scrollHeight:700}});assert.equal(p.data.atLatest,false);p.messageScrolled({detail:{scrollTop:430,scrollHeight:700}});assert.equal(p.data.atLatest,true);p.latestMessages();assert.equal(p.data.chatScrollTarget,'');p._visible=true;p.latestMessages();assert.equal(p.data.chatScrollTarget,'chat-end');
 p._visible=true;global.wx.createSelectorQuery=()=>({in(){return this;},select(s){assert.equal(s,'.thread-messages');return this;},boundingClientRect(fn){fn({height:321});return this;},exec(){}});p.measureMessages();assert.equal(p.data.messageViewportHeight,321);p._visible=false;p.measureMessages();assert.equal(p.data.messageViewportHeight,321);
});
test('combined photo and audio preserve distinct candidate, confirmation, notes and metadata ownership',()=>{
 const photo={id:'photo',kind:'photo',path:'photo-path',name:'Photo',included:true,status:'analyzed',birdName:'鸳鸯',analysis:{state:'candidates',candidates:[{name:'鸳鸯'}]},notes:'photo note',fileMetadata:{iso:800}},audio={id:'audio',kind:'audio',path:'audio-path',name:'Audio',included:true,status:'analyzed',analysis:{state:'unknown',candidates:[]},notes:'audio note'},second={...photo,id:'second',path:'second-path',birdName:'树麻雀'};const assets=[photo,audio,second],before=JSON.stringify(assets);
 const paired=pairedEvidence(assets,'both','second','photo','audio');assert.equal(paired.pairedPhoto.id,'second');assert.equal(paired.pairedRows[0].confirmed,'树麻雀');assert.equal(paired.pairedRows[1].unknown,true);assert.equal(paired.pairedRows[1].confirmed,'');assert.equal(JSON.stringify(assets),before);assert.equal(pairedEvidence(assets,'audio','audio').pairedPhoto,null);assert.equal(pairedEvidence([photo,{...audio,included:false}],'both','photo').pairedAudio,null);
 fake();const p=page('pages/identify');Object.assign(p.data,{assets:structuredClone(assets),view:'review',importMode:'both',currentId:'photo',mediaKind:'photo',notes:'edited photo note',birdName:'鸳鸯'});p.retainReviewDraft();p.activateEvidence('audio');assert.equal(p.data.notes,'audio note');assert.equal(p.data.analysis.state,'unknown');assert.equal(p.data.pairedPhoto.id,'photo');p.data.notes='edited audio note';p.activateEvidence('photo');assert.equal(p.data.notes,'edited photo note');assert.equal(p.data.assets.find(a=>a.id==='audio').notes,'edited audio note');assert.equal(p.data.fileMetadata.iso,800);
});
test('reply actions require advertised support, use explicit idempotent verbs and ignore responses after an account change',async()=>{
 fake();community.setSession(true);let release;const requests=[];global.wx.login=o=>o.success({code:'fake'});global.wx.request=o=>{const path=new URL(o.url).pathname;if(path.endsWith('/auth/wechat'))return o.success({statusCode:200,data:{access_token:'test',expires_in:3600}});requests.push(o);release=data=>o.success({statusCode:200,data});};const p=page('field/hub');p.data.id='post';p.data.body='Keep reply draft';p.data.replyTarget={id:'r',name:'Bird'};p.data.record={id:'post',replies:[{id:'r',body:'Original',likes:0,liked:false}],features:{}};
 await p.replyReaction(tap({id:'r',kind:'like'}));assert.equal(requests.length,0);p.data.record.features={replyLikes:true,replyPinning:true};p.data.record.canPinReplies=true;let job=p.replyReaction(tap({id:'r',kind:'like'}));await new Promise(r=>setImmediate(r));assert.equal(requests[0].method,'PUT');release({id:'r',liked:true,likes:1});await job;assert.equal(p.data.record.replies[0].likes,1);assert.equal(p.data.replyBusyId,'');
 job=p.replyReaction(tap({id:'r',kind:'like'}));await new Promise(r=>setImmediate(r));assert.equal(requests[1].method,'DELETE');release({id:'r',liked:false,likes:0});await job;
 job=p.replyReaction(tap({id:'r',kind:'pin'}));await new Promise(r=>setImmediate(r));release({pinnedReply:{id:'r',body:'Original',pinned:true,likes:0}});await job;assert.equal(p.data.record.replies[0].pinned,true);assert.equal(p.data.record.pinnedReply.id,'r');
 const before=JSON.stringify(p.data.record);job=p.replyReaction(tap({id:'r',kind:'like'}));await new Promise(r=>setImmediate(r));community.setSession(false);release({id:'r',liked:true,likes:999});await job;assert.equal(JSON.stringify(p.data.record),before);assert.equal(p.data.body,'Keep reply draft');assert.equal(p.data.replyTarget.id,'r');
});

test('two independent reply likes complete in reverse order, one request per reply and pinned mirror stays current',async()=>{
  fake();community.setSession(true);
  const requests=[];
  global.wx.login=o=>o.success({code:'fake'});
  global.wx.request=o=>new URL(o.url).pathname.endsWith('/auth/wechat')
    ?o.success({statusCode:200,data:{access_token:'test',expires_in:3600}})
    :requests.push(o);
  const p=page('field/hub');
  p.data.id='post';
  const replies=['alpha','beta'].map(id=>({id,body:id,likes:0,liked:false}));
  p.data.record={id:'post',replies,pinnedReply:{...replies[1],pinned:true},features:{replyLikes:true}};
  const like=id=>p.replyReaction(tap({kind:'like',id})),tick=()=>new Promise(r=>setImmediate(r));
  const one=like('alpha');await tick();
  await like('alpha');
  const two=like('beta');await tick();
  assert.equal(requests.length,2);
  assert.equal(Object.keys(p.data.replyLikeBusy).length,2);
  requests[1].success({statusCode:200,data:{id:'beta',likes:2,liked:true}});await two;
  assert.equal(Object.keys(p.data.replyLikeBusy).length,1);
  assert.equal(p.data.record.pinnedReply.likes,2);
  requests[0].success({statusCode:200,data:{id:'alpha',likes:1,liked:true}});await one;
  assert.deepEqual(p.data.record.replies.map(r=>r.likes),[1,2]);
  assert.equal(p.data.record.pinnedReply.likes,2);
  assert.deepEqual(p.data.replyLikeBusy,{});
});
