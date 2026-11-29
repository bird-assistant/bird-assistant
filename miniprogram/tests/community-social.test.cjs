const {test} = require('node:test');
const assert = require('node:assert/strict');

function openPage(screen, id, dispatch) {
  let config;
  const urls = [];
  const storage = new Map();
  global.Page = options => { config = options; };
  global.wx = {
    getStorageSync: key => storage.get(key), setStorageSync: (key, value) => storage.set(key, value),
    setNavigationBarTitle() {}, navigateTo: options => urls.push(options.url),
    showModal: options => options.success({confirm:true}),
    login: options => options.success({code:'test-code'}),
    request(options) {
      const path = new URL(options.url).pathname;
      if(path.endsWith('/auth/wechat')) return options.success({statusCode:200, data:{access_token:'test', expires_in:3600}});
      const reply = dispatch(path.replace('/api/v1/community',''),options);
      options.success({statusCode:reply.status || 200, data:reply.data});
    }
  };
  const pagePath = require.resolve('../.test-build/field/social/index.js');
  delete require.cache[pagePath];
  require(pagePath);
  const instance = {...config, data: structuredClone(config.data), setData(values){Object.assign(this.data,values);}};
  instance.onLoad({screen,id});instance.onShow();
  return {instance,urls};
}

test('community registration preserves the requested friends page and logout clears private results',async()=>{
  let profile=null;
  const {instance,urls}=openPage('friends','',(path,options)=>{
    if(path==='/account'){
      if(options.method==='PUT')profile={...options.data,id:'mine'};
      return {data:{id:'mine',profile}};
    }
    if(path==='/friends')return {data:{items:[{id:'peer',nickname:'蓝鹊',relationship:'incoming'}]}};
    throw new Error(path);
  });
  try{
    assert.equal(instance.data.active,false);
    await instance.login();assert.equal(instance.data.registered,false);
    instance.setData({form:{...instance.data.form,nickname:'山雀',handle:'tit_22'}});
    await instance.save();assert.equal(instance.data.screen,'friends');
    assert.equal(instance.data.incoming[0].nickname,'蓝鹊');
    instance.go({currentTarget:{dataset:{screen:'member',id:'peer'}}});
    assert.match(urls[0],/field\/social\/index\?screen=member&id=peer$/);
    await instance.logout();assert.equal(instance.data.active,false);assert.equal(instance.data.incoming.length,0);
    const service=require('../.test-build/services/community.js');
    await assert.rejects(service.api(service.community+'/inbox'),/重新登录/);
  } finally {instance.onUnload();}
});

test('a failed message retains its draft and reuses the same request identifier on retry',async()=>{
  const references=[];
  const {instance}=openPage('chat','peer',(path,options)=>{
    if(path==='/account')return {data:{id:'mine',profile:{id:'mine',nickname:'本人'}}};
    if(path==='/members/peer')return {data:{profile:{id:'peer',nickname:'夜鹭'},canMessage:true}};
    if(path==='/messages/peer' && options.method==='POST'){
      references.push(options.data.reference);return {status:references.length===1?503:201,data:{id:'sent'}};
    }
    if(path==='/messages/peer')return {data:{items:[{id:'hello',sender:'peer',created:'2026-11-24T01:00:00Z',body:'你好'}]}};
    if(path==='/messages/peer/read/hello')return {data:{read:true}};
    throw new Error(path);
  });
  try{
    await instance.login();assert.equal(instance.data.lines.length,1);
    assert.match(instance.data.lines[0].timeLabel,/09:00/);
    instance.input({currentTarget:{dataset:{field:'text'}},detail:{value:'明天见'}});
    await instance.send();assert.equal(instance.data.text,'明天见');
    await instance.send();assert.equal(instance.data.text,'');assert.equal(instance.data.lines.length,1);
    assert.ok(references[0]);assert.deepEqual(references,[references[0],references[0]]);
  } finally {instance.onUnload();}
});

for(const kind of ['chat','group'])test(`${kind} sends the selected observation and only registers an accepted reminder`,async()=>{
  const record='target',reminders='/chat-reminders/'+kind+'/'+record;
  const history=(kind==='group'?'/groups/':'/messages/')+record;
  const send=kind==='group'?history+'/messages':history;
  const messages=[],grants=[];
  let muted=false;
  const {instance}=openPage(kind,record,(path,options)=>{
    if(path==='/account')return {data:{id:'me',profile:{id:'me',nickname:'测试'}}};
    if(path==='/friends')return {data:{items:[]}};
    if(path==='/members/'+record)return {data:{profile:{id:record,nickname:'鸟友'},canMessage:true}};
    if(path===send&&options.method==='POST'){
      messages.push(options.data);
      return {status:messages.length===1?503:201,data:{id:'sent'}};
    }
    if(path===history)return {data:{items:[],members:[],name:'测试群'}};
    if(path===reminders+'/mute'){muted=options.data.muted;return {data:{muted}};}
    if(path===reminders){
      if(options.method==='PUT')grants.push(options.data);
      return {data:{template:'template-id',armed:false,authorized:grants.length>0,credits:grants.length,muted}};
    }
    throw new Error(path);
  });
  try{
    await instance.login();
    instance.stageCard({kind:'observation',id:'obs_one'},'灰蓝山雀');
    await instance.send();
    assert.equal(instance.data.pendingCard.id,'obs_one');
    await instance.send();
    assert.deepEqual(messages[1],messages[0]);
    assert.equal(instance.data.pendingCard,null);
    assert.deepEqual(messages[0].card,{kind:'observation',id:'obs_one'});
    await instance.loadReminder();
    wx.requestSubscribeMessage=async()=>({'template-id':'reject'});
    await instance.authorizeReminder();
    assert.deepEqual(grants,[]);
    wx.getSetting=async()=>({subscriptionsSetting:{mainSwitch:true,itemSettings:{'template-id':'accept'}}});
    wx.requestSubscribeMessage=async()=>({'template-id':'accept'});
    wx.login=async()=>({code:'recipient-code'});
    await instance.authorizeReminder();
    assert.deepEqual(grants,[{scope:'unmuted_chats',code:'recipient-code'}]);
    await instance.setReminderMuted({detail:{value:true}});
    assert.equal(instance.data.reminderMuted,true);
    instance.setData({text:'静音时也能发送'});
    await instance.send();
    assert.equal(grants.length,1);
    await instance.setReminderMuted({detail:{value:false}});
    instance.setData({text:'继续聊天'});
    await instance.send();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(messages.at(-1).body,'继续聊天');
    assert.equal(grants.length,2);
    assert.equal(instance.data.reminderCredits,2);
  }finally{instance.onUnload();}
});
