// Execute production Page actions with controlled native/storage/model bridges.
// Screens generated from these snapshots are source projections, not native acceptance.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const H=require('../tests/helpers/originals.cjs');
const model=require('../.test-build/services/journal-model.js');
const ai=require('../.test-build/services/journal-ai.js');
const recognition=require('../tests/helpers/encounter.cjs');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.BIRD_ACTION_OUT),theme=process.env.BIRD_LAYOUT_THEME||'light';
const profiles=JSON.parse(fs.readFileSync(process.env.BIRD_ACTION_PROFILES)).profiles;
const models=process.env.BIRD_ACTION_MODEL_REPLAY?JSON.parse(fs.readFileSync(process.env.BIRD_ACTION_MODEL_REPLAY)):null;
const photo=models?.photo.path||process.env.BIRD_ACTION_PHOTO;if(!photo||!fs.existsSync(photo))throw Error('Provide a licensed diagnostic photo');
const image='file://'+photo,tap=id=>({currentTarget:{dataset:{id}}}),flush=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
fs.mkdirSync(out,{recursive:true});
function page(route,profile){
 H.setup();wx.getAppBaseInfo=()=>({theme});wx.getStorageSync=()=>'';
 wx.getWindowInfo=()=>({windowWidth:profile.width,windowHeight:profile.height,screenWidth:profile.width,screenHeight:profile.height,statusBarHeight:profile.statusBarHeight??24,safeArea:{top:profile.statusBarHeight??24,left:0,right:profile.width,bottom:profile.height-(profile.safeBottom||0),width:profile.width,height:profile.height-(profile.safeBottom||0)-(profile.statusBarHeight??24)}});
 wx.getMenuButtonBoundingClientRect=()=>({left:profile.width-96,right:profile.width-8,top:(profile.statusBarHeight??24)+6,bottom:(profile.statusBarHeight??24)+38,width:88,height:32});
 let d;global.Page=value=>d=value;const file=path.join(root,'.test-build',route+'.js');delete require.cache[require.resolve(file)];require(file);
 const p={data:structuredClone(d.data),setData(values,done){for(const[k,v]of Object.entries(values)){const keys=k.replace(/\[(\d+)\]/g,'.$1').split('.');let current=this.data;for(const key of keys.slice(0,-1))current=current[key]??(current[key]={});current[keys.at(-1)]=v;}done?.();}};
 for(const[k,v]of Object.entries(d))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 global.getCurrentPages=()=>[{route,data:p.data}];p._active=true;p._visible=true;
 Object.assign(p.data,require('../.test-build/services/theme.js').themeData());p.onResize();return p;
}
(async()=>{
 const index=[];
 for(const profile of profiles){const frames=[];const snapshot=(name,route,p,extra={})=>{frames.push({name,path:route,data:structuredClone(p.data),tab:false,...extra});};
  const identify='pages/identify/index',p=page(identify,profile);p.import();snapshot('import-empty',identify,p);
  const photo1=p.addEvidence(image,'photo','album',false,{name:'湖边的原始照片_'.repeat(10)+'.jpg'});p.addEvidence(image,'photo','album',false,{name:'另一张照片.jpg'});const sound=p.addEvidence(models?.audio.path||'recording.mp3','audio','album',false,{name:models?'BirdNET诊断录音'+path.extname(models.audio.path):'林间录音.mp3'});const video=p.addEvidence('clip.mp4','video','album',false,{name:'短视频.mp4',duration:4});snapshot('mixed-materials',identify,p);
  p.importMode(tap('both'));p.continueReview();p.activateEvidence(photo1.id);snapshot('review-awaiting',identify,p);
  p.updatePhotoResult(photo1,recognition.native('photo1','photo',[{...recognition.candidate(),name:'待核对的鸟类候选',speciesId:'controlled-ui-only',scientificName:'Controlled UI only'}]));p.projectCombined();snapshot('photo-candidates',identify,p);
  if(models){p.updatePhotoResult(photo1,models.photo.result);p.reviewImageLoaded({detail:{width:models.photo.raw.image.width,height:models.photo.raw.image.height}});snapshot('photo-real-cpu-detection',identify,p);}
  p.toggleReviewOptions();snapshot('review-options',identify,p);p.toggleWriting();p.changeNotes({detail:{value:'看到了湖边的活动，鸟名还需要核对。\n'.repeat(12)}});snapshot('review-notes-long',identify,p);
  p.toggleContext();p.toggleMetadata();snapshot('review-context-metadata',identify,p);
  p.importMode(tap('audio'));p.activateEvidence(sound.id);sound.analysis=models?.audio.result||recognition.native('sound','audio');p.activateEvidence(sound.id);snapshot(models?'audio-real-cpu-candidates':'audio-candidates',identify,p);
  if(models){const noisy=p.addEvidence(models.noisyAudio.path,'audio','album',false,{name:'合成风噪 · 已知误判诊断.wav'});noisy.analysis=models.noisyAudio.result;p.activateEvidence(noisy.id);snapshot('audio-real-cpu-wrong-noise-candidate',identify,p);p.removeEvidence(tap(noisy.id));p.activateEvidence(sound.id);}
  if(models?.unknownAudio){const unknown=p.addEvidence(models.unknownAudio.path,'audio','album',false,{name:'未得到候选的实录诊断.wav'});unknown.analysis=models.unknownAudio.result;p.activateEvidence(unknown.id);snapshot('audio-real-cpu-unknown',identify,p);p.removeEvidence(tap(unknown.id));p.activateEvidence(sound.id);}
  p.importMode(tap('both'));p.activateEvidence(photo1.id);snapshot('paired-results',identify,p);
  p.activateEvidence(video.id);snapshot('video-private-only',identify,p);
  p.activateEvidence(photo1.id);p.removeEvidence(tap(photo1.id));assert.notEqual(p.data.currentId,photo1.id);assert.equal(p.data.analysis,null);snapshot('remove-selected-photo',identify,p);
  for(const a of [...p.data.assets])p.removeEvidence(tap(a.id));assert.equal(p.data.analysis,null);assert.equal(p.data.activeSubject,null);snapshot('remove-last-material',identify,p);p.onUnload();

  const route='journal/editor/index',j=page(route,profile);
  const doc=model.makeJournal([{id:'source-photo',src:image,label:'湖边留下的线索',notes:'鸟种仍待核对',sample:false,selected:true,persisted:true,width:640,height:426}],'保留我的手帐名称','3:4','minimal');j.openDocument(doc,false);snapshot('journal-open',route,j);
  const before=model.journalFingerprint(j.data.doc);j.openAi();snapshot('journal-ai-open',route,j);
  let resolve,reject,input;ai.installJournalAiTransport({generate(value){input=value;return {result:new Promise((yes,no)=>{resolve=yes;reject=no;}),cancel(){}};}});
  j.prompt({detail:{value:'整理可见细节，保留不确定性。'}});let work=j.prepareAi();await flush();assert.equal(j.data.aiBusy,true);snapshot('journal-ai-busy',route,j);
  reject(Error('controlled provider failure'));await work;assert.equal(model.journalFingerprint(j.data.doc),before);snapshot('journal-ai-error',route,j);
  work=j.prepareAi();await flush();resolve({version:1,requestId:input.requestId,title:'湖边',body:'湖边有一只鸟，鸟种仍待核对。',design:{style:'minimal',variant:1}});await work;assert.equal(model.journalFingerprint(j.data.doc),before);snapshot('journal-ai-preview',route,j);
  j.applyAi({currentTarget:{dataset:{design:'no'}}});assert.notEqual(model.journalFingerprint(j.data.doc),before);assert.equal(j.data.doc.title,doc.title);snapshot('journal-ai-applied',route,j);j.undo();assert.equal(model.journalFingerprint(j.data.doc),before);snapshot('journal-ai-undo',route,j);j.redo();snapshot('journal-ai-redo',route,j);
  j.openAi();j.prompt({detail:{value:'再整理一次。'}});work=j.prepareAi();await flush();j.prompt({detail:{value:'保留我的新要求。'}});resolve({version:1,requestId:input.requestId,title:'迟到',body:'迟到的建议不可覆盖新要求。',design:{style:'minimal',variant:1}});await work;assert.equal(j.data.aiSuggestion,null);assert.equal(j.data.prompt,'保留我的新要求。');snapshot('journal-ai-cancel-late',route,j);
  j.closeAi();j.select(tap(j.data.doc.elements.find(e=>e.type==='text').id));snapshot('journal-selected-text',route,j);j.toggleOverview();snapshot('journal-overview',route,j);
  j.onHide();await j._saveJob;snapshot('journal-background',route,j);j.onShow();snapshot('journal-foreground',route,j);j.onUnload();await j._saveJob;ai.installJournalAiTransport(null);
  const dir=path.join(out,profile.id);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'frames.json'),JSON.stringify({scope:'Actual compiled Page actions; controlled AI proposals and native/storage bridge. No provider/native claim.',frames},null,2));fs.writeFileSync(path.join(dir,'profile.json'),JSON.stringify({profiles:[profile]}));index.push({profile:profile.id,frames:frames.map((f,i)=>({i,name:f.name,path:f.path}))});console.log(profile.id,frames.length,'production action states');
 }
 fs.writeFileSync(path.join(out,'index.json'),JSON.stringify(index,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
