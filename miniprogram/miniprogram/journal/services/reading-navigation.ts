import {copy,JournalDocument} from '../../services/journal-model';
import {JournalPage} from '../../services/journal-book';

export type ContentsRow={id:string;index:number;number:string;title:string;excerpt:string;cover:boolean;marked:boolean;current:boolean};
/** Project a normalized page without cloning the complete multipage envelope on every turn. */
export function readingDocument(document:JournalDocument,page:JournalPage):JournalDocument{
 const result={...document,...copy(page),id:document.id,version:1 as const};delete result.pages;delete result.activePageId;delete result.coverPageId;delete result.editHistory;return result;
}
const cleanText=(value:string)=>value.replace(/\s+/g,' ').trim();
export function readingContents(pages:JournalPage[],coverId:string,current:number,bookmarks:string[],query='',markedOnly=false,offset=0){
 const needle=cleanText(query).slice(0,60).toLowerCase(),marked=new Set(bookmarks),rows:ContentsRow[]=[];
 for(let index=0;index<pages.length;index++){
  const page=pages[index];if(markedOnly&&!marked.has(page.id))continue;
  const text=cleanText(page.elements.filter(e=>e.type==='text'||e.type==='audio'||e.type==='video').map(e=>e.type==='text'?(e.title||'')+' '+e.text:e.media?.title||'').join(' ')),match=needle?text.toLowerCase().indexOf(needle):-1;if(needle&&match<0)continue;
  const first=page.elements.find(e=>e.type==='text'&&(e.title||e.text).trim()),clip=page.elements.find(e=>(e.type==='audio'||e.type==='video')&&e.media?.title.trim()),title=cleanText(first?.title||first?.text.split('\n')[0]||clip?.media?.title||'').slice(0,50)||(page.id===coverId?'封面':'未题名的书页'),start=Math.max(0,match-14);
  rows.push({id:page.id,index,number:String(index+1).padStart(2,'0'),title,excerpt:needle?(start?'…':'')+text.slice(start,start+90)+(text.length>start+90?'…':''):text.slice(0,90),cover:page.id===coverId,marked:marked.has(page.id),current:index===current});
 }
 const page=Math.max(0,Math.min(Math.floor(offset/8),Math.max(0,Math.ceil(rows.length/8)-1)));
 return {rows:rows.slice(page*8,page*8+8),total:rows.length,page:page+1,more:(page+1)*8<rows.length};
}
/** A conservative first frame; one native stage measurement then fits the actual available space. */
export function readingViewport(width:number,height:number,safeBottom:number){
 const split=width>=680&&height<520||width>=900;
 return {readerSplit:split,readerHeight:Math.max(0,height),stageWidth:Math.max(40,width-32-(split?278:0)),stageHeight:Math.max(!split&&height<560?240:40,height-(split?140:310)-Math.max(0,safeBottom))};
}
export function readingPageHeight(width:number,height:number,document:Pick<JournalDocument,'width'|'height'>){return Math.max(1,Math.min(Math.max(1,height-24),Math.max(1,width-24)*document.height/document.width));}
