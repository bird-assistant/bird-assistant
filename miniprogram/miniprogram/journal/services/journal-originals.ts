import {withJournalQuotaRecovery} from '../../services/journal-output-storage';
import {copyJournalFile,FileWork,fileSystem,fileStat} from './journal-file-io';
import {rememberJournalFile} from './journal-file-records';
export async function preserveJournalImage(source:string,work:FileWork={current:()=>true}){
 const bytes=fileStat(source)?.size;if(!bytes)throw Error('图片暂不能读取，原稿仍保留。');const data=fileSystem().readFileSync(source,undefined,0,Math.min(bytes,64));if(!(data instanceof ArrayBuffer))throw Error('图片内容暂不能读取。');
 const h=new Uint8Array(data),text=(a:number,b:number)=>String.fromCharCode(...h.slice(a,b));let extension='';
 if(h[0]===255&&h[1]===216&&h[2]===255)extension='.jpg';else if(text(0,8)==='\x89PNG\r\n\x1a\n')extension='.png';else if(text(0,4)==='RIFF'&&text(8,12)==='WEBP')extension='.webp';else if(text(0,3)==='GIF')extension='.gif';else if(text(0,2)==='BM')extension='.bmp';else if(text(4,8)==='ftyp'&&/heic|heix|hevc|hevx|mif1|msf1/.test(text(8,64)))extension='.heic';
 if(!extension)throw Error('图片原件格式暂不能核对，请重新选择完整图片。');const saved=await withJournalQuotaRecovery(()=>copyJournalFile(source,'journal-images',extension,work),[source]);
 try{rememberJournalFile(saved.path,'手帐图片原件',saved.bytes,saved.checksum);}catch{/* A usable original is retained even if its optional management index cannot be written. */}
 return saved.path;
}
