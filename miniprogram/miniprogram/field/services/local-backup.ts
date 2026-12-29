import {PostDraft,checked as checkDraft,readPostDrafts,mergedPostShelf} from '../../services/post-draft';
import {RecognitionResult,RecognitionCandidate,parseRecognitionResult} from '../../services/recognition';
import {Observation,localRepository,createRepository,isSampleObservation} from '../../services/repository';
import {mediaElement} from '../../services/journal-media-model';
import {copy,JournalDocument,journalMedia,readJournals,uid,validJournalCollection} from '../../services/journal-model';
import {restoreEditorHistory} from '../../services/journal-storage';
import {updateJournalShelf} from '../../services/journal-shelf';
import {notifyJournalChanges} from '../../services/journal-events';
import {readSavedPlaces,SavedPlace,validSavedPlaces} from '../../services/saved-places';
import {checksum,commitProtectedData,protectedDirectory} from '../../services/protected-local-data';
import {notesArchive,validNotesArchive,mergeNotesArchive,NotesArchive} from './notes-backup';

const MAGIC='BIRDBK01',CHUNK=256*1024,MAX_MEDIA=64*1024*1024,MAX_METADATA=6*1024*1024;
type Media={id:string;size:number;extension?:string};
interface Manifest {kind:'bird-assistant-local-backup';version:1|2|3|4|5|6|7;posts?:PostDraft[];observations?:Observation[];created:string;places:SavedPlace[];journals:JournalDocument[];media:Media[];notes?:NotesArchive['notes'];folders?:NotesArchive['folders'];}
export type BackupInfo={posts?:number;observations?:number;places:number;journals:number;notes:number;folders:number;photos:number;bytes:number;created:string;};
export type Work={manual?:boolean;android?:boolean;includePosts?:boolean;restorePosts?:boolean;observationIds?:string[];restoreObservations?:boolean;current?:()=>boolean;progress?:(message:string)=>void;includeNotes?:boolean;includePlaces?:boolean;prepareJournals?:(incoming:JournalDocument[])=>Promise<void>;applyJournals?:(incoming:JournalDocument[],existing:JournalDocument[])=>JournalDocument[]};
const running=(work:Work)=>{if(work.current&&!work.current())throw new Error('备份操作已暂停。');};
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const localPath=(path:string)=>path.startsWith(wx.env.USER_DATA_PATH+'/')||/^wxfile:\/\//.test(path);
const packaged=(path:string)=>/^\/journal\/assets\/papers\/[a-z-]+-(portrait|landscape|square)\.jpg$/.test(path)||/^\/assets\/[A-Za-z0-9_./-]+$/.test(path)&&!path.split('/').some(part=>part==='..'||part==='.');
const token=(id:string)=>'bird-backup:'+id;
const u32=(value:number)=>{const buffer=new ArrayBuffer(4);new DataView(buffer).setUint32(0,value,true);return buffer;};
import {utf8Length as utf8Bytes} from '../../services/protected-local-data';
export {utf8Bytes};
function fsForBackup(){const fs=wx.getFileSystemManager();if(typeof fs.readFileSync!=='function'||typeof fs.appendFileSync!=='function')throw new Error('当前微信不支持完整文件备份，请更新微信后重试。');return fs;}
function exact(fs:WechatMiniprogram.FileSystemManager,path:string,position:number,length:number){
  const result=fs.readFileSync(path,undefined,position,length);if(!(result instanceof ArrayBuffer)||result.byteLength!==length)throw new Error('备份文件不完整，原资料未更改。');return result;
}
function size(fs:WechatMiniprogram.FileSystemManager,path:string){const stat=fs.statSync(path) as WechatMiniprogram.Stats;if(!stat.isFile())throw new Error('请选择完整的羽迹备份文件。');return stat.size;}
// Preserve the result, without credentials, frame session, EXIF, or publication metadata.
function resultCopy(a:RecognitionResult){
  if(!a||!['photo','audio'].includes(a.kind)||!Array.isArray(a.subjects)||!Array.isArray(a.candidates))throw Error('识别结果格式不完整。');
  const candidate=(c:RecognitionCandidate)=>({rank:c.rank,species_id:c.speciesId,scientific_name:c.scientificName,
    common_name_zh:c.name,score:c.score,score_type:c.scoreType,mapped:c.mapped});
  return parseRecognitionResult(JSON.stringify({analysis_id:a.analysisId,model:{name:a.model.name,backend:a.model.backend,
    details:{revision:a.model.revision,catalog_version:a.model.catalogVersion}},state:a.state,policy:{reason:a.reason,score_type:a.example?'mock':undefined},
    candidates:a.candidates.map(candidate),subjects:a.subjects.map(s=>({rank:s.rank,state:s.state,reason:s.reason,bbox:s.box,candidates:s.candidates.map(candidate)}))}),a.kind);
}
function postCopy(raw:PostDraft,media:(path:string)=>string):PostDraft {
  const d=checkDraft(raw);
  if(!d.id||typeof d.id!=='string'||d.id.length>160||d.title.length>500||d.body.length>50000||d.missingMedia)throw Error('帖子草稿不完整，请在草稿箱检查文字与素材。');
  const images=d.images.map(img=>{
    if(!img.path||img.id.length>160||img.label.length>200)throw Error('帖子草稿有未保存的素材，请重新选择后再备份。');
    return {id:img.id,kind:img.kind,label:img.label,path:media(img.path),manualCamera:img.manualCamera,fileMetadata:img.fileMetadata};
  });
  return {version:2,id:d.id,createdAt:typeof d.createdAt==='string'?d.createdAt:undefined,updatedAt:typeof d.updatedAt==='string'?d.updatedAt:undefined,
    title:d.title,body:d.body,images,activeAttachment:images.find(i=>i.id===d.activeAttachment)?.id,writing:d.writing};
}
function portableRecord(o:Observation,results=false):Observation {
 const {id,birdName,notes,imagePath,source,createdAt,observedAt,observedDate,timePrecision,timeSource,placeName,placeSource,mediaKind,mediaName}=o;
 if(!['photo','video','audio'].includes(mediaKind||'photo')||mediaName!==undefined&&typeof mediaName!=='string'||!Number.isFinite(Date.parse(createdAt)))throw Error('观察信息不完整，未导入。');
 return {id,birdName,notes,imagePath,source,createdAt,observedAt,observedDate,timePrecision,timeSource,placeName,placeSource,mediaKind,mediaName,...(results&&o.analysis?{analysis:resultCopy(o.analysis)}:{}),visibility:'private',sync:'local-only'};
}
function documents(journal:JournalDocument){
  restoreEditorHistory(journal);
  return [journal,...(journal.editHistory?.past||[]).map(s=>s.document),...(journal.editHistory?.future||[]).map(s=>s.document)];
}
function remap(journals:JournalDocument[],replace:(src:string)=>string){for(const j of journals)for(const d of documents(j)){
  // Covers and previews are regenerable. Every original photo, including Undo/Redo-only photos, is retained.
  delete (d as JournalDocument&{cover?:string}).cover;
  for(const image of journalMedia(d))if(image.src&&!packaged(image.src))image.src=replace(image.src);
}}
function inspect(path:string){
  const fs=fsForBackup(),total=size(fs,path);if(total<16||total>MAX_MEDIA+MAX_METADATA+65536)throw new Error('备份文件大小不符合限制，原资料未更改。');
  const magic=fs.readFileSync(path,'utf8',0,8);if(magic!==MAGIC)throw new Error('这不是可识别的羽迹备份文件。');
  const length=new DataView(exact(fs,path,8,4)).getUint32(0,true);if(!length||length>MAX_METADATA||16+length>total)throw new Error('备份目录不完整。');
  const bytes=exact(fs,path,12,length),stored=new DataView(exact(fs,path,12+length,4)).getUint32(0,true);
  if(checksum(new Uint8Array(bytes))!==stored)throw new Error('备份目录校验失败。');
  const text=fs.readFileSync(path,'utf8',12,length);if(typeof text!=='string')throw new Error('备份目录无法读取。');
  let m:Manifest;try{m=JSON.parse(text);}catch{throw new Error('备份目录格式不完整。');}
  if(m.kind!=='bird-assistant-local-backup'||![1,2,3,4,5,6,7].includes(m.version)||typeof m.created!=='string'||!Number.isFinite(Date.parse(m.created))
    ||!validSavedPlaces({version:1,items:m.places})||!validJournalCollection(m.journals)||!Array.isArray(m.media)||m.media.length>4096
    ||!m.media.every(e=>e&&/^media-[0-9]+$/.test(e.id)&&Number.isSafeInteger(e.size)&&e.size>0&&e.size<=MAX_MEDIA&&(m.version<5||typeof e.extension==='string'&&/^\.(jpg|png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/.test(e.extension)))
    ||new Set(m.media.map(e=>e.id)).size!==m.media.length)throw new Error('备份目录包含无法读取的资料，原资料未更改。');
  if(m.version>=4&&!validNotesArchive(m))throw new Error('备份笔记或文件夹格式不完整，原资料未更改。');
  if(m.version<5&&m.journals.some(j=>documents(j).some(d=>[d,...(d.pages||[])].some(p=>p.elements.some(e=>mediaElement(e.type))))))throw Error('音视频手帐需要新版完整备份文件。');
  if(m.version>=5){const mediaByToken=new Map(m.media.map(e=>[token(e.id),e]));for(const journal of m.journals)for(const doc of documents(journal))for(const page of [doc,...(doc.pages||[])])for(const clip of page.elements.filter(e=>mediaElement(e.type))){const entry=mediaByToken.get(clip.src);if(!entry||entry.extension!=='.'+clip.media!.format)throw Error('备份音视频格式与目录不符，原资料未更改。');}}
  const lookup=new Set(m.media.map(e=>token(e.id))),referenced=new Set<string>();
  remap(m.journals,src=>{if(!lookup.has(src))throw new Error('备份素材引用异常，恢复失败。');referenced.add(src);return src;});
  if(m.version===7){
    if(!Array.isArray(m.posts)||m.posts.length>500||new Set(m.posts.map(p=>p.id)).size!==m.posts.length)throw Error('帖子目录格式不正确。');
    m.posts=m.posts.map(p=>postCopy(p,src=>{if(!lookup.has(src))throw Error('帖子素材引用无效。');referenced.add(src);return src;}));
  }else if(m.posts!==undefined)throw Error('备份版本不支持帖子草稿。');
  if(m.version>=6){
    if(!Array.isArray(m.observations))throw Error('观察目录缺失。');
    const records=createRepository({read:()=>({version:1,records:m.observations}),write:()=>{}}).list();
    if(records.length>4096||new Set(records.map(o=>o.id)).size!==records.length)throw Error('观察目录有重复或超出限制。');
    m.observations=records.map(o=>{
      if(!lookup.has(o.imagePath))throw Error('观察原件引用不完整，未导入。');
      referenced.add(o.imagePath);return portableRecord(o,m.version===7);
    });
  }else if(m.observations!==undefined)throw Error('原备份版本不支持观察，未导入。');
  if(referenced.size!==m.media.length)throw new Error('备份包含未关联的文件，未导入。');
  const expected=16+length+m.media.reduce((sum,e)=>sum+e.size+4,0);if(expected!==total||m.media.reduce((sum,e)=>sum+e.size,0)>MAX_MEDIA)throw new Error('备份素材数据不完整。');
  return {fs,m,total,start:16+length};
}
export function inspectLocalBackup(path:string):BackupInfo {const v=inspect(path);return {...(v.m.posts?{posts:v.m.posts.length}:{}),...(v.m.observations?{observations:v.m.observations.length}:{}),places:v.m.places.length,journals:v.m.journals.length,notes:v.m.version>=4?v.m.notes!.length:0,folders:v.m.version>=4?v.m.folders!.length:0,photos:v.m.media.length,bytes:v.total,created:v.m.created};}

/** Streaming frames avoid building a base64 archive in the mini-program's JS heap. */
export function planBackup(ids:string[],work:Work={},large=false){
  running(work);const fs=fsForBackup(),all=readJournals(),selected=new Set(ids);
  if(selected.size!==ids.length||ids.some(id=>!all.some(j=>j.id===id)))throw new Error('手帐列表已变化，请重新打开备份页。');
  const journals=copy(all.filter(j=>selected.has(j.id))),places=work.includePlaces===false?[]:readSavedPlaces(),sources=new Map<string,Media>();
  const chosen=new Set(work.observationIds||[]),observations=chosen.size?localRepository().list().filter(o=>!isSampleObservation(o)&&chosen.has(o.id)).map(o=>portableRecord(o,true)):[];
  if(observations.length!==chosen.size)throw Error('观察列表已变化，请重新打开备份。');
  const keep=(src:string)=>{
    if(work.android&&/\.(gif|bmp|heic|heif)$/i.test(src))throw Error('安卓暂不支持部分图片格式。请取消对应手帐后分批导出，另用普通备份保留原件。');
    if(!localPath(src))throw new Error('含未保存的素材，请先打开并保存这份手帐，再重试备份。');
    if(!sources.has(src)){let bytes=0;try{bytes=size(fs,src);}catch{throw new Error('有素材读取失败，无法生成备份。');}
      if(!bytes)throw new Error('有素材文件为空，无法生成备份。');sources.set(src,{id:'media-'+sources.size,size:bytes,extension:/\.(png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)$/i.exec(src)?.[0].toLowerCase()||'.jpg'});}return token(sources.get(src)!.id);};
  const posts=work.includePosts?readPostDrafts().map(d=>postCopy(d,keep)):[];
  if(posts.length>500)throw Error('帖子草稿超过单份备份上限。');
  const complete=posts.length>0||observations.some(o=>!!o.analysis);
  remap(journals,keep);for(const o of observations)o.imagePath=keep(o.imagePath);
  const mediaBytes=Array.from(sources.values()).reduce((sum,e)=>sum+e.size,0);
  if(large&&mediaBytes>224*1048576)throw Error('单项素材超过电脑接收上限 224 MiB。未发送，请保留原稿。');
  if(!large&&mediaBytes>MAX_MEDIA)throw new RangeError('素材超过 64 MiB。请用「扫码传到电脑」自动分批，或减少所选内容。');
  const archive=work.includeNotes===false?{notes:[],folders:[]}:notesArchive();
  const notes=work.android?{...archive,notes:archive.notes.filter(n=>!n.deletedAt)}:archive,hasNotes=!!(notes.notes.length||notes.folders.length);
  if(work.android&&!observations.length&&!journals.length&&!places.length&&!notes.notes.length)throw Error('没有可迁移的项目，请选择观察、手帐、笔记或收藏地点。');
  const manifest:Manifest={kind:'bird-assistant-local-backup',...(complete?{posts,observations}:observations.length?{observations}:{}),version:complete?7:observations.length?6:journals.some(j=>documents(j).some(d=>[d,...(d.pages||[])].some(p=>p.elements.some(e=>mediaElement(e.type)))))?5:hasNotes?4:journals.some(j=>documents(j).some(d=>d.version===2))?3:journals.some(j=>documents(j).some(d=>d.backgroundImage))?2:1,created:new Date().toISOString(),places,journals,media:Array.from(sources.values()),...((complete||observations.length||hasNotes||journals.some(j=>documents(j).some(d=>[d,...(d.pages||[])].some(p=>p.elements.some(e=>mediaElement(e.type))))))?notes:{})},text=JSON.stringify(manifest),length=utf8Bytes(text);
  if(length>MAX_METADATA)throw new RangeError('所选手帐目录过大，请分批导出。');
  if(sources.size>4096)throw new RangeError('素材数量过多，请分批导出。');
  return {text,length,sources,bytes:16+length+mediaBytes+sources.size*4,count:ids.length};
}
export type Plan=ReturnType<typeof planBackup>;

// The receiver gets standard, independently readable BIRDBK01 files. Keep all
// pages, history and references of one journal in the same file.
export function batches(ids:string[],work:Work){
  const result:Plan[]=[];
  const units=ids.map(id=>({id,kind:'book'} as const)) as Array<{id:string;kind:'book'|'record'|'other'}>;
  for(const id of work.observationIds||[])units.push({id,kind:'record'});
  if(work.includePosts||work.includeNotes||work.includePlaces)units.push({id:'',kind:'other'});
  function split(items:typeof units){
    const books=items.filter(x=>x.kind==='book').map(x=>x.id);
    const extra=items.some(x=>x.kind==='other');
    const opts={...work,observationIds:items.filter(x=>x.kind==='record').map(x=>x.id),
      includeNotes:extra&&work.includeNotes,includePlaces:extra&&work.includePlaces,includePosts:extra&&work.includePosts};
    try{result.push(planBackup(books,opts));}
    catch(error){
      if(!(error instanceof RangeError))throw error;
      if(items.length===1){result.push(planBackup(books,opts,true));return;}
      const mid=Math.ceil(items.length/2);
      split(items.slice(0,mid));split(items.slice(mid));
    }
  }
  if(!units.length)throw Error('请选择资料。');
  split(units);
  if(result.reduce((n,v)=>n+v.count,0)!==ids.length)throw Error('手帐数量不一致，请重新打开。');
  return result;
}
export function journalSize(j:JournalDocument,cache:Map<string,number>){
  let bytes=0;
  const seen=new Set<string>(),fs=wx.getFileSystemManager();
  for(const d of documents(copy(j)))for(const image of journalMedia(d)){
    const src=image.src;
    if(!src||packaged(src)||seen.has(src))continue;
    if(!cache.has(src))cache.set(src,size(fs,src));
    bytes+=cache.get(src)!;seen.add(src);
  }
  return bytes;
}
// JSCore in WeChat does not always provide TextEncoder.
function encoded(text:string,length:number){
  const out=new Uint8Array(length);let i=0;
  for(const c of text){
    const n=c.codePointAt(0)!;
    if(n<128)out[i++]=n;
    else{
      if(n<2048)out[i++]=192|(n>>6);
      else{
        if(n<65536)out[i++]=224|(n>>12);
        else{out[i++]=240|(n>>18);out[i++]=128|((n>>12)&63);}
        out[i++]=128|((n>>6)&63);
      }
      out[i++]=128|(n&63);
    }
  }
  if(i!==length)throw Error('目录字节数不一致。');
  return out;
}
export async function streamPlan(plan:Plan,work:Work,send:(bytes:Uint8Array,index:number)=>Promise<void>){
  const fs=fsForBackup(),root=protectedDirectory();
  let buffer=new Uint8Array(CHUNK),used=0,index=0,total=0;
  const check=()=>{running(work);if(protectedDirectory()!==root)throw Error('本机账号已变化，请重新打开。');};
  async function emit(b:Uint8Array){
    check();await send(b,index++);check();total+=b.length;
  }
  async function write(data:Uint8Array){
    for(let offset=0;offset<data.length;){
      check();const n=Math.min(CHUNK-used,data.length-offset);
      buffer.set(data.subarray(offset,offset+n),used);used+=n;offset+=n;
      if(used===CHUNK){await emit(buffer);buffer=new Uint8Array(CHUNK);used=0;}
    }
  }
  const word=(x:number)=>write(new Uint8Array(u32(x)));
  const meta=encoded(plan.text,plan.length);
  await write(encoded(MAGIC,8));await word(meta.length);await write(meta);await word(checksum(meta));
  for(const src of plan.sources.keys()){
    const item=plan.sources.get(src)!;let hash=2166136261;
    for(let pos=0;pos<item.size;pos+=CHUNK){
      check();const chunk=new Uint8Array(exact(fs,src,pos,Math.min(CHUNK,item.size-pos)));
      hash=checksum(chunk,hash);await write(chunk);
    }
    if(size(fs,src)!==item.size)throw Error('素材大小变化，请重试。');
    await word(hash);
  }
  if(used)await emit(buffer.slice(0,used));
  if(total!==plan.bytes)throw Error('备份长度不一致。');
}

export async function exportLocalBackup(ids:string[],work:Work={}):Promise<{path:string;info:BackupInfo}>{
  const plan=planBackup(ids,work),fs=fsForBackup();
  const folder=protectedDirectory()+'/exports',path=folder+(work.manual?'/yuji-manual-':'/bird-assistant-')+uid()+'.birdbackup';
  try{fs.mkdirSync(folder,true);}catch{}
  let started=false;
  try{
    await streamPlan(plan,work,async(bytes,i)=>{
      if(!i){
        try{fs.statSync(path);throw Error('备份同名，请重试。');}catch(e){if(!/ENOENT|not exist|no such file/i.test(String((e as any)?.errMsg||(e as any)?.message||e)))throw e;}
        started=true;fs.writeFileSync(path,bytes.buffer as ArrayBuffer);
      }else fs.appendFileSync(path,bytes.buffer as ArrayBuffer);
      work.progress?.('正在生成 '+Math.min(100,Math.round((i+1)*CHUNK/plan.bytes*100))+'%');await pause();
    });
    running(work);return {path,info:inspectLocalBackup(path)};
  }catch(error){
    if(started)try{fs.unlinkSync(path);}catch{}
    if(/maximum size|storage limit|quota|space left|ENOSPC/i.test(String((error as any)?.errMsg||(error as any)?.message||error)))
      throw Error('微信本机文件空间不足。请用「扫码传到电脑」，无需在微信内生成整份副本。原件保留。');
    throw error;
  }
}

/** Validate and stage all photos first, then commit both collections in one protected snapshot. */
export async function restoreLocalBackup(path:string,work:Work={}):Promise<{posts?:number;observations?:number;places:number;journals:number;copies:number;notes:number;folders:number;noteCopies:number}>{
  running(work);const {fs,m,start}=inspect(path),folder=protectedDirectory()+'/restored-'+uid(),staged:string[]=[],mapping=new Map<string,string>();let position=start,committed=false;
  try{
    if(m.posts?.length&&!work.restorePosts)throw Error('请确认恢复私人帖子草稿。');
    if(m.observations?.length&&!work.restoreObservations)throw Error('请在本机备份页确认恢复私人观察。');
    if(m.media.length)fs.mkdirSync(folder,true);let index=0;
    for(const entry of m.media){
      const target=folder+'/'+entry.id+(entry.extension||'.jpg');staged.push(target);fs.writeFileSync(target,new ArrayBuffer(0));let hash=2166136261;work.progress?.('正在校验并恢复素材 '+(++index)+' / '+m.media.length);
      for(let offset=0;offset<entry.size;offset+=CHUNK){running(work);const bytes=exact(fs,path,position,Math.min(CHUNK,entry.size-offset));position+=bytes.byteLength;hash=checksum(new Uint8Array(bytes),hash);fs.appendFileSync(target,bytes);await pause();}
      const expected=new DataView(exact(fs,path,position,4)).getUint32(0,true);position+=4;if(hash!==expected)throw new Error('备份素材校验失败。');mapping.set(token(entry.id),target);
    }
    running(work);remap(m.journals,src=>{const target=mapping.get(src);if(!target)throw new Error('备份素材缺失。');return target;});
    if(work.prepareJournals)await work.prepareJournals(m.journals);running(work);
    const places=readSavedPlaces(),journals=readJournals(),ids=new Set(journals.map(j=>j.id));let addedPlaces=0,copies=0;
    for(const p of m.places){if(places.some(old=>Math.abs(old.latitude-p.latitude)<.00001&&Math.abs(old.longitude-p.longitude)<.00001))continue;
      const restored={...p,id:places.some(old=>old.id===p.id)?uid():p.id};places.push(restored);addedPlaces++;}
    if(!work.applyJournals)for(const j of m.journals){if(ids.has(j.id)){const id=uid();for(const doc of documents(j))doc.id=id;j.title+='（恢复副本）';copies++;}ids.add(j.id);journals.push(j);}

    const finalJournals=work.applyJournals?work.applyJournals(m.journals,journals):journals;running(work);
    const incoming=m.observations||[],existing=incoming.length?localRepository().list():[];
    const recordIds=new Set(existing.map(o=>o.id)),links=new Map<string,string>();
    for(const o of incoming){
      o.imagePath=mapping.get(o.imagePath)!;
      if(recordIds.has(o.id)){const before=o.id;o.id='restored-'+uid();links.set(before,o.id);}
      recordIds.add(o.id);
    }
    const merged=m.version>=4?mergeNotesArchive(notesArchive(),{notes:m.notes!.map(n=>({...n,observationId:links.get(n.observationId)||n.observationId})),folders:m.folders!}):null;
    const posts=m.posts?.length?mergedPostShelf(m.posts.map(d=>postCopy(d,path=>mapping.get(path)!))):null;
    commitProtectedData({...(posts?{posts}:{}),...(incoming.length?{observations:{version:1,records:[...incoming,...existing]}}:{}),places:{version:1,items:places},journals:finalJournals,...(merged?{notes:{version:1,items:merged.notes},folders:{version:1,items:merged.folders}}:{})});committed=true;
    for(const journal of m.journals)updateJournalShelf(journal);notifyJournalChanges();
    return {...(m.posts?{posts:m.posts.length}:{}),...(incoming.length?{observations:incoming.length}:{}),places:addedPlaces,journals:m.journals.length,copies,notes:merged?.addedNotes||0,folders:merged?.addedFolders||0,noteCopies:merged?.noteCopies||0};
  }finally{if(!committed){for(const file of staged)try{fs.unlinkSync(file);}catch{}if(staged.length)try{fs.rmdirSync(folder);}catch{}}}
}
