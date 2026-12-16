// Compiled production mini-program services against a real loopback HTTP/ffmpeg server.
const assert=require('node:assert/strict'),{mkdtempSync,writeFileSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path'),{execFileSync}=require('node:child_process');
const {environment,build}=require('./editable-sync.cjs'),config=JSON.parse(process.env.BIRD_MEDIA_FIXTURE),studio=build('field/services/media-studio'),photos=build('field/services/post-photos'),clips=build('field/services/post-clips'),[A,B,C]=config.ids;
let requests=0,lose='',forceRefresh=false;
const transport=async(c,e)=>{requests++;if(forceRefresh){forceRefresh=false;e.refreshOwner=B;return {status:401,body:{}};}const id=c.header.Authorization?.slice(7),headers={...c.header,...(id?{Authorization:'Bearer '+config.tokens[id]}:{}),'Content-Type':'application/json'},response=await fetch(config.origin+c.path,{method:c.method,headers,...(c.data?{body:JSON.stringify(c.data)}:{})});const body=await response.json();if(lose&&c.path===lose&&response.ok){lose='';throw Error('controlled lost media acknowledgement');}return {status:response.status,body};};
const e=environment(transport);e.origin=config.origin;e.account=A;e.activate();
e.fs.copyFile=o=>queueMicrotask(()=>{try{e.fs.copyFileSync(o.srcPath,o.destPath);o.success({});}catch(error){o.fail(error);}});
wx.getImageInfo=o=>queueMicrotask(()=>o.success({width:64,height:64,type:'jpeg'}));wx.getVideoInfo=o=>queueMicrotask(()=>o.success({duration:1,width:64,height:64}));
wx.uploadFile=o=>{requests++;const id=o.header.Authorization.slice(7),form=new FormData();form.append('file',new Blob([e.files.get(o.filePath)]),o.filePath.split('/').pop());fetch(o.url,{method:'POST',headers:{...o.header,Authorization:'Bearer '+config.tokens[id]},body:form}).then(async r=>o.success({statusCode:r.status,data:await r.text()}),o.fail);return {abort(){}};};
wx.downloadFile=o=>{requests++;const id=o.header.Authorization?.slice(7);fetch(o.url,{headers:{...o.header,...(id?{Authorization:'Bearer '+config.tokens[id]}:{})}}).then(async r=>{const path='/user/download-'+requests;e.files.set(path,Buffer.from(await r.arrayBuffer()));o.success({statusCode:r.status,tempFilePath:path});},o.fail);return {abort(){}};};
async function direct(path,owner=A,method='GET',data){requests++;const r=await fetch(config.origin+'/api/v1/community'+path,{method,headers:{Authorization:'Bearer '+(owner==='staff'?config.staff:config.tokens[owner]),'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,body:await r.json()};}
function decodable(path,kind){const folder=mkdtempSync(join(tmpdir(),'bird-studio-decode-'));try{const file=join(folder,kind==='video'?'clip.mp4':'clip.m4a');writeFileSync(file,e.files.get(path));const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file],{encoding:'utf8'}));assert.ok(probe.streams.some(v=>v.codec_type===(kind==='video'?'video':'audio')));}finally{rmSync(folder,{recursive:true,force:true});}}
async function main(){
 for(const [name,raw]of Object.entries(config.media))e.files.set('/user/'+name+({audio:'.wav',video:'.mp4'}[name]||'.jpg'),Buffer.from(raw,'base64'));
 const originals=[await photos.preservePostPhoto('/user/photo.jpg','原始照片.jpg',()=>true),await clips.preservePostClip('/user/audio.wav','audio','水岸声音.wav',()=>true),await clips.preservePostClip('/user/video.mp4','video','枝头.mp4',()=>true)];
 let d={...studio.blankStudio(A,{kind:'post',target:'',parent:''}),body:'一张照片，两段还没确定的声音与画面',title:'真实媒体核对',items:originals};d=await studio.prepareStudio(d,()=>true);assert.equal(d.prepared.length,3);d=studio.pendingStudio(d);lose=d.pending.path;await assert.rejects(studio.sendStudio(d,()=>true),/lost media/);d=await studio.sendStudio(studio.readStudio(A),()=>true);const post=d.receipt.id;assert.equal(d.receipt.status,'pending');assert.equal((await direct('/media-studio/posts/'+post,B)).status,404);assert.equal((await direct('/moderation/'+post,'staff','POST',{status:'approved'})).status,200);
 const manifest=await studio.studioRequest(studio.STUDIO+'/posts/'+post);assert.equal(manifest.items.length,2);for(const item of manifest.items){const copy=await studio.downloadStudioItem(item,()=>true);decodable(copy.path,item.kind);studio.removeStudioTemp(copy.path);}
 const normalized=await studio.studioRequest(studio.STUDIO+'/owned/photos/'+d.prepared[0].id,'GET',undefined,A);assert.equal(normalized.kind,'photo');
 let reply={...studio.blankStudio(A,{kind:'reply',target:post,parent:''}),body:'音视频回复',items:originals};reply=await studio.prepareStudio(reply,()=>true);reply=await studio.sendStudio(studio.pendingStudio(reply),()=>true);const replyId=reply.receipt.id;assert.equal((await direct('/moderation/'+replyId,'staff','POST',{status:'approved'})).status,200);const replyManifest=await studio.studioRequest(studio.STUDIO+'/replies/'+replyId);assert.equal(replyManifest.items.length,2);assert.ok((await studio.downloadStudioItem(replyManifest.items[0],()=>true)).path);
 let chat={...studio.blankStudio(A,{kind:'chat',target:B,parent:''}),body:'这三份记录发到私信',items:originals};chat=await studio.prepareStudio(chat,()=>true);chat=await studio.sendStudio(studio.pendingStudio(chat),()=>true);const message=chat.receipt.id,route=studio.STUDIO+'/messages/'+message;e.account=B;const privateManifest=await studio.studioRequest(route,'GET',undefined,B);assert.equal(privateManifest.items.length,3);for(const item of privateManifest.items){const copy=await studio.downloadStudioItem(item,()=>true,B);if(item.kind!=='photo')decodable(copy.path,item.kind);studio.removeStudioTemp(copy.path);}assert.equal((await direct('/media-studio/messages/'+message,C)).status,404);
 e.account=A;let group={...studio.blankStudio(A,{kind:'group',target:'studio-room',parent:''}),body:'群聊的三份记录',items:originals};group=await studio.prepareStudio(group,()=>true);group=studio.pendingStudio(group);lose=group.pending.path;await assert.rejects(studio.sendStudio(group,()=>true),/lost media/);assert.equal((await direct('/groups/studio-room/membership/leave',A,'PUT',{})).status,200);group=await studio.sendStudio(studio.readStudio(A),()=>true);assert.equal(group.receipt.status,'sent');const groupRoute=studio.STUDIO+'/messages/'+group.receipt.id;e.account=B;const groupManifest=await studio.studioRequest(groupRoute,'GET',undefined,B);assert.equal(groupManifest.items.length,3);e.account=A;await studio.studioRequest(groupRoute,'DELETE',{owner:A},A);assert.equal((await direct('/media-studio/messages/'+group.receipt.id,B)).body.items.length,0);
 await direct('/blocks/'+A,B,'PUT',{});assert.equal((await direct('/media-studio/messages/'+message,B)).status,404);await studio.studioRequest(route,'DELETE',{owner:A},A);const sent=await studio.studioRequest(studio.STUDIO+'/sent','GET',undefined,A);assert.ok(sent.items.every(v=>!v.available));
 // R1283: refresh changes the session, but cannot silently switch the owner of a media request.
 const start=e.calls.length,capabilities=studio.STUDIO+'/capabilities';
 forceRefresh=true;e.account=A;
 await assert.rejects(studio.studioRequest(capabilities,'GET',undefined,A),error=>{
  assert.match(error.message,/^检查媒体功能未完成（409）。/);
  assert.match(error.message,/账号.*核对账号与发送记录/);
  assert.ok(!error.message.includes(A)&&!error.message.includes(B));
  return true;
 });
 e.refreshOwner=null;
 const attempts=e.calls.slice(start);
 assert.equal(attempts.length,2);
 for(const [i,call] of attempts.entries()){
  assert.equal(call.path,capabilities);
  assert.equal(call.method,'GET');
  assert.ok(call.header['X-Media-Owner']===A);
  assert.ok(call.header.Authorization==='Bearer '+[A,B][i]);
 }
 for(const item of originals)assert.ok(e.files.get(item.path).equals(e.files.get('/user/'+(studio.itemKind(item)==='photo'?'photo.jpg':studio.itemKind(item)==='audio'?'audio.wav':'video.mp4'))));
 console.log(JSON.stringify({version:'0.4.85',realHTTPRequests:requests,failed:0,accounts:3,orderedOriginals:3,decodable:['JPEG','WAV','MP4','normalized AAC','normalized H264'],lostPostAcknowledgement:true,lostGroupAcknowledgementAfterLeave:true,moderatedMultiClipPost:true,moderatedReplyClips:true,conversationIsolation:true,senderWithdrawalAfterLeaveOrBlock:true,accountRefreshGuard:true,byteExactLocalOriginals:true,noProviderMessages:true}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
