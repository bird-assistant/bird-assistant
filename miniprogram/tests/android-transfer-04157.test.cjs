const {test}=require('node:test');
const assert=require('node:assert/strict');
const community=require('../.test-build/services/community.js');
const dialogs=require('../.test-build/services/app-dialogs.js');
const navigation=require('../.test-build/services/navigation.js');
let source;
global.Page=p=>source=p;
require('../.test-build/personal/transfer/index.js');
function setup(t){
 const page={...source,data:structuredClone(source.data),_visible:true,setData(v){Object.assign(this.data,v);}};
 const calls=[],copied=[],paths=[];
 global.wx={setClipboardData:({data})=>copied.push(data)};
 const state={rev:2,agree:true,purpose:'pair',session:'active'};
 t.mock.method(community,'sessionRevision',()=>state.rev);
 t.mock.method(community,'sessionState',()=>state.session);
 t.mock.method(navigation,'navigate',({url})=>paths.push(url));
 t.mock.method(dialogs,'showAppModal',async()=>({confirm:state.agree}));
 t.mock.method(community,'api',async(...args)=>{
  calls.push(args);
  if(state.wait)await state.wait;
  return {code:'ABCDEFGHJKLM',expires_in:600,purpose:state.purpose};
 });
 const issue=kind=>page.issue({currentTarget:{dataset:{kind}}});
 t.after(()=>page.onHide());
 return {page,state,calls,issue,copied,paths};
}
test('export opens offline and temporary/private grants require explicit consent and manual copy',async t=>{
 const {page,state,calls,issue,copied,paths}=setup(t);
 state.session='guest';page.file();assert.deepEqual(paths,['/field/backup/index?target=android']);
 state.session='active';state.agree=false;await issue('private');assert.equal(calls.length,0);
 state.agree=true;await issue('pair');assert.deepEqual(calls[0],['/api/v1/community/android/link','POST',{journals:true,privateData:false}]);
 assert.equal(page.data.code,'ABCD EFGH JKLM');assert.ok(page.data.seconds<=120);assert.equal(copied.length,0);
 page.copyCode();assert.deepEqual(copied,['ABCDEFGHJKLM']);
 await issue('private');assert.equal(calls[1][2].privateData,true);
 page._deadline=Date.now()-1;page.tick();assert.equal(page.data.code,'');
 await issue('pair');state.rev++;page.copyCode();assert.equal(page.data.code,'');assert.equal(copied.length,1);
});
test('independent credentials require a binding grant and legacy responses cannot be displayed',async t=>{
 const {page,state,calls,issue}=setup(t);
 state.purpose=undefined;await issue('pair');assert.equal(page.data.code,'');assert.match(page.data.status,/升级/);
 state.purpose='pair';await issue('bind');assert.equal(page.data.code,'');
 state.purpose='bind';await issue('bind');assert.equal(page.data.binding,true);
 assert.deepEqual(calls[2],['/api/v1/community/android/binding-code','POST']);
 await issue('revoke');assert.equal(page.data.code,'');assert.equal(calls[3][1],'DELETE');
});
test('a late reply cannot show after hide or a member change and repeated taps issue once',async t=>{
 const {page,state,calls,issue}=setup(t);
 let release;state.wait=new Promise(resolve=>release=resolve);
 const attempt=issue('private');await issue('bind');page.onHide();release();await attempt;
 assert.equal(calls.length,1);assert.equal(page.data.code,'');assert.equal(page.data.busy,false);
 page._visible=true;
 state.wait=new Promise(resolve=>release=resolve);
 const second=issue('pair');await Promise.resolve();state.rev++;release();await second;
 assert.equal(page.data.code,'');assert.equal(page.data.busy,false);
});
