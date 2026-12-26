import type {JournalStroke} from './journal-ink';
import type {JournalDocument,JournalElement} from './journal-model';
import type {JournalBackground} from './journal-background';

/** Page content is independent; document geometry and title belong to the book. */
export interface JournalPage {id:string;style:string;background:string;variant:number;elements:JournalElement[];strokes?:JournalStroke[];headingId?:string;paper?:string;backgroundImage?:JournalBackground;}
export const JOURNAL_PAGE_LIMIT=8;
/** Existing 0.4.49 books and their history remain readable. */
export const JOURNAL_READ_PAGE_LIMIT=32;
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v)) as T;
const pageId=()=> 'page-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
export const journalPageId=(d:JournalDocument)=>d.version===2?d.activePageId!:d.id+'-page';
function content(d:JournalDocument,id:string):JournalPage {return {id,style:d.style,background:d.background,variant:d.variant,elements:clone(d.elements),...(d.strokes?{strokes:clone(d.strokes)}:{}),...(d.headingId?{headingId:d.headingId}:{}),...(d.paper?{paper:d.paper}:{}),...(d.backgroundImage?{backgroundImage:clone(d.backgroundImage)}:{})};}
function project(d:JournalDocument,page:JournalPage){
  d.style=page.style;d.background=page.background;d.variant=page.variant;d.elements=clone(page.elements);
  delete d.headingId;delete d.paper;delete d.backgroundImage;delete d.strokes;
  if(page.strokes)d.strokes=clone(page.strokes);
  if(page.headingId)d.headingId=page.headingId;if(page.paper)d.paper=page.paper;if(page.backgroundImage)d.backgroundImage=clone(page.backgroundImage);
  d.activePageId=page.id;return d;
}
/** Flat fields are the editor's active-page working copy. Sync at every content boundary. */
export function syncJournalPages(d:JournalDocument){
  if(d.version===2&&d.pages){const i=d.pages.findIndex(p=>p.id===d.activePageId);if(i>=0)d.pages[i]=content(d,d.pages[i].id);}
  return d;
}
export function journalPages(source:JournalDocument):JournalPage[]{const d=syncJournalPages(clone(source));return d.version===2?d.pages!:[content(d,journalPageId(d))];}
export function journalPageDocument(source:JournalDocument,id?:string):JournalDocument{
  const pages=journalPages(source),page=pages.find(p=>p.id===(id||journalPageId(source)));if(!page)throw new Error('这一页已不存在，请重新打开手帐。');
  const d=clone(source);delete d.pages;delete d.coverPageId;delete d.activePageId;delete d.editHistory;d.version=1;project(d,page);delete d.activePageId;return d;
}
export function journalFirstPage(source:JournalDocument){return journalPageDocument(source,journalPages(source)[0].id);}
export function journalCoverPage(source:JournalDocument){return journalPageDocument(source,source.version===2?source.coverPageId:undefined);}
function book(source:JournalDocument){
  const d=syncJournalPages(clone(source));delete d.editHistory;
  if(d.version===1){const id=journalPageId(d);d.version=2;d.pages=[content(d,id)];d.activePageId=id;d.coverPageId=id;}
  return d;
}
export function switchJournalPage(source:JournalDocument,id:string){const d=book(source),page=d.pages!.find(p=>p.id===id);if(!page)throw new Error('这一页已不存在。');return project(d,page);}
export function addJournalPage(source:JournalDocument,duplicate=false){
  const d=book(source);if(d.pages!.length>=JOURNAL_PAGE_LIMIT)throw new Error('这份手帐已有 8 页，可新建另一份继续记录。');
  const current=d.pages!.find(p=>p.id===d.activePageId)!,id=pageId(),page:JournalPage=duplicate?clone(current):{id,style:current.style,background:current.background,variant:1,elements:[],...(current.paper?{paper:current.paper}:{})};page.id=id;
  if(duplicate){
    const ids=new Map(page.elements.map((e,i)=>[e.id,id+'-e'+i]));
    // The compositor recognises these dependent ids on subsequent edits.
    const heading=page.headingId, next=heading&&ids.get(heading);
    if(heading&&next)for(const suffix of ['-folio','-folio-art']){
      if(ids.has(heading+suffix))ids.set(heading+suffix,next+suffix);
    }
    for(const e of page.elements){e.id=ids.get(e.id)!;if(e.photoId){const target=ids.get(e.photoId);if(target)e.photoId=target;else delete e.photoId;}}if(page.headingId)page.headingId=ids.get(page.headingId);if(page.strokes)page.strokes.forEach((stroke,i)=>stroke.id=id+'-ink'+i);}
  d.pages!.splice(d.pages!.findIndex(p=>p.id===current.id)+1,0,page);return project(d,page);
}
export function removeJournalPage(source:JournalDocument,id=journalPageId(source)){
  const d=book(source);if(d.pages!.length===1)throw new Error('请保留至少一页。');
  const index=d.pages!.findIndex(p=>p.id===id);if(index<0)throw new Error('这一页已不存在。');const removed=d.pages!.splice(index,1)[0],next=d.pages!.find(p=>p.id===d.activePageId)||d.pages![Math.min(index,d.pages!.length-1)];if(d.coverPageId===removed.id)d.coverPageId=d.pages![0].id;return project(d,next);
}
export function moveJournalPage(source:JournalDocument,delta:number){
  if(delta!==-1&&delta!==1)throw new Error('请选择向前或向后移动。');const d=book(source),i=d.pages!.findIndex(p=>p.id===d.activePageId),to=i+delta;
  if(to<0||to>=d.pages!.length)return d;const page=d.pages!.splice(i,1)[0];d.pages!.splice(to,0,page);return d;
}
export function setJournalCoverPage(source:JournalDocument){const d=book(source);d.coverPageId=d.activePageId;return d;}
