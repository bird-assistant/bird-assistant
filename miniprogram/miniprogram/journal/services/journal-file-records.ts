import {fileRoot,fileSystem,fileStat,fileNames,fileDirectory,pinJournalFile,journalFileInUse} from './journal-file-io';

export type JournalFileKind='photo'|'audio'|'video'|'book'|'export'|'backup';
export type JournalFileEntry={id:string;relative:string;name:string;kind:JournalFileKind;bytes:number;checksum:number;created:string;origin:'created'|'adopted';gone?:true};
export type FileLedger={version:1;scope:'device-journal';items:JournalFileEntry[]};
const MAX_ITEMS=500,MAX_INDEX=384*1024;
export const fileLedgerHome=()=>fileRoot()+'/journal-storage-v1';
export const fileNonce=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
export function textHash(raw:string){let h=2166136261;for(let i=0;i<raw.length;i++)h=Math.imul(h^raw.charCodeAt(i),16777619)>>>0;return h;}
const uint=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
const object=(v:any)=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:any,keys:string[])=>object(v)&&Object.keys(v).length===keys.length&&Object.keys(v).every(k=>keys.includes(k));
export function fileRelative(path:string){const prefix=fileRoot()+'/';if(!path.startsWith(prefix))throw Error('文件不在手帐保护目录，继续保留。');const relative=path.slice(prefix.length);if(relative.split('/').some(p=>!p||p==='.'||p==='..')||/[\\\x00-\x1f]/.test(relative))throw Error('文件路径无效。');return relative.replace(/^received-books-v1\/later\//,'received-books-v1/');}
export function journalFileKind(relative:string):JournalFileKind|null{
 if(/^journal-(?:images|clips)\/[a-z0-9-]{5,100}\.(jpg|png|webp|gif|bmp|heic|heif)$/.test(relative))return 'photo';
 if(/^journal-clips\/[a-z0-9-]{5,100}\.(mp4|mov)$/.test(relative))return 'video';
 if(/^journal-clips\/[a-z0-9-]{5,100}\.(mp3|m4a|aac|wav|ogg)$/.test(relative))return 'audio';
 if(/^received-books-v1\/received-[a-z0-9-]{1,100}\.birdjournal$/.test(relative))return 'book';
 if(/^readonly-exports\/journal-[a-z0-9-]{5,100}\.birdjournal$/.test(relative))return 'export';
 if(/^reading-backups-v1\/exports\/reading-[a-z0-9-]{5,100}\.birdreading$/.test(relative))return 'backup';
 return null;
}
export const originalFile=(entry:JournalFileEntry)=>fileRoot()+'/'+entry.relative;
export function recycledFile(entry:JournalFileEntry){return entry.kind==='book'?fileRoot()+'/'+entry.relative.replace('received-books-v1/','received-books-v1/later/'):fileLedgerHome()+'/recycle/'+entry.id+'.'+entry.relative.split('.').pop();}
export function validFileEntry(v:any):v is JournalFileEntry{
 return exact(v,['id','relative','name','kind','bytes','checksum','created','origin',...(v?.gone!==undefined?['gone']:[])])&&/^[a-z0-9-]{5,100}$/.test(v.id)&&journalFileKind(v.relative)===v.kind&&typeof v.name==='string'&&v.name.length<=160&&uint(v.bytes,128*1048576)&&v.bytes>0&&uint(v.checksum,0xffffffff)&&typeof v.created==='string'&&Number.isFinite(Date.parse(v.created))&&['created','adopted'].includes(v.origin)&&(v.gone===undefined||v.gone===true);
}
export function readFileJSON(path:string,limit=MAX_INDEX){const s=fileStat(path);if(!s?.isFile()||s.size<2||s.size>limit)throw Error('手帐目录不完整，文件继续保留。');const raw=fileSystem().readFileSync(path,'utf8');if(typeof raw!=='string')throw Error('手帐目录暂不可读。');return {value:JSON.parse(raw),raw};}
export function validFileLedger(v:any){return exact(v,['revision','value','checksum'])&&uint(v.revision,Number.MAX_SAFE_INTEGER)&&v.revision>0&&exact(v.value,['version','scope','items'])&&v.value.version===1&&v.value.scope==='device-journal'&&Array.isArray(v.value.items)&&v.value.items.length<=MAX_ITEMS&&v.value.items.every(validFileEntry)&&new Set(v.value.items.map((e:JournalFileEntry)=>e.id)).size===v.value.items.length&&new Set(v.value.items.map((e:JournalFileEntry)=>e.relative)).size===v.value.items.length&&v.checksum===textHash(JSON.stringify(v.value));}
export function journalFileLedger(){
 const values:Array<{revision:number;value:FileLedger}>=[];let damaged=!!fileStat(fileLedgerHome()+'/repair-v1.json')||!!fileStat(fileLedgerHome()+'/repair-v1.json.pending');const snapshots:Array<()=>void>=[];
 for(let i=0;i<2;i++){
  const path=fileLedgerHome()+'/index-'+i+'.json',pending=path+'.pending';if(fileStat(pending))damaged=true;
  const s=fileStat(path);if(!s){snapshots.push(()=>{if(fileStat(path)||fileStat(pending))throw Error('手帐目录已变化。');});continue;}
  try{const record=readFileJSON(path);if(!validFileLedger(record.value))throw Error('integrity');values.push(record.value);snapshots.push(()=>{if(fileStat(pending)||fileSystem().readFileSync(path,'utf8')!==record.raw)throw Error('手帐目录已变化。');});}catch{damaged=true;}
 }
 values.sort((a,b)=>b.revision-a.revision);return {revision:values[0]?.revision||0,value:values[0]?.value||{version:1 as const,scope:'device-journal' as const,items:[]},damaged,confirm(){if(damaged)throw Error('有手帐目录副本暂不可读，整理已暂停。');for(const check of snapshots)check();}};
}
export function writeFileLedger(value:FileLedger,revision:number){
 if(fileStat(fileLedgerHome()+'/repair-v1.json')||fileStat(fileLedgerHome()+'/repair-v1.json.pending'))throw Error('目录修复尚未结束，原件仍保留。');
 const target=fileLedgerHome()+'/index-'+revision%2+'.json',pending=target+'.pending',envelope={revision,value,checksum:textHash(JSON.stringify(value))},raw=JSON.stringify(envelope);
 if(raw.length*3>MAX_INDEX||!validFileLedger(envelope))throw Error('手帐文件目录已满，原文件仍保留。');fileDirectory(fileLedgerHome());
 try{fileSystem().writeFileSync(pending,raw,'utf8');if(fileSystem().readFileSync(pending,'utf8')!==raw)throw Error('verification');fileSystem().renameSync(pending,target);}catch{throw Error('手帐文件目录尚未完整写入，原件与旧目录保留。');}
}
export function rememberJournalFile(path:string,name:string,bytes:number,checksum:number,origin:JournalFileEntry['origin']='created'){
 const relative=fileRelative(path),kind=journalFileKind(relative);if(!kind)throw Error('这个文件的手帐归属尚未确认，继续保留。');const state=journalFileLedger();state.confirm();const old=state.value.items.find(e=>e.relative===relative);
 if(old){if(old.bytes!==bytes||old.checksum!==checksum||old.gone)throw Error('同名手帐文件已有不同记录，原文件保留。');return old;}
 const s=fileStat(path);if(!s?.isFile()||s.size!==bytes)throw Error('文件在登记时发生变化。');let id='';for(let n=0;n<20;n++){const candidate=fileNonce();if(!state.value.items.some(e=>e.id===candidate)){id=candidate;break;}}if(!id)throw Error('文件记录编号暂冲突。');
 const entry:JournalFileEntry={id,relative,name:name.slice(0,160),kind,bytes,checksum,created:new Date().toISOString(),origin};state.confirm();writeFileLedger({...state.value,items:[...state.value.items,entry]},state.revision+1);return entry;
}
export function journalFilePlacement(entry:JournalFileEntry){const original=originalFile(entry),recycled=recycledFile(entry),a=fileStat(original),b=fileStat(recycled);if(a&&b)return {state:'collision' as const,path:''};const s=a||b;if(!s)return {state:'missing' as const,path:''};if(!s.isFile()||s.size!==entry.bytes)return {state:'changed' as const,path:''};return {state:a?'active' as const:'recycled' as const,path:a?original:recycled};}
type Marker={version:1;scope:'device-journal';id:string;created:string};
export function journalSendMarkers(){
 const home=fileLedgerHome()+'/sending',names=fileNames(home);if(names.length>200)throw Error('手帐发送保留记录过多，暂不能整理。');const result:Array<{path:string;value:Marker;raw:string}>=[];
 for(const name of names){if(!/^[a-z0-9-]+\.json$/.test(name))throw Error('手帐发送记录暂不可读，文件继续保留。');const path=home+'/'+name,record=readFileJSON(path,2048),v=record.value;if(!exact(v,['value','checksum'])||!exact(v.value,['version','scope','id','created'])||v.value.version!==1||v.value.scope!=='device-journal'||!/^[a-z0-9-]{5,100}$/.test(v.value.id)||!Number.isFinite(Date.parse(v.value.created))||v.checksum!==textHash(JSON.stringify(v.value)))throw Error('手帐发送记录校验失败，文件继续保留。');result.push({path,value:v.value,raw:record.raw});}return result;
}
export function assertJournalFileIdle(path:string){
 if(journalFileInUse(path))throw Error('文件仍在查看、复制或系统发送中，请先结束后重试。');
 let relative:string;try{relative=fileRelative(path);}catch{return;}const state=journalFileLedger();state.confirm();const e=state.value.items.find(v=>v.relative===relative);if(e&&(journalFileInUse(originalFile(e))||journalFileInUse(recycledFile(e))||journalSendMarkers().some(m=>m.value.id===e.id)))throw Error('这份手帐仍在使用或系统发送结果待确认。');
}
export function beginJournalFileSend(entry:JournalFileEntry,path:string){
 const state=journalFileLedger();state.confirm();const latest=state.value.items.find(e=>e.id===entry.id);if(!latest||JSON.stringify(latest)!==JSON.stringify(entry)||journalFilePlacement(latest).path!==path)throw Error('手帐文件已变化，请重新打开后发送。');
 const dir=fileLedgerHome()+'/sending';fileDirectory(dir);let marker='';for(let i=0;i<20;i++){const path=dir+'/'+fileNonce()+'.json';if(!fileStat(path)){marker=path;break;}}if(!marker)throw Error('发送保留编号暂冲突。');const value:Marker={version:1,scope:'device-journal',id:entry.id,created:new Date().toISOString()},raw=JSON.stringify({value,checksum:textHash(JSON.stringify(value))});
 fileSystem().writeFileSync(marker,raw,'utf8');if(fileSystem().readFileSync(marker,'utf8')!==raw)throw Error('系统发送保留尚未确认，文件仍保留。');const release=pinJournalFile(path);let held=true;
 return()=>{if(!held)return;held=false;release();try{fileSystem().unlinkSync(marker);}catch{/* Keep an uncertain marker across restart. */}};
}
export function acknowledgeJournalSend(id:string){const state=journalFileLedger();state.confirm();const entry=state.value.items.find(e=>e.id===id);if(!entry||journalFileInUse(originalFile(entry))||journalFileInUse(recycledFile(entry)))throw Error('系统仍在使用文件，请先结束发送界面。');const markers=journalSendMarkers().filter(m=>m.value.id===id);for(const marker of markers)if(fileSystem().readFileSync(marker.path,'utf8')!==marker.raw)throw Error('发送保留记录已变化。');for(const marker of markers)fileSystem().unlinkSync(marker.path);return markers.length;}
