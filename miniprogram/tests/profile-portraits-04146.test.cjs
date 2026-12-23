const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {build,environment,host,tap}=require('./helpers/received-books.cjs');
const portrait=(value,source='picker')=>({currentTarget:{dataset:{value,source}}});
function editor(enabled=true){
  environment();
  const c=build('services/community');
  c.setSession(true);
  const p=host('field/social');
  const account={nickname:'湖边',avatar:'owl',birdNumber:'Lake7',bio:'清晨的湖边',dm:'friends',bookmarks:'private'};
  p._visible=true;p._sessionSeen=c.sessionRevision();
  Object.assign(p.data,{active:true,ready:true,account,self:'a',registered:true,birdAvatarsEnabled:enabled});
  p.edit();
  return {p,c,account};
}

test('Each bird is a distinct packaged JPEG across local defaults, chat and member cards',()=>{
  environment();
  const {profilePortraits,birdPortraits,classicPortraits,portraitPath}=build('services/profile-portraits');
  const {profileAvatar}=build('services/profile-initials');
  assert.equal(new Set(profilePortraits.map(x=>x.id)).size,22);
  assert.deepEqual(classicPortraits.map(x=>x.id),['owl','finch','leaf','mountain','water','letter']);
  const p=host('pages/profile'),assets=new Set();
  let total=0;
  for(const {id} of profilePortraits){
    const path=portraitPath(id);
    p.chooseDefault(tap('id',id));
    assert.equal(p.data.draftAvatar,path);
    assert.equal(p.data.avatarPersisted,true);
    const av=profileAvatar(id,'湖边观鸟');
    assert.deepEqual(av,profileAvatar(path,'湖边观鸟'));
    if(id==='letter'){assert.equal(av.letters,true);assert.equal(av.initials,'湖边');continue;}
    assert.equal(av.path,path);
    const bytes=readFileSync(join(__dirname,'../miniprogram',path));
    if(birdPortraits.some(b=>b.id===id)){
      assert.equal(path,'/assets/avatars/'+id+'.jpg');
      assert.equal(bytes.readUInt16BE(0),0xffd8);
      total+=bytes.length;assets.add(bytes.toString('base64'));
    }else assert.equal(path,'/assets/avatars/'+id+'.png');
  }
  assert.equal(assets.size,16);
  assert.ok(total<=80*1024);
  assert.equal(profileAvatar('wxfile://saved/profile.jpg','Lake').path,'wxfile://saved/profile.jpg');
  assert.equal(profileAvatar('','Lake').initials,'L');
});

test('Only a failure of the current avatar falls back to initials',()=>{
  environment();
  const v=host('components/profile-avatar',true);
  v.setData(build('services/profile-initials').profileAvatar('bird-whiteeye','湖边'));
  v.imageFailed(tap('path','/assets/avatars/owl.png'));
  assert.equal(v.data.letters,false);
  v.imageFailed(tap('path',v.data.path));
  assert.equal(v.data.letters,true);assert.equal(v.data.initials,'湖边');
});

test('All 22 choices stay in the draft and current shortcut until saved or cancelled',()=>{
  const {p,account}=editor();
  let hidden=0;wx.hideKeyboard=()=>hidden++;
  for(const {id} of build('services/profile-portraits').profilePortraits){
    p.openPortraits();p.openPortraits();assert.equal(p.data.portraitsOpen,true);
    p.choosePortrait(portrait(id));
    assert.equal(p.data.portraitsOpen,false);assert.equal(p.data.form.avatar,id);
    assert.equal(account.avatar,'owl');
    const quick=p.data.quickPortraits.map(x=>x.id);
    assert.equal(new Set(quick).size,5);assert.ok(quick.includes(id));
    p.choosePortrait(portrait('bird-hoopoe'));
    assert.equal(p.data.form.avatar,id);
  }
  assert.equal(hidden,22);
  p.choosePortrait(portrait('bird-whiteeye','quick'));
  assert.equal(p.data.form.avatar,'bird-whiteeye');
  p.cancel();p.edit();assert.equal(p.data.form.avatar,'owl');
});

test('Back, swipe, stale taps and session changes cannot commit a different picture',()=>{
  const {p,c}=editor();
  p.openPortraits();p.choosePortrait(portrait('bird-whiteeye','quick'));p.choosePortrait(portrait('other'));
  assert.equal(p.data.portraitsOpen,true);
  p.back();assert.equal(p.data.editing,true);assert.equal(p.data.portraitsOpen,false);
  p.openPortraits();
  const drag=y=>({...tap('dismiss','closePortraits'),touches:[{clientX:30,clientY:y}]});
  p.sheetDragStart(drag(1));p.sheetDragMove(drag(86));assert.match(p.data.sheetDragStyle,/85px/);
  p.sheetDragEnd();assert.equal(p.data.portraitsOpen,false);assert.equal(p.data.sheetDragStyle,'');
  p._visible=false;p.choosePortrait(portrait('bird-owlet','quick'));
  p._visible=true;p.data.working=true;p.choosePortrait(portrait('bird-owlet','quick'));
  p.data.working=false;c.setSession(true);p.openPortraits();p.choosePortrait(portrait('bird-owlet','quick'));
  assert.equal(p.data.portraitsOpen,false);assert.equal(p.data.form.avatar,'owl');
});

test('Only birds-v1 enables writes, even when a preview is open during a capability change',async t=>{
  const {p,account}=editor(false);
  let avatarSet='unknown';
  t.mock.method(build('services/birder-identity'),'readIdentity',async()=>({id:'a',profile:account,avatarSet}));
  p.resizeSocial=p.restoreDraft=p.refresh=()=>{};p._openEdit=true;
  await p.start();assert.equal(p.data.birdAvatarsEnabled,false);
  p.choosePortrait(portrait('bird-owlet','quick'));assert.equal(p.data.portraitSample,'bird-owlet');
  avatarSet='birds-v1';await p.start();assert.equal(p.data.birdAvatarsEnabled,true);
  assert.equal(p.data.portraitSample,'');assert.equal(p.data.form.avatar,'owl');
  p.choosePortrait(portrait('bird-owlet','quick'));assert.equal(p.data.form.avatar,'bird-owlet');
  avatarSet=undefined;await p.start();await p.save();assert.match(p.data.error,/暂不支持/);
});

test('A legacy service receives only a supported avatar alongside unrelated profile changes',async t=>{
  const {p,c}=editor(false);
  const sent=[],notices=[];
  t.mock.method(c,'api',async (url,method,body)=>sent.push({url,method,body}));
  p.start=async()=>{};wx.showToast=o=>notices.push(o.title);
  p.openPortraits();p.choosePortrait(portrait('leaf'));
  p.data.form.bio='湖畔';
  p.openPortraits();p.choosePortrait(portrait('bird-mandarin'));
  assert.equal(p.data.portraitSample,'bird-mandarin');assert.equal(p.data.form.avatar,'leaf');
  await p.save();
  assert.equal(sent.length,1);assert.equal(sent[0].url,c.community+'/account');assert.equal(sent[0].method,'PUT');
  assert.equal(sent[0].body.avatar,'leaf');assert.equal(sent[0].body.bio,'湖畔');
  assert.ok(!('birdNumber' in sent[0].body));assert.match(notices[0],/预览头像未保存/);
});

test('Save is blocked behind the picker, preserves the draft on failure and rejects duplicate submits',async t=>{
  const {p,c}=editor();
  const sent=[];
  t.mock.method(c,'api',async (_url,_method,body)=>{sent.push(body);if(sent.length===1)throw Error('稍后重试');});
  p.start=async()=>{};
  p.openPortraits();await p.save();assert.equal(sent.length,0);
  p.choosePortrait(portrait('bird-barnowl'));await p.save();
  assert.equal(p.data.editing,true);assert.equal(p.data.form.avatar,'bird-barnowl');assert.match(p.data.error,/稍后重试/);
  await Promise.all([p.save(),p.save()]);assert.equal(sent.length,2);
  assert.equal(sent[1].avatar,'bird-barnowl');assert.equal(p.data.editing,false);assert.equal(p.data.working,false);
});
