import {protectedDirectory} from '../../services/protected-local-data';
import {uid} from '../../services/journal-model';
export type IntroductionText={owner:string;book:string;title:string;body:string;created:string};
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h;}
function valid(v:any):v is IntroductionText{return !!v&&typeof v==='object'&&Object.keys(v).every(k=>['owner','book','title','body','created'].includes(k))&&/^bird_[0-9a-f]{32}$/.test(v.owner)&&/^book_[0-9a-f]{32}$/.test(v.book)&&typeof v.title==='string'&&v.title.length<=100&&typeof v.body==='string'&&v.body.length<=2000&&!!v.body.trim()&&typeof v.created==='string'&&Number.isFinite(Date.parse(v.created));}
/** Portable text only. Submission IDs, receipts, account credentials and book permissions cannot be imported. */
export function readIntroductionText(path:string){const f=wx.getFileSystemManager(),s=f.statSync(path) as WechatMiniprogram.Stats;if(!s.isFile()||s.size<32||s.size>32768)throw Error('请选择 32 KiB 以内的完整 .birddraft 介绍文字文件。');let e:any;try{e=JSON.parse(String(f.readFileSync(path,'utf8')));}catch{throw Error('介绍文件暂不可读，当前草稿未改动。');}if(!e||Object.keys(e).some(k=>!['kind','version','value','checksum'].includes(k))||e.kind!=='bird-assistant-introduction-text'||e.version!==1||!valid(e.value)||e.checksum!==hash(JSON.stringify(e.value)))throw Error('介绍文件格式或校验无效，当前草稿未改动。');return e.value as IntroductionText;}
export function exportIntroductionText(owner:string,book:string,title:string,body:string){
 const value:IntroductionText={owner,book,title,body,created:new Date().toISOString()};if(!valid(value))throw Error('请先登录并填写有效的介绍文字。');
 const raw=JSON.stringify({kind:'bird-assistant-introduction-text',version:1,value,checksum:hash(JSON.stringify(value))}),f=wx.getFileSystemManager(),dir=protectedDirectory()+'/book-post-transfer';let path='',pending='';
 const exists=(p:string)=>{try{f.accessSync(p);return true;}catch{return false;}};
 try{try{f.mkdirSync(dir,true);}catch{}for(let tries=0;tries<20;tries++){const next=dir+'/intro-'+uid()+'.birddraft';if(!exists(next)&&!exists(next+'.pending')){path=next;pending=next+'.pending';break;}}if(!path)throw Error('collision');f.writeFileSync(pending,raw,'utf8');if(f.readFileSync(pending,'utf8')!==raw)throw Error('verification');readIntroductionText(pending);f.renameSync(pending,path);return path;}catch{if(pending)try{f.unlinkSync(pending);}catch{}throw Error('介绍文件未能生成，当前文字仍保留；也可复制文字。');}
}
