const {test}=require('node:test');
const assert=require('node:assert/strict');
const community=require('../.test-build/services/community.js');
const {offerDailyQuiz}=require('../.test-build/services/birder-identity.js');

test('daily prompt respects login, returning to foreground, dismissal and account changes',async t=>{
  const values=new Map(), dialogs=[];
  global.wx={getStorageSync:key=>values.get(key),setStorageSync:(key,value)=>values.set(key,value),
    showModal:options=>dialogs.push(options)};
  let claims=0;
  t.mock.method(community,'api',async (path,method)=>{
    assert.equal(path,community.community+'/me/quiz/prompt');assert.equal(method,'POST');
    claims++;return {prompt:true,question:'今日问题'};
  });
  await offerDailyQuiz(()=>true);
  assert.equal(claims,0);
  community.setSession(true);
  await Promise.all([offerDailyQuiz(()=>true),offerDailyQuiz(()=>true)]);
  assert.equal(dialogs.length,1);assert.equal(dialogs[0].content,'今日问题');
  dialogs[0].success({confirm:false});
  await offerDailyQuiz(()=>true);assert.equal(claims,1);
  community.setSession(false);community.setSession(true);
  await offerDailyQuiz(()=>false);assert.equal(claims,1);
  await offerDailyQuiz(()=>true);assert.equal(claims,2);
});
