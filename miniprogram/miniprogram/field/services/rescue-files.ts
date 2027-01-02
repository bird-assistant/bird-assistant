import {protectedDirectory} from '../../services/protected-local-data';
import {inspectLocalBackup} from './local-backup';
import {SyncHash} from './media-sha256';

export type SavedArchive={name:string;size:string;bytes:number;date:string;summary:string;valid:boolean;manual:boolean};
const owned=/^(yuji-manual|bird-assistant)-[0-9a-z]{6,14}-[0-9a-z]{1,8}\.birdbackup$/;
export const folder=()=>protectedDirectory()+'/exports';
export function listArchives(){
 const fs=wx.getFileSystemManager(),dir=folder(),rows:SavedArchive[]=[];
 let names:string[]=[];
 try{names=fs.readdirSync(dir);}catch(e){if(!/not exist|no such file|ENOENT/i.test(String((e as any)?.errMsg||e)))throw Error('无法读取备份目录。');}
 for(const name of names.filter(x=>owned.test(x)).sort().reverse().slice(0,100)){
   const path=dir+'/'+name;
   const r:SavedArchive={name,bytes:0,size:'',date:'',valid:false,summary:'目录不可读 · 已保护',manual:name.startsWith('yuji-manual-')};
   try{
     const info=inspectLocalBackup(path);
     r.date=info.created.slice(0,10);r.bytes=info.bytes;r.size=(info.bytes/1048576).toFixed(2)+' MiB';
     r.summary=info.journals+' 份手帐 · '+info.photos+' 份素材';r.valid=true;
   }catch{/* Never erase an archive with an unreadable index. */}
   rows.push(r);
 }
 return rows;
}
export function archivePath(row:SavedArchive){
 if(!row.valid||!owned.test(row.name))throw Error('不支持此文件。');
 return folder()+'/'+row.name;
}
async function digest(file:string,length:number,current:()=>boolean){
 const fs=wx.getFileSystemManager(),h=new SyncHash();
 if((fs.statSync(file) as WechatMiniprogram.Stats).size!==length)throw Error('文件大小不一致。');
 for(let offset=0;offset<length;offset+=262144){
   if(!current())throw Error('已取消。');
   const n=Math.min(262144,length-offset),b=fs.readFileSync(file,undefined,offset,n);
   if(!(b instanceof ArrayBuffer)||b.byteLength!==n)throw Error('核对失败，文件保留。');
   h.update(new Uint8Array(b));await new Promise<void>(r=>setTimeout(r,0));
 }
 return h.hex();
}
// Only new manual files have a dedicated namespace. Older files can also be
// resumable sync sources. Allow re-sharing those, never delete them automatically.
export async function removeVerified(row:SavedArchive,external:string,current:()=>boolean,consent:()=>Promise<boolean>){
 const source=archivePath(row);
 if(!row.name.startsWith('yuji-manual-')||!external||external.includes('/exports/')||external===source)
   throw Error('请从文件传输助手选择已另存的同一份备份。');
 const sha=await digest(external,row.bytes,current);
 if(sha!==await digest(source,row.bytes,current))throw Error('副本字节不一致，文件保留。');
 if(!current()||!await consent()||!current())return false;
 if(archivePath(row)!==source||sha!==await digest(source,row.bytes,current)||!current()||archivePath(row)!==source)throw Error('文件已变化，保留原件。');
 wx.getFileSystemManager().unlinkSync(source);
 return true;
}
