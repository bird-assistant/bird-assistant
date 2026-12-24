import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const projectRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const json=path=>JSON.parse(readFileSync(path,'utf8'));
const publicOrigin='https://api.auroraliu.cn:8080';
const requiredCommunity={mapSelectedLocation:1,postGallery:1,dailyCheckIn:1,groupMessagePreview:1,groupAvatars:1,maxImages:9,maxJournals:3};
export const nativeGates=[
  'DevTools full Compile and actual upload-package analysis',
  'Real AppID binding and legal request/upload/socket domains',
  'Phone keyboard, microphone, crop/export, share and persistent-draft smoke',
  'Dual-screen half/half, trifold thirds and resize/background continuity',
  'Authenticated hosted capabilities and an explicitly chosen end-to-end operation',
];

/** Read only selected configuration fields. Never emit AppIDs, credentials or private file contents. */
export function inspectProject(root=projectRoot){
  const errors=[],warnings=[],packages=[];
  const read=(path,optional=false)=>{
    if(optional&&!existsSync(join(root,path)))return null;
    try{return json(join(root,path));}catch{errors.push('Cannot read valid JSON: '+path);return null;}
  };
  const pkg=read('package.json'),lock=read('package-lock.json'),app=read('miniprogram/app.json');
  const local=read('project.config.json',true),privateConfig=read('project.private.config.json',true);
  const version=typeof pkg?.version==='string'?pkg.version:null;
  let runtimeVersion=null,cloudBackup='unknown';
  // Read metadata from either the editable project or its DevTools payload.
  const extension=existsSync(join(root,'miniprogram/app.js'))&&!existsSync(join(root,'miniprogram/app.ts'))?'js':'ts';
  try{runtimeVersion=readFileSync(join(root,'miniprogram/services/build.'+extension),'utf8').match(/APP_VERSION\s*=\s*['"]([0-9.]+)['"]/)?.[1]||null;}
  catch{errors.push('Cannot read runtime version.');}
  if(!version||runtimeVersion!==version||lock?.version!==version||lock?.packages?.['']?.version!==version)errors.push('Package, lockfile and startup versions must agree.');
  const identity=local?/^wx[0-9a-f]{16}$/.test(local.appid||'')?'configured':local.appid==='touristappid'?'tourist':'invalid':'missing';
  if(identity!=='configured')warnings.push('A real local AppID is required for phone/experience acceptance; setup preserves existing identity.');
  if(identity==='invalid')errors.push('Local AppID format is invalid.');
  if(local&&(typeof local.miniprogramRoot!=='string'||resolve(root,local.miniprogramRoot)!==join(root,'miniprogram')))errors.push('Local miniprogramRoot must point to miniprogram/.');
  if(local&&local.compileType!=='miniprogram')errors.push('Local compileType must be miniprogram.');
  const urlChecks=privateConfig?.setting?.urlCheck??local?.setting?.urlCheck;
  if(urlChecks!==true)warnings.push('Domain checks are disabled or unspecified locally; a simulator bypass does not validate phone domains.');
  const minified=local?.setting?.minified===true;
  if(!minified)warnings.push('Local JavaScript minification is disabled or unspecified; inspect the actual native upload package.');
  try{const config=readFileSync(join(root,'miniprogram/field/services/cloud-vault-config.'+extension),'utf8');cloudBackup=/enabled\s*:\s*(?:false|!1)\b/.test(config)?'disabled':/enabled\s*:\s*(?:true|!0)\b/.test(config)?'enabled-needs-native-verification':'unknown';}
  catch{warnings.push('Cloud backup configuration could not be inspected.');}
  const client=join(root,'miniprogram');
  if(app?.permission?.['scope.userLocation']||Array.isArray(app?.requiredPrivateInfos)&&app.requiredPrivateInfos.some(key=>/^(getLocation|chooseLocation|startLocationUpdate|startLocationUpdateBackground|onLocationChange|choosePoi)$/.test(key)))
    errors.push('Unexpected precise location permission. Only coarse, optional location may be declared.');
  const fuzzy=Array.isArray(app?.requiredPrivateInfos)&&app.requiredPrivateInfos.includes('getFuzzyLocation');
  if(Boolean(app?.permission?.['scope.userFuzzyLocation']?.desc?.trim())!==fuzzy)
    errors.push('Fuzzy location permission and its purpose must be declared together.');
  const subpackages=Array.isArray(app?.subpackages)?app.subpackages:[];
  const roots=subpackages.map(item=>item.root).filter(item=>typeof item==='string'&&item&&!item.split('/').includes('..'));
  if(roots.length!==subpackages.length)errors.push('Subpackage roots are missing or invalid.');
  const buckets=new Map([['main',{name:'main',files:0,sourceBytes:0,largest:[]}],...roots.map(name=>[name,{name,files:0,sourceBytes:0,largest:[]}])]);
  const walk=dir=>{
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      const path=join(dir,entry.name);
      if(entry.isSymbolicLink()){warnings.push('A symlink was skipped in the source inventory.');continue;}
      if(entry.isDirectory()){walk(path);continue;}
      if(!entry.isFile())continue;
      const name=relative(client,path).replaceAll('\\','/'),bytes=statSync(path).size;
      if(/\.(?:ts|js|wxml)$/.test(name)&&/wx\s*\.\s*(?:getLocation|chooseLocation|startLocationUpdate(?:Background)?|onLocationChange|choosePoi)\b|scope\.userLocation|\bshow-location\s*=/.test(readFileSync(path,'utf8')))
        errors.push('Unexpected device location access in '+name);
      if(/\.(?:ts|js)$/.test(name)&&/wx\s*\.\s*getFuzzyLocation\b/.test(readFileSync(path,'utf8'))&&(!fuzzy||!/^services\/approximate-area\.(ts|js)$/.test(name)))
        errors.push('Unexpected fuzzy location call in '+name);
      const owner=roots.filter(prefix=>name.startsWith(prefix+'/')).sort((a,b)=>b.length-a.length)[0]||'main';
      const bucket=buckets.get(owner);bucket.files++;bucket.sourceBytes+=bytes;bucket.largest.push({path:name,bytes});
    }
  };
  try{walk(client);}catch{errors.push('Cannot inventory mini-program source files.');}
  for(const bucket of buckets.values()){
    // 0.4.130 passed a raw 2 MiB check yet Windows Preview measured 2063 KiB.
    // Reserve space for native transforms. This is a project budget, not a size prediction.
    if((bucket.name==='journal'||bucket.name==='main')&&bucket.sourceBytes>1984*1024){
      errors.push(`${bucket.name} source is ${Math.ceil(bucket.sourceBytes/1024)} KiB. Restore the 64 KiB project reserve before Preview (1984 KiB raw budget).`);
    }
    if(bucket.sourceBytes>2*1024*1024){
      const label=bucket.name==='main'?'Main package':`/${bucket.name}/ subpackage`;
      warnings.push(`${label} source totals ${Math.ceil(bucket.sourceBytes/1024)} KiB. Check the 2048 KiB limit with a DevTools preview.`);
    }
    bucket.largest.sort((a,b)=>b.bytes-a.bytes||a.path.localeCompare(b.path));
    bucket.largest=bucket.largest.slice(0,5);
    packages.push(bucket);
  }
  const routes=(app?.pages?.length||0)+subpackages.reduce((sum,item)=>sum+(item.pages?.length||0),0);
  return {version,runtimeVersion,sourceStatus:errors.length?'blocked':'passed',errors,warnings:[...new Set(warnings)],
    local:{identity,urlChecksEnabled:urlChecks===true,minificationEnabled:minified,cloudBackup},routes,
    inventory:{measurement:'Raw directory bytes before native TypeScript compilation, minification and packOptions; not upload size.',packages},
    nativeAcceptance:'pending',nativeGates};
}

async function boundedJson(response){
  if(Number(response.headers.get('content-length'))>32768){await response.body?.cancel();return null;}
  const reader=response.body?.getReader();if(!reader)return null;
  let size=0;const chunks=[];
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768){await reader.cancel();return null;}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const value=JSON.parse(new TextDecoder().decode(bytes));return value&&typeof value==='object'&&!Array.isArray(value)?value:null;
  }catch{return null;}finally{reader.releaseLock();}
}

/** Exactly three public GETs: no login, headers with credentials, inference, files or state mutation. */
export async function probePublicCapabilities(fetcher=globalThis.fetch){
  const routes=[['vision','/api/v1/vision/readyz'],['community','/api/v1/community/capabilities'],['journal','/api/v1/journal/capabilities']];
  const checks=await Promise.all(routes.map(async([service,path])=>{
    try{
      const response=await fetcher(publicOrigin+path,{method:'GET',headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
      const http=response.status;
      if(http===401||http===403){await response.body?.cancel();return {service,http,status:'authentication-required',missing:[]};}
      if(http!==200){await response.body?.cancel();return {service,http,status:http===404?'route-unavailable':'unavailable',missing:[]};}
      const data=await boundedJson(response);
      if(!data)return {service,http,status:'invalid-response',missing:[]};
      if(service==='community'){
        const missing=Object.entries(requiredCommunity).filter(([key,min])=>typeof data[key]!=='number'||data[key]<min).map(([key])=>key);
        return {service,http,status:missing.length?'older-contract':'compatible',missing};
      }
      if(service==='journal'){
        const missing=[...(data.version===1?[]:['version1']),...(data.configured===true?[]:['writingConfigured']),...(data.asrEnabled===true?[]:['voiceTranscription'])];
        return {service,http,status:missing.length?'not-ready':'configured',missing};
      }
      return {service,http,status:data.status==='ready'?'ready':'not-ready',missing:[]};
    }catch{return {service,http:null,status:'unreachable-or-redirected',missing:[]};}
  }));
  const blocked=checks.some(item=>!['ready','compatible','configured','authentication-required'].includes(item.status));
  return {checkedAt:new Date().toISOString(),scope:'Unauthenticated public configuration only; no model call or delivery test.',status:blocked?'blocked':'needs-authenticated-acceptance',checks};
}

export function formatReport(report){
  const lines=[`Bird Assistant ${report.version||'unknown'} — release preflight`,
    `Source/configuration: ${report.sourceStatus}; native/phone acceptance: pending.`,
    `Local AppID: ${report.local.identity}; domain checks: ${report.local.urlChecksEnabled?'enabled':'not enabled'}; CloudBase backup: ${report.local.cloudBackup}.`,
    `${report.routes} routes. Raw source inventory (NOT the native upload size):`,
    ...report.inventory.packages.map(item=>`  ${item.name}: ${item.sourceBytes} bytes / ${item.files} files`),
    ...report.errors.map(item=>'ERROR: '+item),...report.warnings.map(item=>'CHECK: '+item)];
  if(report.publicService)lines.push('Public service: '+report.publicService.status,...report.publicService.checks.map(item=>`  ${item.service}: HTTP ${item.http??'unverified'} / ${item.status}${item.missing.length?' / missing '+item.missing.join(', '):''}`));
  else lines.push('Public service: not probed. Optional: npm run preflight -- --remote');
  lines.push('Manual gates remain:',...nativeGates.map(item=>'  - '+item));
  return lines.join('\n')+'\n';
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  if(args.some(arg=>!['--remote','--json'].includes(arg))){process.stderr.write('Usage: npm run preflight -- [--remote] [--json]\n');process.exitCode=1;}
  else{
    const report=inspectProject();
    if(args.includes('--remote'))report.publicService=await probePublicCapabilities();
    process.stdout.write(args.includes('--json')?JSON.stringify(report,null,2)+'\n':formatReport(report));
    process.exitCode=report.sourceStatus==='blocked'?1:report.publicService?.status==='blocked'?2:0;
  }
}
