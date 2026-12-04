import {delivery064Kinds,delivery064Fixture} from './delivery-0464-fixtures.mjs';
export const delivery065Kinds=[...delivery064Kinds,'receivedReaderZoom','receivedReaderResume','receivedReaderSaveError','receivedReaderLongTitle','receivedReaderBusy','receivedContents','receivedContentsBookmarks','receivedContentsSearch','receivedContentsEmpty','receivedContentsLong','receivedContentsKeyboard'];
export function delivery065Fixture(kind,defaults,module,width,height,profile,project){
 const reading=kind.startsWith('receivedReader')||kind.startsWith('receivedContents'),baseKind=reading?(kind==='receivedReaderSecond'?'receivedReaderSecond':kind==='receivedReaderFonts'?'receivedReaderFonts':'receivedReader'):kind;
 const result=delivery064Fixture(baseKind,defaults,module,width,height,profile,project);if(!reading)return result;
 const m=module('services/journal-model'),book=module('services/journal-book');let d=m.makeJournal([{id:'one',src:'/assets/samples/field-0.png',label:'清晨，水岸边',notes:'沿着岸边慢慢走，先记下看到的细节。',sample:true,persisted:true,selected:true}],'荷清园，沿着水岸慢慢走');
 d.strokes=[{id:'ink',tool:'pen',color:'#477e65',width:4,softness:.3,points:[[60,700],[130,680],[220,705],[300,675]]}];d=book.addJournalPage(d);d.elements=[m.element('text',{x:60,y:65,w:480,h:140,text:'荷清园 · 第二页\n两只水鸟慢慢游近。',font:'serif',fontSize:29,color:'#285b49'}),m.element('photo',{x:65,y:250,w:470,h:420,src:'/assets/samples/field-1.png',iw:900,ih:1200,persisted:true})];d.strokes=[{id:'line',tool:'marker',color:'#ccb765',width:18,softness:.7,points:[[60,730],[270,720],[510,735]]}];
 if(kind==='receivedContentsLong'){
  const rows=book.journalPages(d);for(let i=2;i<32;i++)rows.push({...rows[1],id:'long-page-'+i,elements:[m.element('text',{x:60,y:65,w:480,h:140,text:'湖边观察 · 第 '+(i+1)+' 页\n记下水鸟、天气与地点。',font:'serif',fontSize:29,color:'#285b49'})]});d.pages=rows;
 }
 if(kind==='receivedReaderLongTitle')d.title='从清晨水岸到傍晚林缘：一整本很长标题的观鸟手帐与那些慢慢积累的小发现';
 const p=project(result.path,result.data,width,height,'resize');p._document=d;p._pages=book.journalPages(d);p._bookId='received-controlled-fixture';p._active=false;p.data.title=d.title;p.data.pages=p._pages.length;p.data.isCover=p.data.current===0;
 if(kind==='receivedReaderResume')Object.assign(p.data,{current:1,bookmarkIds:[p._pages[1].id]});
 if(kind==='receivedContentsLong')p.data.current=13;
 p.project();
 if(kind==='receivedReaderFonts')p.data.fontError='部分字体未载入，正以本机可用字体阅读。';
 if(kind==='receivedReaderSaveError')p.data.readingNotice='阅读进度未能保存；手帐原文件仍保留。';
 if(kind==='receivedReaderBusy')p.data.busy=true;
 if(kind==='receivedReaderZoom')p.toggleZoom();
 if(kind.startsWith('receivedContents')){
  p.data.bookmarkIds=[p._pages[0].id,p._pages[1].id];p.openContents();
  if(kind==='receivedContentsBookmarks')p.contentsFilter({currentTarget:{dataset:{kind:'marked'}}});
  if(kind==='receivedContentsSearch'||kind==='receivedContentsEmpty'){p.data.contentsDraft=kind==='receivedContentsSearch'?'水鸟':'没有这句话';p.contentsSearch();}
  if(kind==='receivedContentsKeyboard'){p.data.contentsDraft='水';p.contentsKeyboard({detail:{height:height<500?160:300}});}
 }
 return {...result,data:p.data,document:d};
}
