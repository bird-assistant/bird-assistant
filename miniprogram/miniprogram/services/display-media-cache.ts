import {spaceStorage,userRoot} from './local-space';
import {privateJpegFile} from './observation-photo';
import {nativeDeadline} from './native-deadline';
const KEY='bird-assistant.display-media-cache.v1',MAX_BYTES=8*1024*1024,MAX_FILES=32;
type Entry={owner:string;key:string;path:string;bytes:number;used:number};
let owner='',epoch=0,sequence=0;
const jobs=new Map<string,Promise<string>>();
const directory=()=>userRoot()+'/display-media-cache/';
const owns=(path:string)=>path.startsWith(directory())&&/^[a-z0-9-]+\.jpg$/.test(path.slice(directory().length));
function entries():Entry[]{const v=spaceStorage.getStorageSync(KEY);return Array.isArray(v)?v.filter(e=>e&&e.owner===owner&&typeof e.key==='string'&&e.key.length<500&&typeof e.path==='string'&&owns(e.path)&&Number.isFinite(e.bytes)&&e.bytes>0&&e.bytes<=MAX_BYTES&&Number.isFinite(e.used)).slice(0,MAX_FILES):[];}
function remove(path:string){if(owns(path))try{wx.getFileSystemManager().unlinkSync(path);}catch{}}
export function setDisplayMediaOwner(next:string){if(next&&next===owner)return;try{const old=spaceStorage.getStorageSync(KEY);if(Array.isArray(old)&&old.some(e=>e.owner!==next)){for(const e of old)if(typeof e?.path==='string')remove(e.path);spaceStorage.removeStorageSync(KEY);}}catch{}owner=next;epoch++;jobs.clear();}
export function clearDisplayMediaCache(){const current=entries();for(const e of current)remove(e.path);try{spaceStorage.removeStorageSync(KEY);}catch{}epoch++;jobs.clear();return current.length;}
export function displayMediaCacheInfo(){const rows=entries();return {files:rows.length,kilobytes:Math.ceil(rows.reduce((sum,e)=>sum+e.bytes,0)/1024)};}
/** Only versioned avatars/covers. Callers first authorize the account and group/member context. */
export function cachedDisplayMedia(key:string,load:()=>Promise<string|ArrayBuffer>):Promise<string>{
  if(!key||key.length>450||!(/^(group-avatar|member-cover|member-portrait):/.test(key)))return Promise.reject(new Error('头像缓存需要当前账号与有效版本。'));
  if(!owner){const token=epoch;return load().then(source=>{if(token!==epoch)throw new Error('账号已切换，头像读取已取消。');return typeof source==='string'?source:privateJpegFile(source).path;});}
  const identity=owner+'|'+key,token=epoch;
  if(jobs.has(identity))return jobs.get(identity)!;
  const job=(async()=>{
    let rows=entries(),hit=rows.find(e=>e.key===key);
    if(hit){try{wx.getFileSystemManager().accessSync(hit.path);if(Date.now()-hit.used>60000){hit.used=Date.now();spaceStorage.setStorageSync(KEY,rows);}return hit.path;}catch{rows=rows.filter(e=>e!==hit);}}
    const source=await load();if(token!==epoch)throw new Error('账号已切换，头像读取已取消。');
    const fs=wx.getFileSystemManager(),folder=directory();
    const path=folder+Date.now().toString(36)+'-'+(++sequence).toString(36)+'.jpg';
    try{
      try{fs.accessSync(folder);}catch{fs.mkdirSync(folder,true);}
      if(typeof source==='string')await nativeDeadline<void>((resolve,reject)=>fs.copyFile({srcPath:source,destPath:path,success:()=>resolve(),fail:reject}),12000,'头像缓存保存超时','display-cache-save');
      else {const bytes=new Uint8Array(source);if(bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw new Error('头像副本不完整。');fs.writeFileSync(path,source);}
      if(token!==epoch){remove(path);throw new Error('账号已切换，头像读取已取消。');}
      const stat=fs.statSync(path) as WechatMiniprogram.Stats;if(!stat.isFile()||stat.size<=0||stat.size>MAX_BYTES)throw new Error('头像缓存大小超出范围。');
      // Merge after awaiting a download: concurrent distinct avatars cannot erase each other's entries.
      rows=[{owner,key,path,bytes:stat.size,used:Date.now()},...entries().filter(e=>e.key!==key)];rows.sort((a,b)=>b.used-a.used);let bytes=0;
      const keep:Entry[]=[];for(const entry of rows){if(keep.length<MAX_FILES&&bytes+entry.bytes<=MAX_BYTES){keep.push(entry);bytes+=entry.bytes;}else remove(entry.path);}
      spaceStorage.setStorageSync(KEY,keep);return path;
    }catch(error){remove(path);if(token!==epoch)throw error;if(typeof source==='string')return source;if(typeof wx.arrayBufferToBase64==='function')return 'data:image/jpeg;base64,'+wx.arrayBufferToBase64(source);throw error;}
  })().finally(()=>{if(jobs.get(identity)===job)jobs.delete(identity);});jobs.set(identity,job);return job;
}
