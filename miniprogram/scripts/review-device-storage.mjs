// Real local files with controlled wx bindings; this is not native phone acceptance.
import * as fs from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),dir=fs.mkdtempSync(join(tmpdir(),'bird-0476-files-')),store=new Map();
const build=path=>require(resolve(root,'.test-build',path+'.js')),digest=path=>createHash('sha256').update(fs.readFileSync(path)).digest('hex');
const put=(name,bytes)=>{const path=join(dir,name);fs.mkdirSync(dirname(path),{recursive:true});fs.writeFileSync(path,bytes);return path;};
const textHash=raw=>{let hash=2166136261;for(let i=0;i<raw.length;i++)hash=Math.imul(hash^raw.charCodeAt(i),16777619)>>>0;return hash;};
global.wx={env:{USER_DATA_PATH:dir},getStorageInfoSync:()=>({keys:[...store.keys()]}),getStorageSync:key=>structuredClone(store.get(key)??''),setStorageSync:(key,value)=>store.set(key,structuredClone(value)),removeStorageSync:key=>store.delete(key),getFileSystemManager:()=>({...fs,mkdirSync:(path,recursive)=>fs.mkdirSync(path,{recursive}),stat:options=>{const paths=fs.readdirSync(dir,{recursive:true}).filter(name=>fs.statSync(join(dir,name)).isFile());options.success({stats:paths.map(path=>({path,stats:fs.statSync(join(dir,path))}))});},getSavedFileList:options=>options.success({fileList:[{filePath:join(dir,'unknown.bin'),size:fs.statSync(join(dir,'unknown.bin')).size}]})})};
try{
 const kept=put('journal-previews/old-original.png',Buffer.from('old protected original bytes')),free=put('journal-previews/disposable.png',Buffer.from('regenerable preview')),canvas=put('canvas-disposable.png',Buffer.from('regenerable canvas'));
 const backup=put('bird-assistant-originals/exports/one.birdbackup',Buffer.from('external backup bytes remain private')),reading=put('bird-assistant-originals/received-books-v1/received-one.birdjournal',Buffer.from('received original bytes')),unknown=put('unknown.bin',Buffer.from('unknown original'));
 const model=build('services/journal-model'),old=model.makeJournal([],'Old original');old.elements.push(model.element('photo',{src:kept}));
 for(let slot=0;slot<2;slot++){const values={journals:slot?[]:[old]};put('bird-assistant-originals/records-'+slot+'.json',JSON.stringify({version:1,revision:slot+1,values,checksum:textHash(JSON.stringify(values))}));}
 store.set('bird-assistant.journal.shelf.v1',{version:1,rows:[]});const before=new Map([kept,backup,reading,unknown].map(path=>[path,digest(path)]));
 const stats=await build('personal/services/file-storage-info').fileStorageInfo();assert.equal(stats.files,8);assert.equal(stats.partial,false);assert.equal(stats.groups.reduce((n,g)=>n+g.bytes,0),stats.bytes);assert.equal(stats.groups.find(g=>g.id==='backups').files,1);assert.equal(stats.groups.find(g=>g.id==='reading').files,1);
 const cache=build('personal/services/preview-cache');assert.equal(cache.previewCacheInfo().protectedFiles,1);assert.equal(cache.clearPreviewCache().removed,1);assert.equal(fs.existsSync(free),false);assert.equal(build('services/journal-output-storage').reclaimJournalOutputs().removed,1);assert.equal(fs.existsSync(canvas),false);
 for(const [path,hash] of before)assert.equal(digest(path),hash);
 const blocked=put('canvas-blocked.png',Buffer.from('unfinished output stays')),pending=put('bird-assistant-originals/records-0.json.pending','partial');assert.equal(build('services/journal-output-storage').reclaimJournalOutputs(true).removed,0);assert.throws(()=>cache.clearPreviewCache());assert.equal(fs.existsSync(blocked),true);assert.equal(fs.existsSync(pending),true);
 const report={version:'0.4.76',engine:'Compiled client and real local filesystem through controlled wx; not native WeChat',files:stats.files,bytes:stats.bytes,groups:stats.groups,protectedSnapshots:2,byteExactRetained:[...before.keys()].map(path=>relative(dir,path)),manualPreviewRemoved:1,quotaCanvasRemoved:1,pendingWriteBlocksCleanup:true};
 const out=resolve(root,process.env.BIRD_STORAGE_REPORT||'docs/design/delivery-0.4.76/filesystem.json');fs.mkdirSync(dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');
}finally{fs.rmSync(dir,{recursive:true,force:true});}
