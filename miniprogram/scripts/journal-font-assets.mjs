import {readFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {brotliDecompressSync} from 'node:zlib';
import {createHash} from 'node:crypto';
export const journalFontPackages=['typography','typography-hand','typography-brush','typography-running','typography-cursive'];
const sha=data=>createHash('sha256').update(data).digest('hex');
const size=path=>readdirSync(path).reduce((total,name)=>{const file=join(path,name);return total+(statSync(file).isDirectory()?size(file):statSync(file).size);},0);
export function verifyJournalFontAssets(root){
 const app=JSON.parse(readFileSync(resolve(root,'miniprogram/app.json'),'utf8'));
 return journalFontPackages.map(packageRoot=>{
  const base=resolve(root,'design/journal-fonts',packageRoot),manifest=JSON.parse(readFileSync(join(base,'assets/manifest.json'),'utf8'));
  const check=(ok,detail)=>{if(!ok)throw new Error('Journal font '+packageRoot+': '+detail);};
  check(!app.subpackages.some(p=>p.root===packageRoot),'server font is still declared as a subpackage');
  check(manifest.version===2&&manifest.compression==='br'&&Array.isArray(manifest.parts)&&manifest.parts.length>0,'bounded font shards required');
  const parts=manifest.parts.map((part,i)=>{
   check(part.asset.endsWith('.br')&&part.family===manifest.family+'S'+i,'font shard name mismatch');
   const packed=readFileSync(join(base,'assets',part.asset)),decoded=brotliDecompressSync(packed);
   check(packed.length===part.bytes&&sha(packed)===part.sha256,'packaged shard checksum mismatch');
   check(decoded.length===part.decodedBytes&&sha(decoded)===part.decodedSha256,'decoded shard checksum mismatch');
   check(decoded.length<=480*1024,'font exceeds native bridge packet bound');
   check(decoded.subarray(0,4).equals(Buffer.from([0,1,0,0]))||decoded.subarray(0,4).toString()==='OTTO','invalid OpenType signature');
   const tables=decoded.readUInt16BE(4);check(tables>0&&12+tables*16<=decoded.length,'invalid table directory');
   for(let j=0;j<tables;j++){const row=12+j*16;check(decoded.readUInt32BE(row+8)+decoded.readUInt32BE(row+12)<=decoded.length,'font table exceeds payload');}
   return {...part,decoded};
  });
  check(parts.reduce((total,part)=>total+part.glyphs,0)===manifest.glyphs,'glyph coverage mismatch');
  check(parts.reduce((total,part)=>total+part.bytes,0)===manifest.bytes,'total font bytes mismatch');
  const packageBytes=size(base);check(packageBytes<2*1024*1024,'subpackage exceeds 2 MiB');
  return {packageRoot,...manifest,packageBytes,parts};
 });
}
