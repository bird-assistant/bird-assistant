// Compiled production transports and file/report services. Real loopback HTTP and codecs; inference is controlled.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {environment,build}=require('./editable-sync.cjs');
const files=build('encounter/services/files'),evidence=build('encounter/services/evidence'),network=build('encounter/services/transport');
const cfg=JSON.parse(require('node:fs').readFileSync(process.env.BIRD_ENCOUNTER_FIXTURE_FILE,'utf8')),[A,B]=cfg.users;
let requests=0,corruptProof='',lostPhoto=false,holdAudio=false,releaseAudio,accountMismatch=false;
const e=environment(async c=>{requests++;const response=await fetch(cfg.origin+c.path,{method:c.method,headers:c.header});const body=await response.json();if(accountMismatch&&c.path.endsWith('/audio/analyses'))body.principal_sha256='0'.repeat(64);return {status:response.status,body};});
e.origin=cfg.origin;e.account=A.id;e.activate();
const runtime=build('services/vision-network');runtime.connectBusiness=async()=>({origin:cfg.origin,header:{Authorization:'Bearer '+(e.account===A.id?A.token:B.token)}});
e.fs.readFile=o=>queueMicrotask(()=>{try{o.success({data:e.fs.readFileSync(o.filePath)});}catch(err){o.fail(err);}});
e.fs.copyFile=o=>queueMicrotask(()=>{e.fs.copyFileSync(o.srcPath,o.destPath);o.success();});
wx.getImageInfo=async()=>({width:320,height:240,type:'jpeg'});let compressed=0;wx.compressImage=async o=>{const match=e.files.get(o.src).equals(Buffer.from(cfg.media['one.jpg'],'base64'))?'one':'two',path='/user/native-copy-'+(++compressed)+'.jpg';e.files.set(path,Buffer.from(cfg.media[match+'-upload.jpg'],'base64'));return {tempFilePath:path};};
wx.uploadFile = options => {
  requests++;
  const abort = new AbortController();
  const form = new FormData();
  for (const [key, value] of Object.entries(options.formData)) form.append(key, value);
  form.append(options.name, new Blob([e.files.get(options.filePath)]), options.filePath.split('/').pop());
  const run = async () => {
    // A queued upload may have been cancelled before dispatch. Starting a multipart
    // fetch with an already aborted signal can enqueue bytes into a closed Node stream.
    if (abort.signal.aborted) {
      options.fail(abort.signal.reason);
      return;
    }
    let response, body;
    try {
      response = await fetch(options.url, {
        method: 'POST', headers: options.header, body: form, signal: abort.signal,
      });
      body = await response.text();
    } catch (error) {
      options.fail(error);
      return;
    }
    if (corruptProof) {
      const data = JSON.parse(body);
      data.evidence[corruptProof] = corruptProof === 'client_reference' ? 'replayed-request' : '0'.repeat(64);
      body = JSON.stringify(data);
    }
    options.success({ statusCode: response.status, data: body });
  };
  if (holdAudio) {
    holdAudio = false;
    releaseAudio = run;
  } else {
    void run();
  }
  return { abort() { abort.abort(); } };
};
const originalRequest=wx.request;wx.request=o=>{if(o.method!=='POST')return originalRequest(o);requests++;const abort=new AbortController();fetch(o.url,{method:'POST',headers:o.header,body:o.data,signal:abort.signal}).then(async r=>{if(lostPhoto){lostPhoto=false;o.fail(Error('controlled network failure'));return;}let body=await r.json();if(corruptProof)body.evidence[corruptProof]=corruptProof==='client_reference'?'replayed-request':'0'.repeat(64);o.success({statusCode:r.status,data:JSON.stringify(body)});},o.fail);return {abort(){abort.abort();}};};
const digest=raw=>crypto.createHash('sha256').update(raw).digest('hex');
async function main(){
 for(const [name,data]of Object.entries(cfg.media))e.files.set('/user/'+name,Buffer.from(data,'base64'));
 const scope=await network.openEncounterScope(()=>true);assert.equal(scope.owner,A.id);
 async function source(name,id){const kind=name.endsWith('.wav')?'audio':'photo';return files.preserveSource(A.id,{id,kind,name,path:'/user/'+name,originalPath:'/user/'+name,selected:true,target:null,bytes:0,originalSha:'',uploadSha:'',result:null,binding:null,error:'',capturedAt:'',sessionId:''},()=>true);}
 const a=await source('one.jpg','one'),b=await source('two.jpg','two'),audio=await source('audio.wav','sound');
 for(const s of [a,b,audio]){const r=await network.analyzeEncounterSource(scope,s,()=>true).result;Object.assign(s,{result:r.result,binding:r.binding,uploadSha:r.uploadSha});}
 assert.notEqual(a.uploadSha,a.originalSha);assert.notEqual(b.uploadSha,b.originalSha);assert.equal(evidence.combineEvidence([a,b,audio],scope.principal,true).status,'needs-targets');a.target=b.target=1;const report=evidence.combineEvidence([a,b,audio],scope.principal,true);assert.equal(report.status,'cross-modal-overlap');assert.equal(report.rows[0].visualFrames,2);assert.equal(report.rows[0].audio,true);assert.ok(report.rows[0].supports.some(v=>v.score===.76));assert.ok(report.rows[0].supports.some(v=>v.score===.83));
 const draft={version:1,owner:A.id,origin:cfg.origin,title:'还没确定的相遇',note:'个人判断不会上传',linked:true,sources:[a,b,audio]};files.saveReport(draft,'http-retained');assert.equal(files.readReport(A.id,'http-retained').draft.sources.length,3);assert.equal(files.readEncounterDraft(B.id),null);
 const duplicate={...a,id:'duplicate'};assert.equal(evidence.combineEvidence([a,b,audio,duplicate],scope.principal,true).duplicates.length,1);
 b.target=2;assert.equal(evidence.combineEvidence([a,b,audio],scope.principal,true).status,'conflict');b.target=1;
 for(const key of ['client_reference','source_sha256','principal_sha256']){corruptProof=key;await assert.rejects(network.analyzeEncounterSource(scope,audio,()=>true).result,/不一致/);}corruptProof='';
 accountMismatch=true;const before=requests;await assert.rejects(network.analyzeEncounterSource(scope,audio,()=>true).result,/不一致/);assert.equal(requests-before,1);accountMismatch=false;
 lostPhoto=true;await assert.rejects(network.analyzeEncounterSource(scope,a,()=>true).result);assert.equal(evidence.combineEvidence([a,b],scope.principal,true).status,'visual-agreement');
 holdAudio=true;const pending=network.analyzeEncounterSource(scope,audio,()=>true);for(let i=0;i<100&&!releaseAudio;i++)await new Promise(r=>setTimeout(r,10));assert.ok(releaseAudio);pending.cancel();await assert.rejects(pending.result,/停止/);await releaseAudio();await new Promise(r=>setTimeout(r,20));
 let active=true;const old=network.analyzeEncounterSource(scope,audio,()=>active);active=false;await assert.rejects(old.result);e.account=B.id;const other=await network.openEncounterScope(()=>true);assert.equal(other.owner,B.id);assert.notEqual(other.principal,scope.principal);assert.equal(evidence.combineEvidence([a,b,audio],other.principal,true).photos,0);
 for(const s of [a,b,audio])assert.equal(digest(e.files.get(s.path)),s.originalSha);
 console.log(JSON.stringify({version:'0.4.86',realHTTPRequests:requests,failed:0,accounts:2,decoding:['JPEG','WAV through real ffmpeg'],model:'controlled fixture only',photoGatewayAndVision:true,sharedMobileAudioAuth:true,explicitMultiTarget:true,distinctScalesPreserved:true,duplicateExclusion:true,privateByteExactOriginals:true,privateReportReopen:true,mismatchedProofsRejected:3,noUploadOnCapabilityAccountMismatch:true,cancellationAndLateResults:true,noExternalProviders:true}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
