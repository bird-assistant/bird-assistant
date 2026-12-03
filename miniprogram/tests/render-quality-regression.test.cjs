const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const sheets=require('../.test-build/services/adaptive-sheets.js');
const {journalDeckPose}=require('../.test-build/services/journal-workspace.js');

function sheet(t,stableInputs){
 let measurements=0,keyboardChanged;
 global.wx={nextTick:f=>f(),getWindowInfo:()=>({windowHeight:844,statusBarHeight:24}),
  onKeyboardHeightChange:fn=>keyboardChanged=fn,offKeyboardHeightChange(){},
  createSelectorQuery:()=>({in(){return this;},selectAll(){return this;},fields(){return this;},exec(done){
   measurements++;done([[{height:1200,dataset:{sheetId:'writing'}}],[{height:80,dataset:{sheetId:'writing'}}]]);
  }})};
 const page={data:{prompt:'',writingInstructions:'',aiBusy:false,aiSuggestion:null,error:''},
  setData(values,done){Object.assign(this.data,values);done?.();}};
 sheets.installAdaptiveSheets(page,()=>true,stableInputs);t.after(()=>sheets.stopAdaptiveSheets(page));
 return {page,count:()=>measurements,keyboard:height=>keyboardChanged({height})};
}

test('typing, replacing and clearing a fixed-height request never remeasures the whole sheet',t=>{
 const {page,count,keyboard}=sheet(t,['prompt','writingInstructions']);let completed=0;
 for(const key of ['prompt','writingInstructions']){
  for(const value of ['测','测试','测试\n另一行','', 'a'.repeat(1200),'']){
   page.setData({[key]:value,aiBusy:false,aiSuggestion:null,error:''},()=>completed++);
   assert.equal(page.data[key],value);
  }
 }
 assert.equal(completed,12);assert.equal(count(),1);
 const before=page.data.sheetHeights.writing;keyboard(300);
 assert.equal(count(),2);assert.ok(page.data.sheetHeights.writing<before);
 keyboard(0);assert.equal(page.data.sheetHeights.writing,before);
});

test('clearing an old result or showing a new result still measures the sheet',t=>{
 const {page,count}=sheet(t,['prompt']);
 page.setData({aiSuggestion:{title:'Existing',body:'Existing body'}});assert.equal(count(),2);
 page.setData({prompt:'First edit',aiSuggestion:null});assert.equal(count(),3);
 page.setData({prompt:'Second edit',aiSuggestion:null});assert.equal(count(),3);
 page.setData({error:'Connection failed'});assert.equal(count(),4);
 page.setData({prompt:'Retry',error:''});assert.equal(count(),5);
 page.setData({answer:'An auto-height field still grows'});assert.equal(count(),6);
});

test('only the two bounded request fields opt out of automatic sheet measurements',()=>{
 for(const [page,key] of [['journal/editor','prompt'],['pages/community','writingInstructions']]){
  const markup=readFileSync('miniprogram/'+page+'/index.wxml','utf8');
  const tag=markup.match(new RegExp('<textarea[^>]*bindinput="'+key+'"[^>]*>'))?.[0];
  assert.ok(tag);assert.match(tag,/\bfixed\b/);assert.match(tag,/writing-request-input/);assert.doesNotMatch(tag,/auto-height/);
  const answer=markup.match(/<textarea[^>]*bindinput="edit(?:Ai|Writing)Suggestion"[^>]*>/)?.[0];
  assert.ok(answer);assert.match(answer,/auto-height/);assert.match(answer,/\bfixed\b/);
 }
});

test('settled covers drop their transform while side covers and swipe motion retain perspective',()=>{
 for(const pitch of [1,50,200,438]){
  const centre=journalDeckPose(0,0,pitch);assert.match(centre,/transform:none;/);
  assert.equal(journalDeckPose(1,-pitch,pitch),centre);
  assert.equal(journalDeckPose(-1,pitch,pitch),centre);
  for(const slot of [-1,1])assert.match(journalDeckPose(slot,0,pitch),/transform:perspective\([\d.]+px\).*rotateY\(-?60deg\)/);
  assert.match(journalDeckPose(0,-pitch/2,pitch),/rotateY\(-30deg\)/);
 }
 const markup=readFileSync('miniprogram/journal/editor/index.wxml','utf8');
 assert.doesNotMatch(markup,/perspective:\{\{deckPerspective\}\}/);
});
