import {protectedDirectory} from '../../services/protected-local-data';
import {syncTextHash} from './media-sha256';
export type SyncScope={owner:string;name:string;origin:string;revision:number};
export type SyncArchive={bytes:number;checksum:number;sha256:string};
export type SyncHead=SyncArchive&{id:string;document:string;reference:string;state:string;revision:number;expectedRevision:number;title?:string;pages?:number;media?:number;created:string;chunkBytes:number;chunks:number;nextChunk:number};
export type SyncLink={localId:string;document:string;revision:number;signature:string};
export type SyncIntent={kind:'upload'|'download';reference:string;localId:string;path:string;archive:SyncArchive;signature:string;document:string|null;expectedRevision:number;remote?:SyncHead;mode?:'copy'|'update';restoreId?:string;afterSignature?:string};
export type SyncRecords={revision:number;links:SyncLink[];pending:SyncIntent|null};
const directory=(scope:SyncScope)=>protectedDirectory()+'/sync-'+syncTextHash(scope.origin+'\n'+scope.owner);
function slots(scope:SyncScope){const fs=wx.getFileSystemManager(),folder=directory(scope);try{fs.mkdirSync(folder,true);}catch{}return {fs,folder};}
export function readSyncRecords(scope:SyncScope):SyncRecords {
 const {fs,folder}=slots(scope),valid:SyncRecords[]=[];let damaged=false;
 for(let i=0;i<2;i++){const path=folder+'/state-'+i+'.json';try{fs.accessSync(path);}catch{continue;}try{const stat=fs.statSync(path) as WechatMiniprogram.Stats;if(stat.size>128*1024)throw Error('size');const raw=fs.readFileSync(path,'utf8');if(typeof raw!=='string')throw Error('format');const envelope=JSON.parse(raw),v=envelope.value;
  if(envelope.owner!==scope.owner||envelope.origin!==scope.origin||envelope.sha256!==syncTextHash(JSON.stringify(v))||!Number.isSafeInteger(v.revision)||v.revision<1||!Array.isArray(v.links)||v.links.length>512||v.pending!==null&&(!v.pending||!['upload','download'].includes(v.pending.kind)||typeof v.pending.path!=='string'||!v.pending.path.startsWith(protectedDirectory()+'/')))throw Error('record');valid.push(v);
 }catch{damaged=true;}}
 if(!valid.length&&damaged)throw Error('同步记录暂不可读，请保留原文件后修复；本机原稿仍保留。');return valid.sort((a,b)=>b.revision-a.revision)[0]||{revision:0,links:[],pending:null};
}
export function writeSyncRecords(scope:SyncScope,patch:Partial<SyncRecords>){const previous=readSyncRecords(scope);if(patch.revision!==undefined&&patch.revision!==previous.revision)throw Error('同步记录已被另一操作更新，请刷新后重试。');const value={...previous,...patch,revision:previous.revision+1},raw=JSON.stringify({owner:scope.owner,origin:scope.origin,value,sha256:syncTextHash(JSON.stringify(value))});if(raw.length>128*1024)throw Error('同步记录已满，请先整理旧关联。');const {fs,folder}=slots(scope),target=folder+'/state-'+(value.revision%2)+'.json',temporary=target+'.pending';try{fs.writeFileSync(temporary,raw,'utf8');if(fs.readFileSync(temporary,'utf8')!==raw)throw Error('同步记录写入校验失败');fs.renameSync(temporary,target);if(fs.readFileSync(target,'utf8')!==raw)throw Error('同步记录回执校验失败');}catch(error){try{fs.unlinkSync(temporary);}catch{}throw error;}return value;}
