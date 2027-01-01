import {spaceStorage,userRoot} from './local-space';
/** Shared fail-closed reference scan for disposable outputs; never an ownership ledger. */
export const journalCacheKey=(key:string)=>key==='bird-assistant.journal.shelf.v1'||key.startsWith('bird-assistant.journal.preview.v1.');
const missing=(error:unknown)=>/no such file|not exist|ENOENT/i.test(String((error as {errMsg?:string})?.errMsg||(error as Error)?.message||error));
const hash=(raw:string)=>{let value=2166136261;for(let i=0;i<raw.length;i++)value=Math.imul(value^raw.charCodeAt(i),16777619)>>>0;return value;};
export function disposableFileReferences(extra:unknown[]=[]){
 const fs=wx.getFileSystemManager(),root=userRoot();
 if(!root||typeof spaceStorage.getStorageInfoSync!=='function'||typeof fs.statSync!=='function')throw Error('文件引用暂不能核验，缓存继续保留。');
 const strings=new Set<string>(),checks:Array<()=>void>=[];let nodes=0,bytes=0;
 const signature=(value:unknown)=>{const raw=JSON.stringify(value);if(raw===undefined)return '';bytes+=raw.length*2;if(bytes>24*1048576)throw Error('文件引用超出本次检查范围，缓存继续保留。');return raw.length+':'+hash(raw);};
 const visit=(value:unknown,depth=0)=>{// Coordinate arrays in undo history contain many numbers but cannot hold paths.
 if(value===null||typeof value==='number'||typeof value==='boolean')return;
 if(++nodes>600000||depth>60)throw Error('文件引用过多，缓存继续保留。');if(typeof value==='string'){if(strings.has(value))return;strings.add(value);if(/^\s*[\[{]/.test(value)){let parsed:unknown;try{parsed=JSON.parse(value);}catch{}if(parsed!==undefined)visit(parsed,depth+1);}}else if(Array.isArray(value))for(const item of value)visit(item,depth+1);else if(value&&typeof value==='object')for(const item of Object.values(value))visit(item,depth+1);};
 const changed=()=>{throw Error('文件引用已变化，请重新检查缓存。');};
 const keys=spaceStorage.getStorageInfoSync().keys;if(!Array.isArray(keys)||keys.length>2000||keys.some(k=>typeof k!=='string'))throw Error('文件引用目录读取失败。');
 const sourceKeys=(values:string[])=>JSON.stringify(values.filter(k=>!journalCacheKey(k)).sort()),order=sourceKeys(keys);
 checks.push(()=>{if(sourceKeys(spaceStorage.getStorageInfoSync().keys)!==order)changed();});
 for(const key of keys){if(journalCacheKey(key))continue;const value=spaceStorage.getStorageSync(key),expected=signature(value);if(key.startsWith('bird-assistant.journal.trash.v1.')&&value){const v=typeof value==='string'?JSON.parse(value):value;if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<1||!v.values||v.checksum!==hash(JSON.stringify(v.values)))throw Error('回收站记录读取失败。');}checks.push(()=>{if(signature(spaceStorage.getStorageSync(key))!==expected)changed();});if(key.startsWith('bird-assistant.journal.recovery.v1.')&&typeof value==='string'&&value){try{JSON.parse(value);}catch{throw Error('手帐恢复记录读取失败。');}}visit(value);}
 const stat=(path:string)=>{try{return fs.statSync(path) as WechatMiniprogram.Stats;}catch(error){if(missing(error))return null;throw error;}};
 const object=(v:any)=>!!v&&typeof v==='object'&&!Array.isArray(v);
 for(const directory of [root+'/bird-assistant-originals',root+'/bird-assistant-originals/journal-trash-v1'])for(let i=0;i<2;i++){
  const path=directory+'/records-'+i+'.json',pending=path+'.pending';if(stat(pending))throw Error('原稿保护文件尚未写完，缓存继续保留。');
  checks.push(()=>{if(stat(pending))changed();});const info=stat(path);
  if(!info){checks.push(()=>{if(stat(path))changed();});continue;}
  if(!info.isFile()||!Number.isSafeInteger(info.size)||info.size>4*1048576||typeof fs.readFileSync!=='function')throw Error('原稿保护记录读取失败。');
  const raw=fs.readFileSync(path,'utf8');if(typeof raw!=='string')throw Error('原稿保护记录读取失败。');const v=JSON.parse(raw);
  if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<1||!object(v.values)||v.checksum!==hash(JSON.stringify(v.values))||v.observations!==undefined&&v.observationChecksum!==hash(JSON.stringify(v.observations))||v.extras!==undefined&&(!object(v.extras)||v.extraChecksum!==hash(JSON.stringify(v.extras))))throw Error('原稿保护记录校验失败。');
  signature(v);visit(v);checks.push(()=>{const now=stat(path);if(!now?.isFile()||now.size!==info.size||fs.readFileSync(path,'utf8')!==raw)changed();});
 }
 for(const value of extra){signature(value);visit(value);}
 return {keys,has:(path:string)=>{for(const value of strings)if(value.includes(path))return true;return false;},confirm(){bytes=0;for(const check of checks)check();}};
}
