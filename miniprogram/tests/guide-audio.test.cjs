const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {mkdtempSync,readFileSync,rmSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const ts=require('typescript');
const {GUIDE_AUDIO,GUIDE_AUDIO_EXTRA}=require('../.test-build/field/services/guide-audio-catalog.js');
const {guideAudio,guideAudioTracks,audioOptions,audioCredit}=require('../.test-build/field/services/guide-audio.js');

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

test('every species can offer recordings from each database with unique option labels',()=>{
  const multi=Object.entries(GUIDE_AUDIO_EXTRA);
  assert.ok(multi.length>0,'expected species with alternative recordings');
  let multipleDatabases=0;
  for(const [id,extras] of multi){
    const tracks=guideAudioTracks(id);
    assert.deepEqual(tracks,[GUIDE_AUDIO[id],...extras]);
    assert.ok(tracks.length>=2,id);
    assert.equal(new Set(tracks.map(track=>track.u)).size,tracks.length,'duplicate recordings for '+id);
    const labels=audioOptions(id).map(option=>option.label);
    assert.equal(new Set(labels).size,labels.length,'duplicate labels for '+id);
    assert.ok(labels.every(label=>/^(Xeno-canto|iNaturalist|GBIF)( \d+)?$/.test(label)),labels.join(','));
    if(new Set(tracks.map(track=>track.s)).size>1)multipleDatabases++;
  }
  assert.ok(multipleDatabases>0,'expected species with recordings from different databases');
  assert.deepEqual(guideAudioTracks('not-a-species'),[]);
  assert.deepEqual(audioOptions('not-a-species'),[]);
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
  assert.deepEqual(generated.GUIDE_AUDIO_EXTRA,{});
});

test('compact catalogue preserves every alternative source in order',t=>{
  const dir=mkdtempSync(join(tmpdir(),'bird-guide-audio-multi-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const input=join(dir,'catalogue.json'),output=join(dir,'catalogue.ts');
  const first={u:'https://xeno-canto.org/sounds/uploaded/A/XC1.mp3',s:'Xeno-canto',c:'录音者 A',l:'CC BY-NC-SA 4.0',p:'https://data.biodiversitydata.nl/xeno-canto/observation/XC1',m:'audio/mpeg'};
  const second={u:'https://static.inaturalist.org/sounds/2.m4a?1',s:'iNaturalist',c:'录音者 B',l:'CC BY-NC 4.0',p:'https://www.inaturalist.org/observations/2',m:'audio/mp4'};
  const third={u:'https://xeno-canto.org/sounds/uploaded/B/XC3.wav',s:'Xeno-canto',c:'录音者 C',l:'CC BY 4.0',p:'https://data.biodiversitydata.nl/xeno-canto/observation/XC3',m:'audio/vnd.wave'};
  const single={u:'https://example.invalid/sound.mp3',s:'GBIF',c:'录音者 D',l:'CC0 1.0',p:'https://example.invalid/sound',m:'audio/mpeg'};
  const original={'avibase-00112233':[first,second,third],'avibase-44556677':single};
  writeFileSync(input,JSON.stringify(original));
  execFileSync(process.execPath,[join(__dirname,'../scripts/build-guide-audio.mjs'),'--input-json',input,'--out',output]);
  const {outputText}=ts.transpileModule(readFileSync(output,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2017}
  });
  const generated={};
  new Function('exports',outputText)(generated);
  assert.deepEqual(generated.GUIDE_AUDIO,{'avibase-00112233':first,'avibase-44556677':single});
  assert.deepEqual(generated.GUIDE_AUDIO_EXTRA,{'avibase-00112233':[second,third]});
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

test('the species detail lets listeners choose another database recording while playing',()=>{
  const [id]=Object.entries(GUIDE_AUDIO_EXTRA).find(([speciesId,extras])=>extras.some(track=>track.s!==GUIDE_AUDIO[speciesId].s))||Object.entries(GUIDE_AUDIO_EXTRA)[0];
  const tracks=audioOptions(id),players=[];
  global.wx={showToast(){},getStorageSync:()=>'',setStorageSync(){},canIUse:()=>false,pageScrollTo(){},setNavigationBarTitle(){},
    createInnerAudioContext(){const player={currentTime:0,duration:0,paused:false,onEnded(){},onError(){},onTimeUpdate(){},onPlay(){},onPause(){},play(){player.played=true;player.paused=false;},pause(){player.paused=true;},stop(){},destroy(){player.destroyed=true;}};players.push(player);return player;}};
  const p=page('field/hub');p.data.screen='species';p.data.id=id;
  p.setData({audioReady:true,audioTracks:tracks,audioSelected:0,audioCredit:audioCredit(tracks[0]),audioSourceUrl:tracks[0].p});
  p.toggleSpeciesAudio();
  assert.equal(players.length,1);assert.equal(players[0].src,tracks[0].u);assert.equal(p.data.audioPlaying,true);
  p.selectSpeciesAudio(tap({index:1}));
  assert.equal(players.length,2);assert.equal(players[0].destroyed,true);assert.equal(players[1].src,tracks[1].u);
  assert.equal(players[1].played,true);assert.equal(p.data.audioSelected,1);assert.equal(p.data.audioPlaying,true);
  assert.equal(p.data.audioCredit,audioCredit(tracks[1]));assert.equal(p.data.audioSourceUrl,tracks[1].p);
  assert.equal(p.data.audioPosition,'00:00');assert.equal(p.data.audioDuration,'--:--');
  p.selectSpeciesAudio(tap({index:1}));
  assert.equal(players[1].paused,true);assert.equal(p.data.audioPlaying,false);
  p.selectSpeciesAudio(tap({index:1}));
  assert.equal(players[1].paused,false);assert.equal(p.data.audioPlaying,true);
  p.selectSpeciesAudio(tap({index:99}));
  assert.equal(p.data.audioSelected,1);assert.equal(players.length,2);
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
