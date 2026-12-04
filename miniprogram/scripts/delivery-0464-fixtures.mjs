// Controlled content, production WXML/WXSS and journal projection. No camera/model/native map claims.
export const delivery064Kinds=['receivedEmpty','receivedList','receivedLater','receivedBusy','receivedError','receivedSend','receivedSendReady','receivedReader','receivedReaderSecond','receivedReaderFonts'];
export function delivery064Fixture(kind,defaults,module,width,height,profile,project){
 const path='journal/received/index',base=defaults(path),metrics=module('services/layout').headerMetrics(width,profile.statusBarHeight??24,{left:width-96,top:(profile.statusBarHeight??24)+6,bottom:(profile.statusBarHeight??24)+38}),readerHeight=height-metrics.headerHeight,stageHeight=Math.max(100,readerHeight-(readerHeight<500?136:210));
 const rows=Array.from({length:3},(_,i)=>({id:'received-fixture-'+i,title:['荷清园，沿着水岸慢慢走','清晨林间，记下那些还没认出的鸟声','雨后的小径与湖边观察手帐'][i],author:i===2?'':'林间散步',created:'2026-12-04T06:30:00Z',dateLabel:'2026-12-04 14:30',pages:i+2,bytes:700000,archived:kind==='receivedLater'}));
 const data={...base,readerHeight,stageHeight,title:'荷清园，沿着水岸慢慢走',pages:2,rows:kind==='receivedEmpty'?[]:rows,total:kind==='receivedEmpty'?0:3,archived:kind==='receivedLater',author:'林间散步',authorDraft:'林间散步',hasReady:kind==='receivedSendReady',view:kind.startsWith('receivedReader')?'read':kind.startsWith('receivedSend')?'send':'list'};
 project(path,data,width,height,'resize');
 if(kind==='receivedBusy')Object.assign(data,{busy:true,status:'正在校验照片 2 / 3…'});
 if(kind==='receivedError')Object.assign(data,{error:'手帐照片校验失败，原文件与已有收录未改动。',damaged:1});
 if(kind.startsWith('receivedReader')){
  const m=module('services/journal-model'),book=module('services/journal-book');let d=m.makeJournal([{id:'one',src:'/assets/samples/field-0.png',label:'清晨，水岸边',notes:'沿着岸边慢慢走，先记下看到的细节。',sample:true,persisted:true,selected:true}],'荷清园，沿着水岸慢慢走');
  d.strokes=[{id:'ink',tool:'pen',color:'#477e65',width:4,softness:.3,points:[[60,700],[130,680],[220,705],[300,675]]}];d=book.addJournalPage(d);d.elements=[m.element('text',{x:60,y:65,w:480,h:140,text:'荷清园 · 第二页\n两只水鸟慢慢游近。',font:'serif',fontSize:29,color:'#285b49'}),m.element('photo',{x:65,y:250,w:470,h:420,src:'/assets/samples/field-1.png',iw:900,ih:1200,persisted:true})];d.strokes=[{id:'line',tool:'marker',color:'#ccb765',width:18,softness:.7,points:[[60,730],[270,720],[510,735]]}];
  const pages=book.journalPages(d),current=kind==='receivedReaderSecond'?1:0,page=book.journalPageDocument(d,pages[current].id),previewHeight=Math.max(40,Math.min(data.stageHeight,Math.min(720,width-32)*d.height/d.width));Object.assign(data,{current,preview:module('services/journal-thumbnail').journalThumbnail(page,previewHeight),fontError:kind==='receivedReaderFonts'?'部分字体未载入，正以本机可用字体阅读。':''});
 }
 return {path,data};
}
