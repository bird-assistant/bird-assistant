// Production upload/parser code over a real local HTTP service. No WeChat native claim.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {startRecognition}=require('../../.test-build/services/recognition.js');
const {photoTransport}=require('../../.test-build/services/vision-network.js');
const fixture=JSON.parse(fs.readFileSync(process.argv[2])),rows=[];
global.wx={request(options){const c=new AbortController();fetch(options.url,{method:options.method,headers:options.header,body:options.data?Buffer.from(options.data):undefined,signal:c.signal}).then(async r=>options.success({statusCode:r.status,data:await r.text(),header:Object.fromEntries(r.headers)})).catch(error=>options.fail({errMsg:String(error)}));return {abort:()=>c.abort()};}};
(async()=>{
 for(const item of fixture.cases){
  let raw,status;const bytes=fs.readFileSync(item.path),input={kind:fixture.kind,filePath:item.path,reference:item.id};
  const transport=fixture.kind==='photo'?photoTransport({origin:fixture.origin,header:{}},bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),{}):{upload(request,success,fail){const c=new AbortController(),body=new FormData();for(const[k,v]of Object.entries(request.formData))body.append(k,v);body.append('audio',new Blob([bytes]),item.path.split('/').pop());fetch(fixture.origin+request.path,{method:'POST',body,signal:c.signal}).then(async r=>success({statusCode:r.status,data:await r.text(),header:Object.fromEntries(r.headers)})).catch(fail);return {abort:()=>c.abort()};}};
  const upload=transport.upload;transport.upload=(request,success,fail)=>upload(request,response=>{status=response.statusCode;try{raw=JSON.parse(response.data);}catch{}success(response);},fail);
  try{const result=await startRecognition(transport,input).result;assert.equal(result.kind,fixture.kind);assert.equal(result.example,false);assert.equal(status,200);rows.push({...item,status,raw,result});}
  catch(error){rows.push({...item,status,raw,error:{code:error.code,message:error.message}});if(!item.expectedError)throw error;assert.equal(error.code,item.expectedError);}
 }
 fs.writeFileSync(fixture.output,JSON.stringify({scope:'Compiled production transport/parser, real loopback HTTP and local CPU model. Native file/compression bridge is adapted; photo species classifier disabled.',kind:fixture.kind,rows},null,2));
 console.log(JSON.stringify({kind:fixture.kind,cases:rows.length,successful:rows.filter(r=>r.result).length,expectedErrors:rows.filter(r=>r.error).length}));
})().catch(error=>{console.error(error);process.exitCode=1;});
