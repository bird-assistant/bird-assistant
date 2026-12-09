const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {mkdtempSync,readFileSync,rmSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const ts=require('typescript');
const {GUIDE_AUDIO}=require('../.test-build/field/services/guide-audio-catalog.js');
const {guideAudio,audioCredit}=require('../.test-build/field/services/guide-audio.js');

function page(path){
  let definition;global.Page=value=>definition=value;
  const file=require.resolve('../.test-build/'+path+'/index.js');delete require.cache[file];require(file);
  const p={data:structuredClone(definition.data),setData(value){Object.assign(this.data,value);}};
  for(const [key,value] of Object.entries(definition))if(key!=='data')p[key]=typeof value==='function'?value.bind(p):structuredClone(value);
  return p;
}
const tap=data=>({currentTarget:{dataset:data}});

test('every generated voice entry is an attributed https recording',()=>{
  const entries=Object.entries(GUIDE_AUDIO);
  assert.ok(entries.length>0,'the generated catalogue must not be empty');
  for(const [id,audio] of entries){
    assert.match(id,/^avibase-/);
    assert.match(audio.u,/^https:\/\//);
    assert.ok(['Xeno-canto','iNaturalist','GBIF'].includes(audio.s),audio.s);
    assert.match(audio.p,/^https:\/\//);
    assert.ok(audio.c.length>0&&audio.l.length>0&&audio.m.length>0,id);
  }
  const [id,audio]=entries[0];
  assert.deepEqual(guideAudio(id),audio);
  assert.equal(guideAudio('not-a-species'),null);
  assert.match(audioCredit(audio),/^(Xeno-canto|iNaturalist|GBIF) · /);
});

test('compact catalogue preserves both URL forms and repeated attribution verbatim',t=>{
  const dir=mkdtempSync(join(tmpdir(),'bird-guide-audio-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const input=join(dir,'catalogue.json'),output=join(dir,'catalogue.ts');
  const same={s:'Xeno-canto',c:'录音者 A',l:'CC BY-NC-SA 4.0',m:'audio/mpeg'};
  const original={
    'avibase-00112233':{...same,u:'https://xeno-canto.org/sounds/uploaded/A/%E9%B8%9F.mp3?x=2',
      p:'https://data.biodiversitydata.nl/xeno-canto/recording/100'},
    'avibase-44556677':{...same,u:'https://example.invalid/sounds/index.mp3',
      p:'https://example.invalid/observations/200#sound'},
  };
  writeFileSync(input,JSON.stringify(original));
  execFileSync(process.execPath,[join(__dirname,'../scripts/build-guide-audio.mjs'),'--input-json',input,'--out',output]);
  const {outputText}=ts.transpileModule(readFileSync(output,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017}
  });
  const generated={};
  new Function('exports',outputText)(generated);
  assert.deepEqual(generated.GUIDE_AUDIO,original);
});

test('the species detail plays its catalogue recording and stops it on demand',()=>{
  const [id,audio]=Object.entries(GUIDE_AUDIO)[0],players=[];
  global.wx={showToast(){},getStorageSync:()=>'',setStorageSync(){},canIUse:()=>false,pageScrollTo(){},setNavigationBarTitle(){},
    createInnerAudioContext(){const player={currentTime:0,duration:0,onEnded(){},onError(){},onTimeUpdate(){},onPlay(){},onPause(){},play(){player.played=true;},pause(){player.paused=true;},stop(){},destroy(){player.destroyed=true;}};players.push(player);return player;}};
  const p=page('field/hub');p.data.screen='species';p.data.id=id;
  p.toggleSpeciesAudio();
  assert.equal(players.length,1);assert.equal(players[0].src,audio.u);assert.equal(players[0].played,true);assert.equal(p.data.audioPlaying,true);
  p.toggleSpeciesAudio();
  assert.equal(players[0].paused,true);assert.equal(p.data.audioPlaying,false);
  p.stopSpeciesAudio();
  assert.equal(players[0].destroyed,true);assert.equal(p.data.audioPlaying,false);
});

test('a species without a licensed recording reports 暂未收录 and starts no player',()=>{
  const toasts=[],players=[];
  global.wx={showToast:value=>toasts.push(value.title),getStorageSync:()=>'',setStorageSync(){},canIUse:()=>false,pageScrollTo(){},setNavigationBarTitle(){},
    createInnerAudioContext(){players.push(1);return {};}};
  const p=page('field/hub');p.data.screen='species';p.data.id='avibase-UNLISTED';
  p.toggleSpeciesAudio();
  assert.equal(players.length,0);assert.equal(toasts.at(-1),'该鸟种暂未收录鸣声');
});

test('leaving the species screen releases the player',()=>{
  const [id]=Object.entries(GUIDE_AUDIO)[0],players=[];
  global.wx={showToast(){},getStorageSync:()=>'',setStorageSync(){},canIUse:()=>false,pageScrollTo(){},setNavigationBarTitle(){},
    createInnerAudioContext(){const player={currentTime:0,duration:0,onEnded(){},onError(){},onTimeUpdate(){},onPlay(){},onPause(){},play(){},pause(){},stop(){},destroy(){player.destroyed=true;}};players.push(player);return player;}};
  const p=page('field/hub');p.data.screen='species';p.data.id=id;p.toggleSpeciesAudio();
  p.onHide();
  assert.equal(players[0].destroyed,true);assert.equal(p.data.audioPlaying,false);
});
