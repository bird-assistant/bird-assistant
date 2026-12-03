require('./helpers/app-dialog-host.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const community=require('../.test-build/services/community.js');
const identity=require('../.test-build/services/birder-identity.js');
test('foreground and successful login do not claim a daily question or show a modal',async t=>{
 const values=new Map(),dialogs=[];global.wx={getStorageSync:key=>values.get(key),setStorageSync:(key,value)=>values.set(key,value),showModal:options=>dialogs.push(options)};
 let calls=0;t.mock.method(community,'api',async()=>{calls++;});let app;global.App=value=>app=value;delete require.cache[require.resolve('../.test-build/app.js')];require('../.test-build/app.js');
 for(const signedIn of [false,true]){community.setSession(signedIn);app.onShow();app.onHide();}assert.equal(calls,0);assert.deepEqual(dialogs,[]);
 assert.equal(identity.offerDailyQuiz,undefined);assert.doesNotMatch(readFileSync('miniprogram/field/social/index.ts','utf8'),/quiz\/prompt|offerDailyQuiz/);
});
test('the optional quiz lives in the check-in section and opens only from its explicit action',()=>{
 let destination;global.wx={navigateTo:options=>{destination=options.url;}};identity.openQuiz();assert.equal(destination,'/field/daily-quiz/index');
 const view=readFileSync('miniprogram/pages/profile/index.wxml','utf8'),checkin=view.indexOf('class="daily-checkin"'),quiz=view.indexOf('class="checkin-quiz"');assert.ok(quiz>checkin);assert.equal(view.match(/bindtap="dailyQuiz"/g).length,1);assert.match(view,/自愿参与 · 签到不需要答题/);
});
