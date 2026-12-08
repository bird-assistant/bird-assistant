import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const origin='https://api.auroraliu.cn:8080';
const bool=value=>typeof value==='boolean',positive=value=>Number.isSafeInteger(value)&&value>0;
const atLeast=min=>value=>Number.isSafeInteger(value)&&value>=min;
export const readinessContracts=[
 {service:'vision',path:'/api/v1/vision/readyz',fields:{status:'ready'}},
 {service:'writing',path:'/api/v1/journal/capabilities',fields:{version:1,configured:bool,asrEnabled:bool},configured:['configured','asrEnabled']},
 {service:'finder',path:'/api/v1/map/find-birds-capabilities',fields:{version:1,configured:bool,webSearch:true,sourceCitations:true,sourceFreshness:1,evidenceLedger:1,candidateAreaLayer:1,shortResultCache:1},configured:['configured']},
 {service:'books-h5',path:'/api/v1/community/books/capabilities',fields:{version:1,privateBooks:true,playbackFileVersion:atLeast(3),journalWebVersion:1,journalWebConfigured:bool},configured:['journalWebConfigured']},
 {service:'editable-sync',path:'/api/v1/community/journal-sync/capabilities',fields:{version:1,editableOriginals:true,chunkBytes:positive,maxBytes:positive,retainedVersions:atLeast(2),maxDocuments:atLeast(12)}},
 {service:'media-studio',path:'/api/v1/community/media-studio/capabilities',fields:{version:1,maxItems:atLeast(3),multiClipPosts:true,replyClips:true,conversationMedia:true,senderWithdrawal:true,clipsEnabled:bool},configured:['clipsEnabled']},
 {service:'journal-movies',path:'/api/v1/journal/movies/capabilities',fields:{version:1,enabled:bool,maxPages:atLeast(8),maxSeconds:atLeast(120),maxBytes:positive,playbackFileVersion:atLeast(3)},configured:['enabled']},
 {service:'encounter',path:'/api/v1/community/encounters/capabilities',fields:{version:1,maxPhotos:atLeast(4),maxAudio:atLeast(1),scorePolicy:'separate-native-scales',audioScope:'encounter',reportStorage:'local',automaticSpeciesConfirmation:false,principal_sha256:value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)}},
];

async function boundedJson(response){
 if(Number(response.headers.get('content-length'))>32768){await response.body?.cancel();return null;}
 const reader=response.body?.getReader();if(!reader)return null;const chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();return null;}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const value=JSON.parse(new TextDecoder().decode(bytes));return value&&typeof value==='object'&&!Array.isArray(value)?value:null;
 }catch{return null;}finally{reader.releaseLock();}
}

/** Fixed-origin GETs only. No response body, token, account ID or error detail enters the report. */
export async function probeServiceReadiness(fetcher=globalThis.fetch,{token}={}){
 if(token!==undefined&&(typeof token!=='string'||!token||token.length>8192||/[\r\n]/.test(token)))throw Error('Invalid readiness credential.');
 const checks=await Promise.all(readinessContracts.map(async contract=>{
  const {service,path}=contract;let result;
  try{
   const response=await fetcher(origin+path,{method:'GET',redirect:'error',headers:{Accept:'application/json',...(token?{Authorization:'Bearer '+token}:{})},signal:AbortSignal.timeout(8000)});
   const http=response.status;
   if(http!==200){await response.body?.cancel();result={service,http,status:http===401||http===403?'authentication-required':http===404?'route-unavailable':'unavailable',missing:[]};}
   else{
    const data=await boundedJson(response);
    if(!data)result={service,http,status:'invalid-response',missing:[]};
    else{
     const missing=Object.entries(contract.fields).filter(([key,expected])=>typeof expected==='function'?!expected(data[key]):data[key]!==expected).map(([key])=>key);
     const unconfigured=(contract.configured||[]).filter(key=>data[key]!==true);
     result={service,http,status:missing.length?'older-contract':unconfigured.length?'not-configured':'compatible',missing:missing.length?missing:unconfigured};
    }
   }
  }catch{result={service,http:null,status:'unreachable-or-redirected',missing:[]};}
  return result;
 }));
 return {checkedAt:new Date().toISOString(),authentication:token?'provided':'not-provided',scope:'Read-only capability contracts. No inference, media transfer, account change or end-to-end operation.',status:checks.every(c=>c.status==='compatible')?'capabilities-compatible':'acceptance-blocked',endToEnd:'unverified',checks};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.some(arg=>arg!=='--json')){process.stderr.write('Usage: npm run readiness -- [--json]\n');process.exitCode=1;}
 else{
  try{
   const report=await probeServiceReadiness(globalThis.fetch,{token:process.env.BIRD_READINESS_TOKEN||undefined});
   process.stdout.write(args.includes('--json')?JSON.stringify(report,null,2)+'\n':report.status+'; end-to-end unverified\n'+report.checks.map(c=>`${c.service}: HTTP ${c.http??'unverified'} / ${c.status}${c.missing.length?' / '+c.missing.join(', '):''}`).join('\n')+'\n');
   process.exitCode=report.status==='capabilities-compatible'?0:2;
  }catch{process.stderr.write('Readiness configuration is invalid; no credential was printed.\n');process.exitCode=1;}
 }
}
