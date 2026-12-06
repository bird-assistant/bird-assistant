// Controlled actual-source states; no native playback or hosted export is claimed here.
export const delivery079Kinds=['mixSettings','mixPlaying','mixMissing','mixError','mixEmpty','mixPressed','movieConsent','movieDisabled','moviePreparing','movieRunning','movieReady','movieError','movieRecovery','movieLong','moviePressed'];
export function delivery079Fixture(kind,defaults,module,width,height,profile,project){
 const m=module('services/journal-model'),b=module('services/journal-book'),t=module('services/journal-thumbnail');
 let d=m.makeJournal([{id:'photo',src:'/assets/samples/field-0.png',label:'受控页面样本',notes:'',sample:true,selected:true}],'水岸的一本手帐 · 受控布局样本');
 for(let i=0;i<3;i++)d.elements.push(m.element('audio',{id:'sound-'+i,src:'/controlled-source/sound-'+i+'.mp3',persisted:true,media:{version:1,format:'mp3',duration:20,start:1,end:10,muted:false,loop:i===0,title:i===0?'湖边水声 · 配乐样本':'林间鸣声 · 片段 '+i}}));
 d=b.switchJournalPage(d,b.journalPageId(d));d.playback={version:1,mode:'layered',soundtrack:{pageId:b.journalPageId(d),elementId:'sound-0',volume:.5,loop:true}};
 const path='journal/reader/index',p=project(path,{...defaults(path),title:d.title,mediaBook:d,mediaPageId:b.journalPageId(d),mediaCount:3},width,height,'resize');
 Object.assign(p.data,{items:b.journalPages(d).map(page=>({id:page.id,preview:t.journalThumbnail(b.journalPageDocument(d,page.id),Math.min(320,p.data.stageHeight-32))})),current:0,isCover:true,pageHeight:Math.min(320,p.data.stageHeight-32)});
 const top=(profile.statusBarHeight||24)+48,fit=height<450,ph=Math.max(100,Math.min(680,height-top-12));
 if(kind.startsWith('mix')){
  const settings=structuredClone(d.playback),tracks=module('journal/services/book-audio').bookTracks(d),key=module('journal/services/book-audio').trackKey;
  const mixer={...defaults('journal/mixer/index',true),opened:true,editable:true,book:d,pageId:b.journalPageId(d),settings,musicTitle:'湖边水声 · 配乐样本',musicKey:key(settings.soundtrack),playing:kind==='mixPlaying'?2:0,musicPlaying:kind==='mixPlaying',top,panelHeight:ph,bodyHeight:Math.max(44,ph-(fit?74:94)),compact:fit,rows:tracks.map((track,i)=>({key:track.key,pageId:track.pageId,page:1,id:track.element.id,type:'audio',title:track.element.media.title,label:'音频 · 0:09',playing:kind==='mixPlaying'&&i<2,paused:false,soundtrack:i===0,position:'0:04',available:true}))};
  if(kind==='mixMissing')Object.assign(mixer,{musicTitle:'配乐原片段已移除',musicMissing:true});
  if(kind==='mixEmpty')Object.assign(mixer,{musicKey:'',musicTitle:'未选择配乐',settings:{version:1,mode:'single'},rows:[]});
  if(kind==='mixError')mixer.notice='这个音频暂未能播放，其他片段仍可继续。请检查本机原片段。';
  return {path,data:p.data,document:d,mixer};
 }
 const cap=Math.max(100,Math.min(720,height-top-12)),id='movie_'+'a'.repeat(32),base={version:1,id,source:d.id,title:d.title,inputReference:'movie-input-'+'a'.repeat(32),inputBook:'',state:'ready',progress:100,created:'2026-12-06T01:00:00Z',errorCode:'',message:'',retryable:false,bytes:500000,checksum:42,sha256:'b'.repeat(64),duration:10,width:540,height:720,chunkBytes:256*1024,chunks:2,label:'制作完成',detail:'10.0 秒 · 540 × 720',recover:false,canCancel:true};
 const movie={...defaults('journal/movie-panel/index',true),opened:true,enabled:true,origin:'https://bird.example.invalid',pages:2,seconds:10,top,panelHeight:cap,bodyHeight:Math.max(44,cap-(fit?66:90)),compact:fit};
 if(kind==='movieDisabled')movie.enabled=false;
 if(kind==='moviePreparing')Object.assign(movie,{busy:true,selected:id,status:'正在绘制第 2 / 2 页',progress:28,jobs:[{...base,state:'preparing',label:'素材准备',detail:'进度 0%',bytes:0,sha256:''}]});
 if(kind==='movieRunning')movie.jobs=[{...base,state:'running',label:'正在制作',progress:64,detail:'进度 64%',bytes:0,sha256:''}];
 if(kind==='movieReady')movie.jobs=[base];
 if(kind==='movieError')Object.assign(movie,{error:'网络暂未连接，制作状态尚未确认。请刷新最近记录；原稿仍保留。'});
 if(kind==='movieRecovery')movie.jobs=[{...base,state:'failed',label:'制作未完成',detail:'进度 38%',progress:38,retryable:true,recover:true,inputBook:'book_'+'c'.repeat(32),message:'服务中断，素材仍保留；可恢复制作。'}];
 if(kind==='movieLong')movie.jobs=Array.from({length:4},(_,i)=>({...base,id:id+i,title:'从清晨水岸到傍晚林缘的一本很长标题的手帐，逐步积累每一次观察与声音 · '+(i+1)}));
 return {path,data:p.data,document:d,movie};
}
