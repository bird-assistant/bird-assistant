import {spaceStorage,userRoot,privateSpace} from './local-space';
/** Original records live in user files; wx storage is a compatibility mirror, never the only copy. */
export type ProtectedKind='places'|'journals'|'notes'|'folders'|'observations'|'posts';
type Vault={version:1;revision:number;values:Partial<Record<ProtectedKind,unknown>>;checksum:number;extras?:Partial<Record<'notes'|'folders',unknown>>;extraChecksum?:number;observations?:unknown;observationChecksum?:number;posts?:unknown;postChecksum?:number};
export class ProtectedWriteError extends Error {constructor(public readonly cause:unknown){super('本地资料保存失败。');this.name='ProtectedWriteError';}}
const keys:Record<ProtectedKind,string>={posts:'bird-assistant.post-drafts.v3',observations:'bird-assistant.records.v1',places:'bird-assistant.saved-places.v1',journals:'bird-assistant.journals.v1',notes:'bird-assistant.field-notes.v1',folders:'bird-assistant.note-folders.v1'};
export const protectedDirectory=()=>userRoot()+'/bird-assistant-originals';
export function checksum(bytes:Uint8Array,initial=2166136261){let hash=initial;for(let i=0;i<bytes.length;i++)hash=Math.imul(hash^bytes[i],16777619)>>>0;return hash;}
export function utf8Length(value:string){let size=0;for(const c of value){const n=c.codePointAt(0)!;size+=n<128?1:n<2048?2:n<65536?3:4;}return size;}
function stringChecksum(value:string){let hash=2166136261;for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619)>>>0;return hash;}
function fileSystem(){
  if(!userRoot()||typeof wx.getFileSystemManager!=='function')return null;
  const fs=wx.getFileSystemManager();return typeof fs.readFileSync==='function'&&typeof fs.writeFileSync==='function'&&typeof fs.statSync==='function'&&typeof fs.accessSync==='function'?fs:null;
}
function latest(fs:WechatMiniprogram.FileSystemManager,slot?:number,scan?:Vault[]):Vault|null{
  const valid:Vault[]=[];let unreadable=false;
  for(let i=0;i<2;i++){
    if(slot!==undefined&&slot!==i)continue;
    const path=protectedDirectory()+'/records-'+i+'.json';
    try{fs.accessSync(path);}catch{continue;}
    try{
      const stat=fs.statSync(path) as WechatMiniprogram.Stats;if(stat.size>4*1024*1024)throw new Error('size');
      const raw=fs.readFileSync(path,'utf8');if(typeof raw!=='string')throw new Error('format');const v=JSON.parse(raw);
      if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<1||!v.values||Array.isArray(v.values)||typeof v.values!=='object'
        ||Object.keys(v.values).some(key=>key!=='places'&&key!=='journals')||v.checksum!==stringChecksum(JSON.stringify(v.values)))throw new Error('integrity');
      if(v.extras!==undefined&&(!v.extras||Array.isArray(v.extras)||typeof v.extras!=='object'||Object.keys(v.extras).some(key=>key!=='notes'&&key!=='folders')||v.extraChecksum!==stringChecksum(JSON.stringify(v.extras))))throw new Error('extras integrity');
      if(v.observations!==undefined&&v.observationChecksum!==stringChecksum(JSON.stringify(v.observations)))throw Error('observation integrity');
      if(v.posts!==undefined&&v.postChecksum!==stringChecksum(JSON.stringify(v.posts)))throw Error('post integrity');
      valid.push({...v,values:{...v.values,...v.extras,...(v.posts!==undefined?{posts:v.posts}:{}),...(v.observations!==undefined?{observations:v.observations}:{})}});
    }catch{unreadable=true;}
  }
  if(!valid.length&&unreadable)throw new Error('本地保护文件读取失败。');
  if(scan)scan.push(...valid);
  return valid.sort((a,b)=>b.revision-a.revision)[0]||null;
}
function mirror(values:Vault['values']){for(const kind of Object.keys(values) as ProtectedKind[])try{spaceStorage.setStorageSync(keys[kind],values[kind]);}catch{/* The verified user file remains authoritative. */}}
export function commitProtectedData(patch:Vault['values']){
  if(!privateSpace())throw Error('请先登录羽迹，再保存私人资料。');
  const fs=fileSystem();if(!fs){try{for(const kind of Object.keys(patch) as ProtectedKind[])spaceStorage.setStorageSync(keys[kind],patch[kind]);}catch(error){throw new ProtectedWriteError(error);}return;}
  const scan:Vault[]=[];
  writeSnapshot(fs,latest(fs,undefined,scan),patch,scan);
}
function writeSnapshot(fs:WechatMiniprogram.FileSystemManager,previous:Vault|null,patch:Vault['values'],scan:Vault[]){
  const values={...previous?.values,...patch},revision=(previous?.revision||0)+1;
  // Keep the legacy values/checksum readable by earlier releases. New collections live
  // in a separately checked envelope; they still commit in the same atomic snapshot.
  const legacy={...(Object.prototype.hasOwnProperty.call(values,'places')?{places:values.places}:{}),...(Object.prototype.hasOwnProperty.call(values,'journals')?{journals:values.journals}:{})};
  const extras={...(Object.prototype.hasOwnProperty.call(values,'notes')?{notes:values.notes}:{}),...(Object.prototype.hasOwnProperty.call(values,'folders')?{folders:values.folders}:{})};
  const vault:Vault={version:1,revision,values:legacy,...(values.posts!==undefined?{posts:values.posts,postChecksum:stringChecksum(JSON.stringify(values.posts))}:{}),...(values.observations!==undefined?{observations:values.observations,observationChecksum:stringChecksum(JSON.stringify(values.observations))}:{}),checksum:stringChecksum(JSON.stringify(legacy)),...(Object.keys(extras).length?{extras,extraChecksum:stringChecksum(JSON.stringify(extras))}:{})},raw=JSON.stringify(vault);
  if(utf8Length(raw)>4*1024*1024)throw new Error('本地资料过大，请先导出备份后整理。');
  try{fs.mkdirSync(protectedDirectory(),true);}catch{/* The write reports a real filesystem failure. */}
  // Preserve the last nonempty note snapshot even when the first write after an empty list is a new note.
  // Recovery is opt-in and does not override the current collection or its Trash.
  if(previous&&!(previous.values.notes as {items?:unknown[]})?.items?.length){
    const earlier=scan.find(v=>v!==previous&&(v.values.notes as {items?:unknown[]})?.items?.length);
    let copy=earlier?.values.notes;
    if(!copy&&previous.values.notes)try{copy=spaceStorage.getStorageSync(keys.notes);}catch{}
    if((copy as {items?:unknown[]})?.items?.length){
      const path=protectedDirectory()+'/note-recovery-v1.json';
      const body=JSON.stringify(copy);
      if(utf8Length(body)>4*1024*1024)throw new Error('请先检查旧笔记副本。');
      const snapshot=JSON.stringify({notes:copy,checksum:stringChecksum(body)});
      // The source slot and mirror are still untouched if this write fails.
      fs.writeFileSync(path,snapshot,'utf8');
      if(fs.readFileSync(path,'utf8')!==snapshot)throw new Error('旧笔记副本未通过核验。');
    }
  }
  // Alternate complete snapshots. An interrupted write cannot replace the last valid snapshot.
  const target=protectedDirectory()+'/records-'+(revision%2)+'.json',temporary=target+'.pending';
  try{
    if(typeof fs.renameSync==='function'){
      fs.writeFileSync(temporary,raw,'utf8');
      if(fs.readFileSync(temporary,'utf8')!==raw)throw new Error('保护文件写入核验失败');
      try{fs.renameSync(temporary,target);}catch(error){
        // Some bridges reject replacement. Verify the other slot independently
        // before reusing the older one. Never unlink a valid snapshot.
        const reason=error as {code?:string;errMsg?:string;message?:string};
        if(!previous||!/EEXIST|already exists?|file exists?/i.test([reason?.code,reason?.message,reason?.errMsg].join(' ')))throw error;
        const safe=latest(fs,previous.revision%2);
        if(!safe||safe.revision!==previous.revision||latest(fs)?.revision!==previous.revision)throw error;
        fs.writeFileSync(target,raw,'utf8');
        if(fs.readFileSync(target,'utf8')!==raw)throw Error('保护文件写入核验失败');
        try{fs.unlinkSync(temporary);}catch{}
      }
    }else fs.writeFileSync(target,raw,'utf8');
  }catch(error){
    try{fs.unlinkSync(temporary);}catch{}
    console.warn('[protected-data] snapshot write failed');
    throw new ProtectedWriteError(error);
  }
  mirror(values);
}
/** One scan/commit for launch migration; domain reads remain synchronous and independently safe. */
export function migrateProtectedCollections(validators:Partial<Record<ProtectedKind,(value:unknown)=>boolean>>){
  if(!privateSpace())return;
  const fs=fileSystem();if(!fs)return;const scan:Vault[]=[],previous=latest(fs,undefined,scan),patch:Vault['values']={};
  for(const kind of Object.keys(keys) as ProtectedKind[]){
    if(previous&&Object.prototype.hasOwnProperty.call(previous.values,kind))continue;
    const value=spaceStorage.getStorageSync(keys[kind]);if(value!==''&&value!=null&&validators[kind]?.(value))patch[kind]=value;
  }
  if(Object.keys(patch).length)writeSnapshot(fs,previous,patch,scan);
}
export function readProtectedData(kind:ProtectedKind,valid:(value:unknown)=>boolean):unknown{
  if(!privateSpace())return '';
  const fs=fileSystem(),vault=fs?latest(fs):null;
  if(vault&&Object.prototype.hasOwnProperty.call(vault.values,kind))return vault.values[kind];
  const value=spaceStorage.getStorageSync(keys[kind]);
  if(fs&&value!==''&&value!=null&&valid(value))try{commitProtectedData({[kind]:value});}catch{/* A failed migration must not make the existing durable mirror unreadable. */}
  return value;
}

/** Explicit recovery only. Never treat an older snapshot as the current collection. */
export function localNoteCopies(){
  if(!privateSpace())return [];
  const fs=fileSystem(),copies:Array<{notes?:unknown;folders?:unknown}>=[];
  if(fs)for(const slot of [0,1]){
    try{const data=latest(fs,slot)?.values;if(data?.notes)copies.push({notes:data.notes,folders:data.folders});}
    catch{/* Never import a damaged slot. */}
  }
  if(fs)try{
    const path=protectedDirectory()+'/note-recovery-v1.json';
    if((fs.statSync(path) as WechatMiniprogram.Stats).size<=4*1024*1024+128){
      const v=JSON.parse(fs.readFileSync(path,'utf8') as string);
      if(v.notes&&v.checksum===stringChecksum(JSON.stringify(v.notes)))copies.push({notes:v.notes});
    }
  }catch{/* Missing or damaged recovery files are never merged. */}
  const notes=spaceStorage.getStorageSync(keys.notes);
  if(notes)copies.push({notes,folders:spaceStorage.getStorageSync(keys.folders)});
  return copies;
}
