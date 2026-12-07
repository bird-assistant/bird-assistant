// Real media bytes and an independent Python verifier; native WeChat remains a separate gate.
import {createRequire} from 'node:module';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),python=process.env.BIRD_TEST_PYTHON||'python',temp=mkdtempSync(resolve(tmpdir(),'bird-originals-real-')),out=resolve(root,process.env.BIRD_ORIGINALS_OUT||'docs/design/delivery-0.4.88/real-media');
mkdirSync(out,{recursive:true});
execFileSync(process.execPath,[resolve(root,'node_modules/typescript/bin/tsc'),'--noEmit','false','--module','Node16','--moduleResolution','Node16','--outDir','.test-build','--rootDir','miniprogram'],{cwd:root,stdio:'pipe'});
const H=require('../tests/helpers/originals.cjs'),assert=require('node:assert/strict');
try{
 execFileSync(python,['-c','from PIL import Image; import sys; Image.new("RGB", (64,48), (28,78,60)).save(sys.argv[1], quality=90)',resolve(temp,'photo.jpg')]);
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=700:duration=1','-c:a','pcm_s16le',resolve(temp,'sound.wav')]);
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=0x285248:s=64x48:r=10:d=1','-c:v','libx264','-pix_fmt','yuv420p',resolve(temp,'clip.mp4')]);
 const originals=[readFileSync(resolve(temp,'photo.jpg')),readFileSync(resolve(temp,'sound.wav')),readFileSync(resolve(temp,'clip.mp4'))],results=[];
 for(const kind of ['studio','encounter']){
  const e=H.setup();
  global.wx.getImageInfo=o=>queueMicrotask(()=>{try{const path=resolve(temp,'decode-image.jpg');writeFileSync(path,e.files.get(o.src));const actual=JSON.parse(execFileSync(python,['-c','from PIL import Image;import json,sys; im=Image.open(sys.argv[1]); im.load(); print(json.dumps(dict(width=im.width,height=im.height)))',path],{encoding:'utf8'}));o.success(actual);}catch(error){o.fail(error);}});
  global.wx.getVideoInfo=o=>queueMicrotask(()=>{try{const path=resolve(temp,'decode-video.mp4');writeFileSync(path,e.files.get(o.src));const p=JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_streams','-of','json',path],{encoding:'utf8'})),v=p.streams.find(s=>s.codec_type==='video');o.success({duration:Number(p.format.duration),width:v.width,height:v.height});}catch(error){o.fail(error);}});
  // Rebind the adapter's runtime after installing real decoder-backed native shims.
  e.adapters=H.vmModule('portable/services/adapters');
  if(kind==='studio'){const d=H.studioDraft(e);d.items.forEach((v,i)=>{e.files.set(v.path,originals[i]);v.bytes=originals[i].length;if(i===0){v.width=64;v.height=48;}if(i===2){v.width=64;v.height=48;}});H.studio.saveStudio(d);}else{
   const f=require('../tests/helpers/encounter.cjs'),sources=[];for(const [i,id,media]of[[0,'one','photo'],[1,'sound','audio']]){const s=f.source(id,media);e.files.set(s.path,originals[i]);sources.push(await H.files.preserveSource(H.OWNER,s,()=>true));}H.files.saveEncounterDraft({version:1,owner:H.OWNER,origin:e.origin,title:'Real-byte controlled encounter',note:'Controlled fixtures, no provider inference.',linked:true,sources});
  }
  const r=await H.exported(e,kind),file=resolve(out,kind+'.birdoriginals');writeFileSync(file,e.files.get(r.path));const independent=JSON.parse(execFileSync(python,[resolve(root,'scripts/check_originals_bundle.py'),file,'--media','--extract',resolve(temp,'extracted-'+kind)],{encoding:'utf8'}));assert.equal(independent.seal,r.parsed.seal);assert.equal(independent.mediaDecoded,true);for(let i=0;i<independent.files.length;i++)assert.deepEqual(readFileSync(resolve(independent.extractedTo,independent.files[i].file)),originals[i]);const existing=readFileSync(resolve(independent.extractedTo,'notes.txt'));const again=spawnSync(python,[resolve(root,'scripts/check_originals_bundle.py'),file,'--extract',independent.extractedTo],{encoding:'utf8'});assert.notEqual(again.status,0);assert.deepEqual(readFileSync(resolve(independent.extractedTo,'notes.txt')),existing);
  const before=kind==='encounter'?H.files.readEncounterDraft(H.OWNER):null;if(kind==='studio')H.studio.saveStudio(H.studio.blankStudio(H.OWNER,{kind:'post',target:'',parent:''}));
  const restored=await e.bundle.stageBundle(r.path,r.parsed,H.OWNER,kind,H.work,(p,paths)=>e.adapters.restoreOriginals(e.scope,p,paths,H.work)),items=kind==='studio'?H.studio.readStudio(H.OWNER).items:H.files.readReport(H.OWNER,restored.id).draft.sources;
  for(let i=0;i<items.length;i++)assert.deepEqual(e.files.get(items[i].path),originals[i]);if(kind==='encounter')assert.deepEqual(H.files.readEncounterDraft(H.OWNER),before);
  let corruptions=0;const native=e.files.get(r.path);for(const mode of ['truncate','append','flip','metadata-length']){const b=Buffer.from(native);let damaged;if(mode==='truncate')damaged=b.subarray(0,-1);else if(mode==='append')damaged=Buffer.concat([b,Buffer.from([0])]);else if(mode==='metadata-length'){b.writeUInt32LE(0xffffffff,8);damaged=b;}else{b[b.length-1]^=1;damaged=b;}const bad=resolve(temp,kind+'-'+mode+'.birdoriginals');writeFileSync(bad,damaged);const result=spawnSync(python,[resolve(root,'scripts/check_originals_bundle.py'),bad,'--extract',resolve(temp,'rejected-'+kind+'-'+mode)],{encoding:'utf8'});assert.notEqual(result.status,0,mode);assert.equal(existsSync(resolve(temp,'rejected-'+kind+'-'+mode)),false);corruptions++;}
  results.push({scope:kind,realOriginals:items.length,bytes:independent.bytes,metadataSHA256:independent.seal,byteExact:true,independentMediaDecode:true,independentExtraction:true,existingOutputPreserved:true,rejectedBeforeExtraction:true,corruptionsRejected:corruptions,files:independent.files,networkCalls:e.calls.length,existingEncounterDraftPreserved:kind==='encounter'?true:undefined});
 }
 const report={version:'0.4.88',basis:'compiled production export/import with real JPEG/WAV/H264 bytes, Pillow/ffprobe native shims and independent Python parser; not native WeChat',results,originals:5,corruptionCases:8,failed:0,externalProviders:false,nativeAcceptance:'pending'};writeFileSync(resolve(out,'verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{rmSync(temp,{recursive:true,force:true});}
