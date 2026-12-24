import {spaceStorage} from '../../services/local-space';
import {JournalDocument,journalContent,journalMedia,validJournal,readJournals,uid} from '../../services/journal-model';
import {journalPageId,switchJournalPage} from '../../services/journal-book';
import {deleteJournalState,saveJournalState,restoreEditorHistory} from '../../services/journal-storage';
import {deleteWritingScope} from '../../services/writing-history';
import {fileRoot,fileStat,fileSystem,fileDirectory,journalDocumentInUse} from './journal-file-io';
import {textHash} from './journal-file-records';

type TrashEntry={id:string;document:JournalDocument;created:string};
type Envelope={version:1;revision:number;values:{journals:TrashEntry[]};checksum:number};
export type TrashAction={id:string;title:string;operation:'recycle'|'restore'|'copy'|'purge'};
const actions=new WeakMap<TrashAction,{entry:TrashEntry;signature:string}>();
const home=()=>fileRoot()+'/journal-trash-v1';
const nativeKey=(i:number)=>'bird-assistant.journal.trash.v1.'+i;
const durableFiles=()=>{try{const fs=wx.getFileSystemManager();return typeof fs.statSync==='function'&&typeof fs.readFileSync==='function'&&typeof fs.writeFileSync==='function'&&typeof fs.renameSync==='function';}catch{return false;}};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const same=(v:unknown)=>JSON.stringify(v);
export function journalTrash(){
 const valid:Envelope[]=[];let damaged=false;
 for(let i=0;i<2;i++){
  const files=durableFiles(),path=files?home()+'/records-'+i+'.json':'';let raw:unknown;
  try{if(files){if(fileStat(path+'.pending'))damaged=true;const stat=fileStat(path);if(!stat)continue;if(!stat.isFile()||stat.size>4*1048576)throw Error('size');raw=fileSystem().readFileSync(path,'utf8');}else{const value=spaceStorage.getStorageSync(nativeKey(i));if(value===''||value==null)continue;raw=typeof value==='string'?value:JSON.stringify(value);}if(typeof raw!=='string')throw Error('format');const v=JSON.parse(raw);
   if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<1||!v.values||Object.keys(v.values).join()!=='journals'||!Array.isArray(v.values.journals)||v.values.journals.length>40||v.checksum!==textHash(JSON.stringify(v.values))||!v.values.journals.every((e:any)=>e&&typeof e.id==='string'&&e.id.length<120&&validJournal(e.document)&&Number.isFinite(Date.parse(e.created))))throw Error('integrity');
   for(const e of v.values.journals)restoreEditorHistory(e.document);if(new Set(v.values.journals.map((e:TrashEntry)=>e.id)).size!==v.values.journals.length)throw Error('duplicates');valid.push(v);
  }catch{damaged=true;}
 }
 valid.sort((a,b)=>b.revision-a.revision);if(!valid.length&&damaged)throw Error('原稿回收站读取失败。');
 return {revision:valid[0]?.revision||0,items:valid[0]?.values.journals||[],damaged};
}
function write(items:TrashEntry[],revision:number){
 if(items.length>40)throw Error('原稿回收站已有 40 份，请先恢复或核对整理。');const values={journals:items},record:Envelope={version:1,revision,values,checksum:textHash(JSON.stringify(values))},raw=JSON.stringify(record);
 if(raw.length*3>(durableFiles()?4*1048576:900000))throw Error('原稿回收站空间不足，原手帐未移除。');if(!durableFiles()){spaceStorage.setStorageSync(nativeKey(revision%2),record);const checked=spaceStorage.getStorageSync(nativeKey(revision%2));if(JSON.stringify(checked)!==JSON.stringify(record))throw Error('原稿回收站写入未确认，原手帐保留。');return;}fileDirectory(home());const path=home()+'/records-'+revision%2+'.json',pending=path+'.pending';
 try{fileSystem().writeFileSync(pending,raw,'utf8');if(fileSystem().readFileSync(pending,'utf8')!==raw)throw Error('verification');fileSystem().renameSync(pending,path);}catch{throw Error('原稿回收站未完整写入，原手帐与旧目录保留。');}
}
export function prepareJournalTrash(id:string,operation:TrashAction['operation']):TrashAction{
 const state=journalTrash();if(state.damaged)throw Error('回收站目录读取失败，整理已暂停。');
 const document=operation==='recycle'?readJournals().find(d=>d.id===id):state.items.find(e=>e.id===id)?.document;
 if(!document)throw Error('这份原稿已变化，请刷新后核对。');if(journalDocumentInUse(document.id))throw Error('这份手帐仍在阅读中，请先离开阅读页。');
 let trashId='';if(operation==='recycle'){for(let n=0;n<20;n++){const candidate='trash-'+uid();if(!state.items.some(e=>e.id===candidate)){trashId=candidate;break;}}if(!trashId)throw Error('回收站编号暂冲突，原稿未移除。');}const entry=operation==='recycle'?{id:trashId,document:clone(document),created:new Date().toISOString()}:clone(state.items.find(e=>e.id===id)!);
 const token=Object.freeze({id,title:document.title,operation});actions.set(token,{entry,signature:same(document)});return token;
}
export function applyJournalTrash(token:TrashAction){
 const value=actions.get(token);actions.delete(token);if(!value)throw Error('请重新核对原稿并确认。');const state=journalTrash();if(state.damaged)throw Error('回收站目录读取失败。');if(journalDocumentInUse(value.entry.document.id))throw Error('原稿正在阅读中。');
 if(token.operation==='recycle'){
  const actual=readJournals().find(d=>d.id===token.id);if(!actual||same(actual)!==value.signature)throw Error('原稿在确认后已变化，请重新核对。');
  // Save the entire original/history first. A failed removal leaves two copies, never zero.
  write([value.entry,...state.items],state.revision+1);deleteJournalState(actual.id);return {id:actual.id,copied:false,trashId:value.entry.id};
 }
 const entry=state.items.find(e=>e.id===token.id);if(!entry||same(entry.document)!==value.signature)throw Error('回收站原稿已变化，请重新核对。');
 const remaining=state.items.filter(e=>e.id!==entry.id);
 if(token.operation==='purge'){
  // Explicit purge compacts both complete snapshots; media remain independently reference-protected.
  write(remaining,state.revision+1);write(remaining,state.revision+2);if(!readJournals().some(d=>d.id===entry.document.id))try{deleteWritingScope('journal',entry.document.id);}catch{/* Preserve uncertain AI history rather than touching another scope. */}return {id:entry.document.id,copied:false};
 }
 const exists=readJournals().some(d=>d.id===entry.document.id);if(exists&&token.operation!=='copy')throw Error('已有同编号手帐，请选择「恢复为副本」。');
 let document=clone(entry.document);const copied=token.operation==='copy';
 if(copied){let id='';const existing=new Set(readJournals().map(d=>d.id));for(let n=0;n<20;n++){const candidate='restored-'+uid();if(!existing.has(candidate)){id=candidate;break;}}if(!id)throw Error('恢复副本编号冲突。');const convert=(d:JournalDocument)=>{const next=d.version===1&&d.playback?switchJournalPage(d,journalPageId(d)):journalContent(d);next.id=id;return next;},history=restoreEditorHistory(document);document=convert(document);document.title=(document.title+'（恢复副本）').slice(0,1000);document.editHistory={...history,past:history.past.map(s=>({...s,document:convert(s.document)})),future:history.future.map(s=>({...s,document:convert(s.document)}))};}
 const history=restoreEditorHistory(document);saveJournalState(document,history,false);
 try{write(remaining,state.revision+1);write(remaining,state.revision+2);}catch{throw Error('手帐已恢复到列表，回收站目录尚未完整更新；已恢复的内容保留，请刷新核对。');}
 return {id:document.id,copied};
}
export function journalTrashMedia(){return journalTrash().items.reduce<string[]>((all,e)=>all.concat(journalMedia(e.document).map(e=>e.src)),[]);}
