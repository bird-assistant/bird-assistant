// Controlled fixtures for actual production templates; no live recognition, geocoding or playback claim.
import {delivery065Fixture} from './delivery-0465-fixtures.mjs';
export const delivery066Kinds=['editorAudio','editorVideo','editorMediaHome','journalMediaReader','receivedMediaReader','mediaPlayerAudio','mediaPlayerVideo','mediaPlayerError','mediaPlayerPlaying','badgeEarned','badgeLocked','badgeShareBusy','badgeShareError','tripLocationReady','tripLocationUnavailable','finderLocationReady','finderLocationUnavailable'];
export function delivery066Fixture(kind,defaults,module,width,height,profile,project){
 const m=module('services/journal-model'),book=module('services/journal-book');
 let d=m.makeJournal([],'水岸，留下声音与影像');
 const audio=m.element('audio',{id:'fixture-audio',x:55,y:230,w:490,h:130,src:'/controlled-fixture/water.mp3',persisted:true,media:{version:1,title:'水岸的清晨 · 现场声音',duration:22,start:2,end:18,loop:false,muted:false,format:'mp3'}}),video=m.element('video',{id:'fixture-video',x:55,y:405,w:490,h:275,src:'/controlled-fixture/water.mp4',persisted:true,media:{version:1,title:'两只水鸟慢慢游近',duration:12,start:0,end:10,loop:false,muted:false,format:'mp4',poster:'/assets/samples/field-0.png',posterPersisted:true}});
 d.elements=[m.element('text',{x:55,y:60,w:490,h:130,text:'沿着水岸慢慢走\n把声音和影像，也留在这一页。',font:'serif',fontSize:27,color:'#285b49'}),audio,video];d=book.syncJournalPages(d);
 if(kind.startsWith('editor')){
  const path='journal/editor/index',p=project(path,{...defaults(path),doc:d,view:'editor',headerTitle:'编辑手帐',selectedId:kind==='editorAudio'?audio.id:kind==='editorVideo'?video.id:'',inspectorTab:kind==='editorMediaHome'?'page':'element'},width,height,'resizeEditor');p.refresh();return{path,data:p.data,document:d};
 }
 if(kind==='receivedMediaReader'){
  const base=delivery065Fixture('receivedReader',defaults,module,width,height,profile,project),p=project(base.path,base.data,width,height,'resize');p._document=d;p._pages=book.journalPages(d);p._bookId='controlled-media-book';p._active=false;Object.assign(p.data,{current:0,pages:1,title:d.title,isCover:true});p.project();return{path:base.path,data:p.data,document:d};
 }
 if(kind==='journalMediaReader'||kind.startsWith('mediaPlayer')){
  const path='journal/reader/index',p=project(path,{...defaults(path),current:0,title:d.title,error:''},width,height,'resize');p._document=d;p.project();if(kind.startsWith('mediaPlayer'))p.data.playingClip=kind==='mediaPlayerVideo'?video:audio;return{path,data:p.data,document:d,playerState:kind==='mediaPlayerError'?{error:'片段暂不能播放，原文件仍保留。可返回后重试或换用受支持的编码。'}:kind==='mediaPlayerPlaying'?{playing:true,position:'0:07',percent:31.25}:null};
 }
 if(kind.startsWith('badge')){
  const path='field/hub/index',art=module('field/services/badge-art').BADGE_ART,names=Object.keys(art),record={level:2,levelName:'林间观察者',xp:175,nextXp:250,badges:['初次记录','社区贡献者'],featured:['社区贡献者'],catalog:names.map((name,i)=>({name,earned:['初次记录','社区贡献者'].includes(name),pinned:name==='社区贡献者',current:name==='初次记录'?1:2,goal:name==='初次记录'?1:5,earnedAt:null,earnedAtSource:'unrecorded'}))};
  const p=project(path,{...defaults(path),screen:'growth',record,busy:false},width,height,'resizeChrome');p.openBadge({currentTarget:{dataset:{name:kind==='badgeLocked'?'五步足迹':'初次记录'}}});if(kind==='badgeShareBusy')p.data.badgeSharing=true;if(kind==='badgeShareError')p.data.badgeNotice='分享卡暂未生成，可重试；成长记录仍保留。';return{path,data:p.data};
 }
 if(kind.startsWith('tripLocation')){
  const path='travel/trip/index',ready=kind.endsWith('Ready');return{path,data:{...defaults(path),point:{latitude:40,longitude:116.3},place:ready?'北京市 · 海淀区':'当前地图中心',regionLabel:ready?'北京市 · 海淀区':'北京一带',placeArea:ready?'北京市 · 海淀区':'',placeSource:ready?'腾讯位置服务':'',placeLookupBusy:false,placeLookupNotice:ready?'':'区县信息暂不可用，仍可按所选中心查询。',date:'2026-12-05',today:'2026-12-05',lastDay:'2026-12-12',hour:7,windowLabel:'12月5日 07:00—09:00'}};
 }
 const path='travel/components/field-map/index',data={...defaults(path,true),headerHeight:88,fieldHeight:height-164,mapHeight:height-164,finderOpen:true,wide:width>=860,latitude:40,longitude:116.3},ready=kind.endsWith('Ready');
 const finder={...defaults('travel/components/bird-finder/index',true),height:data.fieldHeight,mode:'records',originLabel:'进入找鸟时的地图中心',originCoordinates:'40.0000，116.3000',areaLabel:ready?'北京市 · 海淀区':'',areaSource:ready?'腾讯位置服务':'',areaNotice:ready?'':'区县信息暂不可用；所选中心仍有效。',areaBusy:false,recordsHeight:0,listHeight:160,birds:[],areas:[]};
 return{path,data,tab:true,finder};
}
