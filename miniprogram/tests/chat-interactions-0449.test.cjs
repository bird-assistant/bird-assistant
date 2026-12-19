const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../.test-build/services/community.js');
const ui=require('../.test-build/field/services/chat-ui.js');
const local=require('../.test-build/services/social-local.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const tap=(id,extra={})=>({currentTarget:{dataset:{id,...extra}}});
const line=(id='msg_1')=>({id,sender:'peer',created:'2026-12-02T00:10:00Z',body:'A bird by the lake',nickname:'Bird friend'});
function page(t,storage=new Map()){
 t.mock.timers.enable({apis:['setTimeout','Date']});
 global.wx={canIUse:()=>false,getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),getWindowInfo:()=>({windowWidth:360,windowHeight:780,screenHeight:780,statusBarHeight:24,safeArea:{bottom:760}}),getMenuButtonBoundingClientRect:()=>({left:260,top:30,bottom:62}),setNavigationBarTitle(){},nextTick:f=>f(),hideKeyboard(){},showToast(){},setClipboardData(){}};
 api.setSession(true);let d;global.Page=v=>d=v;const file=require.resolve('../.test-build/field/social/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(d.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);p.onLoad({screen:'chat',id:'peer'});p._visible=true;p.data.self='me';p.data.registered=true;p.data.account={nickname:'Me',avatar:'owl'};p.data.member={profile:{nickname:'Bird friend'},canMessage:true};p.restoreDraft();p.data.chatFeatures={replies:true,reactions:true,thumbnails:true,typedForwards:true};p.data.lines=[line()];return {p,storage};
}
test('long press offers a quote, copy strips old wire envelopes, and cancelling a quote preserves typed words',async t=>{
 const {p}=page(t);let copied='';wx.setClipboardData=o=>copied=o.data;
 await p.openMessageMenu('msg_1','actions');assert.equal(p.data.messageMenuOpen,true);p.replyMessage();assert.deepEqual(p.data.replyTarget,{id:'msg_1',name:'Bird friend',excerpt:'A bird by the lake'});assert.equal(p.data.composerFocus,true);
 p.input({currentTarget:{dataset:{field:'text'}},detail:{value:'My answer'}});assert.equal(local.conversationPrefs('me','chat','peer').draft,'');p.saveDraft();assert.equal(local.conversationPrefs('me','chat','peer').reply.id,'msg_1');p.cancelReply();assert.equal(p.data.text,'My answer');assert.equal(p.data.replyTarget,null);
 p.data.lines=[{...line(),body:'[羽迹公开内容] '+JSON.stringify({id:'post_1',title:'Public post'})}];await p.openMessageMenu('msg_1','actions');p.copyMessage();assert.equal(copied,'Public post');assert.doesNotMatch(copied,/post_1|\{/);
});
test('a quick second tap opens the emoji picker and cancels card navigation; a single tap still opens the card',t=>{
 const {p}=page(t);p.data.lines=[{...line(),card:{kind:'journal',title:'A journal'}}];let opened=0;p.openCard=()=>opened++;
 p.cardTap(tap('msg_1'));t.mock.timers.tick(100);p.cardTap(tap('msg_1'));assert.equal(p.data.messageMenuMode,'emoji');assert.equal(p.data.messageMenuOpen,true);t.mock.timers.tick(300);assert.equal(opened,0);
 p.closeMessageMenu();p.cardTap(tap('msg_1'));t.mock.timers.tick(281);assert.equal(opened,1);
 p.data.chatFeatures.reactions=false;p.cardTap(tap('msg_1'));assert.equal(opened,2);assert.equal(p.data.messageMenuOpen,false);
});
test('quotes persist by account and thread; unsupported servers retain the draft and require cancelling its quote',async t=>{
 const {p,storage}=page(t);p.data.replyTarget={id:'msg_1',name:'Bird friend',excerpt:'Original'};p.data.text='Quoted draft';p.saveDraft();assert.equal(local.conversationPrefs('me','group','peer').reply,undefined);assert.equal(local.conversationPrefs('other','chat','peer').reply,undefined);
 const saved=structuredClone(storage);p.data.text='';p.data.replyTarget=null;p._draftThread='';p.restoreDraft();assert.equal(p.data.replyTarget.id,'msg_1');assert.equal(p.data.text,'Quoted draft');assert.deepEqual(storage,saved);
 let calls=0;t.mock.method(api,'api',async()=>{calls++;return {};});p.data.chatFeatures.replies=false;await p.send();assert.equal(calls,0);assert.equal(p.data.text,'Quoted draft');assert.match(p.data.error,/取消引用/);
 p.cancelReply();assert.equal(p.data.text,'Quoted draft');
});
test('reply sends reuse the same idempotency reference after failure and retain newer typing and quote changes',async t=>{
 const {p}=page(t);p.refresh=async()=>{};p.latestMessages=()=>{};const requests=[];let release,fail=true;
 t.mock.method(api,'api',async(_path,method,body)=>{if(method==='POST'){requests.push(structuredClone(body));if(fail)throw Error('offline');return new Promise(resolve=>release=resolve);}return {};});
 p.data.replyTarget={id:'msg_1',name:'Bird friend',excerpt:'Original'};p.data.text='First reply';await p.send();assert.equal(requests[0].replyTo,'msg_1');assert.equal(p.data.text,'First reply');assert.equal(p.data.replyTarget.id,'msg_1');
 fail=false;const sending=p.send();await tick();assert.equal(requests[1].reference,requests[0].reference);p.input({currentTarget:{dataset:{field:'text'}},detail:{value:'Newer words'}});p.data.replyTarget={id:'msg_2',name:'Other reply',excerpt:'Different'};release({id:'sent'});await sending;
 assert.equal(p.data.text,'Newer words');assert.equal(p.data.replyTarget.id,'msg_2');assert.equal(local.conversationPrefs('me','chat','peer').draft,'Newer words');
});
test('a late poll cannot erase a newer reaction and a later poll can incorporate other members',async t=>{
 const {p}=page(t);p.data.lines=[{...line(),sender:'me'}];let history,first=true;const calls=[];
 t.mock.method(api,'api',async(path,method,body)=>{calls.push({path,method,body});if(path.includes('/members/'))return {profile:{nickname:'Bird friend'}};if(path.endsWith('/reaction'))return {reactions:[{emoji:'bird',count:1,mine:true}]};if(path.includes('/messages/')){if(first)return new Promise(resolve=>history=resolve);return {items:[{...line(),sender:'me',reactions:[{emoji:'bird',count:2,mine:true}]}],features:{messageReactions:1,messageReplies:1}};}return {};});
 const poll=p.refresh();await tick();await p.reactMessage(tap('msg_1',{emoji:'bird'}));history({items:[{...line(),sender:'me',reactions:[]}],features:{messageReactions:1,messageReplies:1}});await poll;assert.equal(p.data.lines[0].reactions[0].count,1);
 first=false;await p.refresh();assert.equal(p.data.lines[0].reactions[0].count,2);await p.reactMessage(tap('msg_1',{emoji:'bird'}));assert.equal(calls.filter(c=>c.path.endsWith('/reaction')).at(-1).method,'DELETE');
});
test('account or thread changes ignore a late reaction acknowledgement and release pending menu work',async t=>{
 const {p}=page(t);let resolve;t.mock.method(api,'api',()=>new Promise(r=>resolve=r));const pending=p.reactMessage(tap('msg_1',{emoji:'love'}));await tick();p.stop();p.data.self='other';p.data.lines=[line('different')];resolve({reactions:[{emoji:'love',count:1,mine:true}]});await pending;assert.equal(p.data.lines[0].id,'different');assert.equal(p.data.reactionBusy,'');assert.equal(p.data.messageMenuOpen,false);
});
test('square previews use at most two requests concurrently, retain only the latest twelve cards and release on hide',async t=>{
 const {p}=page(t);p.data.lines=Array.from({length:16},(_,i)=>({...line('msg_'+i),card:{kind:'journal',title:'Book '+i,hasPhoto:true}}));let active=0,peak=0;const requested=[],released=[];
 t.mock.method(api,'chatThumbnail',async id=>{active++;peak=Math.max(peak,active);requested.push(id);await tick();active--;return {path:'/user/'+id+'.jpg',release:()=>released.push(id)};});await p.refreshThumbnails();assert.equal(peak,2);assert.equal(requested.length,12);assert.equal(requested.includes('msg_0'),false);assert.equal(Object.keys(p.data.cardThumbnails).length,12);p.stop();assert.equal(released.length,12);assert.deepEqual(p.data.cardThumbnails,{});
});
test('a preview completing after hiding is immediately released and failed previews do not poll repeatedly',async t=>{
 const {p}=page(t);p.data.lines=[{...line(),card:{kind:'journal',title:'Book',hasPhoto:true}}];let release,requests=0,deleted=0;t.mock.method(api,'chatThumbnail',()=>{requests++;return new Promise(resolve=>release=resolve);});const pending=p.refreshThumbnails();p.stop();release({path:'/tmp/late.jpg',release:()=>deleted++});await pending;assert.equal(deleted,1);assert.deepEqual(p.data.cardThumbnails,{});
 p._visible=true;t.mock.method(api,'chatThumbnail',async()=>{requests++;throw Error('missing');});await p.refreshThumbnails();await p.refreshThumbnails();assert.equal(requests,2);assert.equal(p.data.thumbnailErrors.msg_1,true);
});
test('typed forwards submit a card ID instead of body JSON; unsupported discovery forwarding stays reviewable',async t=>{
 const {p}=page(t);p.data.screen='forward';p.data.forwardShare={kind:'publication',id:'post_1',title:'A discovery'};p.data.forwardTarget={kind:'chat',id:'peer',name:'Bird friend'};p.data.forwardTyped=true;const sent=[];
 t.mock.method(api,'api',async(path,method,body)=>{if(method==='POST'){sent.push(body);return {id:'sent'};}return {id:'post_1',channel:'map',visibility:'public'};});await p.sendForward();assert.deepEqual(sent[0].card,{kind:'publication',id:'post_1'});assert.equal(sent[0].body,'[公开内容]');assert.doesNotMatch(sent[0].body,/\{/);
 p.data.forwardTarget={kind:'chat',id:'peer',name:'Bird friend'};p.data.forwardTyped=false;await p.sendForward();assert.equal(sent.length,1);assert.equal(p.data.forwardShare.id,'post_1');assert.match(p.data.error,/暂不支持转发发现卡片/);
});
test('message menus remain inside narrow, phone and unfolded windows; malformed reaction counts stay hidden',()=>{
 for(const width of [280,320,360,690,1060])for(const height of [280,480,800])for(const top of [70,140,height-45])for(const own of [false,true])for(const emoji of [false,true]){const p=ui.messagePopover({left:20,right:width-20,top,bottom:top+38},width,height,68,own,emoji);assert.ok(p.left>=12&&p.left+p.width<=width-12);assert.ok(p.top>=76&&p.top+(emoji?96:154)<=height-12);}
 assert.deepEqual(ui.reactionRows([{emoji:'custom',count:1,mine:true},{emoji:'bird',count:-2,mine:false},{emoji:'bird',count:NaN,mine:false}]),[]);assert.equal(ui.forwardLabel({kind:'publication',contentType:'discovery'}),'发现');assert.equal(ui.forwardLabel({kind:'publication',contentType:'journal'}),'手帐');
});
