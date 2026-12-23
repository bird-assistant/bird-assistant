import {encodeCameraFrame,cameraEncoding,EncodedCameraFrame,warmCameraEncoder} from './canvas-readback';
import { RecognitionCandidate, RecognitionResult, trackCandidates, recognitionFailure, startRecognition } from './recognition';
import { connectVision, photoTransport, sendImage, sessionRequest, VisionConnection } from './vision-network';
import {LiveSampling} from './live-sampling';
import {LiveReview, ReviewReason} from './live-review';
import {nativeEffect} from './native-deadline';

const sessions='/api/v1/vision/sessions';
type Box = {x1:number;y1:number;x2:number;y2:number};
export interface LiveTrack {
id:number; appearanceRevision?:number; box:Box; style:string; appearance:string; label:string; state:string;
candidates:RecognitionCandidate[]; model:string; scope:string; catalogVersion:string; reviewReason?:ReviewReason;
}
export interface LiveFrame {width:number;height:number; tracks:LiveTrack[]; id:string; capturedAt:string; image:ArrayBuffer;
context:RecognitionResult['frameContext'];revision:string;}

// Tracker ids belong to the server session. Only number multiple *visible*
// subjects, left to right, without writing those numbers back to evidence.
export function visibleTargets(frame:LiveFrame,now=Date.now()){
 const age=now-Date.parse(frame.capturedAt);
 if(Number.isFinite(age)&&age>=LIVE_OVERLAY_MS)return [];
 return frame.tracks.filter(t=>t.appearance!=='lost').sort((a,b)=>a.box.x1-b.box.x1||a.id-b.id)
  .map((t,i,all)=>({...t,displayNumber:all.length>1?i+1:0}));
}
export const LIVE_OVERLAY_MS=1600;
export function nearbyConfirmation(previous:{id:number;at:number;box:Box;appearanceRevision?:number},current:{id:number;box:Box;appearanceRevision?:number},at:number){
 if(previous.appearanceRevision!==current.appearanceRevision||previous.id!==current.id||!Number.isFinite(at-previous.at)||at<previous.at||at-previous.at>1150)return false;
 const a=previous.box,b=current.box;
 const overlap=Math.max(0,Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1))*Math.max(0,Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1));
 return overlap>.55*Math.max((a.x2-a.x1)*(a.y2-a.y1),(b.x2-b.x1)*(b.y2-b.y1));
}
/** A prediction cannot take the headline from a target detected in the current frame. */
export function primaryLiveTrack<T extends {appearance:string;candidates:RecognitionCandidate[]}>(tracks:T[]):T|undefined{
const visible=tracks.filter(track=>track.appearance!=='lost');
return visible.find(track=>track.appearance==='confirmed'&&track.candidates[0]?.scoreType==='dongniao_confidence')
??visible.find(track=>track.appearance==='confirmed'&&track.candidates.length)
??visible.find(track=>track.appearance==='confirmed')??visible[0]??tracks[0];
}

interface ScreenBox {left:number;top:number;right:number;bottom:number;}
function screenBox(box:Box,width:number,height:number,viewWidth:number,viewHeight:number):ScreenBox|null{
if(![width,height,viewWidth,viewHeight].every(n=>Number.isFinite(n)&&n>0)||![box.x1,box.y1,box.x2,box.y2].every(Number.isFinite))return null;
const scale=Math.max(viewWidth/width,viewHeight/height),dx=(width*scale-viewWidth)/2,dy=(height*scale-viewHeight)/2;
const left=Math.max(0,box.x1*width*scale-dx),top=Math.max(0,box.y1*height*scale-dy),right=Math.min(viewWidth,box.x2*width*scale-dx),bottom=Math.min(viewHeight,box.y2*height*scale-dy);
return right>left&&bottom>top?{left,top,right,bottom}:null;
}
export function overlay(box:Box,width:number,height:number,viewWidth:number,viewHeight:number):string {
return screenStyle(screenBox(box,width,height,viewWidth,viewHeight));
}
function screenStyle(rect:ScreenBox|null){
if(!rect)return 'display:none';
const left=Math.round(rect.left),top=Math.round(rect.top),w=Math.max(1,Math.round(rect.right-rect.left)),h=Math.max(1,Math.round(rect.bottom-rect.top));
return `left:${left}px;top:${top}px;width:${w}px;height:${h}px`;
}
/** A label never covers a detected bird. Crowded labels stay in the clue list. */
export function trackLabel(box:Box,width:number,height:number,viewWidth:number,viewHeight:number,_index=0):string {
return trackOverlays([{box,label:'',id:0}],width,height,viewWidth,viewHeight)[0].labelStyle;
}
export function trackOverlays<T extends {box:Box;label:string;id:number;appearance?:string;displayNumber?:number}>(tracks:T[],width:number,height:number,viewWidth:number,viewHeight:number,bounds={top:0,bottom:viewHeight}){
const duplicatePrediction=(track:T)=>track.appearance==='lost'&&tracks.some(other=>{
if(other.appearance==='lost'||other===track)return false;
const a=track.box,b=other.box,intersection=Math.max(0,Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1))*Math.max(0,Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1));
return intersection>=.6*Math.min((a.x2-a.x1)*(a.y2-a.y1),(b.x2-b.x1)*(b.y2-b.y1));
});
const boxes=tracks.map(track=>{
const raw=duplicatePrediction(track)?null:screenBox(track.box,width,height,viewWidth,viewHeight);
if(!raw)return null;
const top=Math.max(raw.top,Math.ceil(bounds.top)),bottom=Math.min(raw.bottom,Math.floor(bounds.bottom));
return bottom-top>=1?{...raw,top,bottom}:null;
}),labels:ScreenBox[]=[],gap=5,labelHeight=26;
const intersects=(a:ScreenBox,b:ScreenBox)=>a.left<b.right+gap&&a.right+gap>b.left&&a.top<b.bottom+gap&&a.bottom+gap>b.top;
return tracks.map((track,index)=>{
const box=boxes[index],text=track.displayNumber===0?track.label:(track.displayNumber||track.id)+' · '+track.label,labelWidth=Math.min(190,viewWidth-24,Math.max(68,Array.from(text).reduce((n,c)=>n+(/[ -~]/.test(c)?6.5:12),18)));
let labelStyle='display:none';
if(box&&labelWidth>0){
const x=Math.max(12,Math.min(viewWidth-labelWidth-12,box.left));
const candidates=[{left:x,top:box.top-labelHeight-gap},{left:x,top:box.bottom+gap},{left:box.right+gap,top:box.top},{left:box.left-labelWidth-gap,top:box.top}];
for(const candidate of candidates){const rect={...candidate,right:candidate.left+labelWidth,bottom:candidate.top+labelHeight};
if(rect.left<8||rect.right>viewWidth-8||rect.top<Math.max(8,bounds.top)||rect.bottom>Math.min(viewHeight-8,bounds.bottom)||boxes.some(other=>other&&intersects(rect,other))||labels.some(other=>intersects(rect,other)))continue;
labels.push(rect);labelStyle=`left:${Math.round(rect.left)}px;top:${Math.round(rect.top)}px;width:${Math.round(labelWidth)}px;height:${labelHeight}px`;break;
}
}
return {...track,style:screenStyle(box),labelStyle,labelText:text};
});
}
export interface LiveProgress {phase:'camera'|'encoding'|'uploading'|'processing'|'result';received:number;sent:number;accepted:number;returned:number;detected:number;width:number;height:number;revision:string;lastEncodeMs:number;maxEncodeMs:number;totalEncodeMs:number;encoder?:string;encodeAttempts?:number;lastPrepareMs?:number;maxPrepareMs?:number;lastRoundTripMs?:number;maxRoundTripMs?:number;}
export function liveProgressText(progress:LiveProgress){
if(progress.phase==='encoding')return '正在准备画面';
if(!progress.sent)return '尚未发送画面';
if(!progress.accepted&&!progress.returned)return '正在发送画面';
const modeTag=progress.encoder==='vk-webgl-pipelined'?' · GPU直出':'';
return '云端已收 '+Math.max(progress.accepted,progress.returned)+' 帧 · 已返回 '+progress.returned+' 帧'+(progress.returned?' · '+progress.detected+' 个目标':' · 等待检测')+modeTag;
}

function readTrack(raw:any):LiveTrack {
const box:Box=raw.bbox;
if(!Number.isInteger(raw.track_id)||!box||![box.x1,box.y1,box.x2,box.y2].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||box.x1>=box.x2||box.y1>=box.y2) throw new Error('无效的检测框');
const species=raw.species,state=species.state;
if(!['tentative','confirmed'].includes(raw.state)||!['detected','temporarily_lost'].includes(raw.visibility)||!['unknown','candidate','waiting_for_quality','unavailable'].includes(state)) throw new Error('无效的轨迹状态');
const appearance=raw.visibility==='temporarily_lost'?'lost':raw.state;
const candidates=(appearance==='confirmed'||appearance==='lost') && (state==='candidate'||state==='unknown')?trackCandidates(species.candidates):[];
if(state==='candidate' && appearance==='confirmed' && !candidates.length) throw new Error('候选缺失');
let label=raw.recognizable?'已发现鸟，正在等待清晰画面':'鸟体细节不足，可按快门拍照识别';
if(appearance==='lost') label=state==='candidate'&&candidates.length?(candidates[0].scoreType==='mock'?'示例 · ':'候选 · ')+candidates[0].name+'（预测）':'暂时丢失 · 预测位置';
else if(appearance==='tentative') label='正在确认目标';
else if(state==='unknown') label=species.decision?.reason==='ambiguous_candidates'
?'几种鸟外观接近，可展开看候选':'发现鸟形，拍照后可放大查看';
else if(state==='unavailable') label='鸟种模型暂不可用';
else if(state==='candidate') label=(candidates[0].scoreType==='mock'?'示例候选 · ':'候选 · ')+candidates[0].name;
const scope=species.decision?.candidate_scope;
let reviewReason:ReviewReason|undefined;
const decision=species.decision;
if(appearance==='confirmed' && !candidates.some(item=>item.scoreType==='mock')){
if(state==='unavailable')reviewReason='species_backend_disabled';
else if(species.stability==='held'||species.stability==='switch_pending')reviewReason='ambiguous_candidates';
else if(state==='unknown' && decision?.accepted===false){
reviewReason=decision.reason==='below_similarity_threshold'?'below_similarity_threshold':'ambiguous_candidates';
}else if(state==='candidate' && decision?.accepted){
if(Number.isFinite(decision.margin) && decision.min_margin>0 && decision.margin<2*decision.min_margin)reviewReason='ambiguous_candidates';
else if(Number.isFinite(decision.top_similarity) && Number.isFinite(decision.min_similarity) && decision.top_similarity<decision.min_similarity+.02)reviewReason='below_similarity_threshold';
}else if(state==='waiting_for_quality' && Number(raw.hits)>=4 && Number(raw.short_side_px)>=16 && Number(raw.detection_score)>=.35){
reviewReason='below_similarity_threshold';
}
}
return {id:raw.track_id,appearanceRevision:Number.isSafeInteger(raw.appearance_revision)?raw.appearance_revision:undefined,box,style:'',appearance,label,state,candidates,reviewReason,model:species.model||'',
scope:scope==='local_seasonal'?'当地时节':scope==='country'?'国家范围':scope==='global'?'全球范围':'',catalogVersion:species.decision?.catalog_version||''};
}

export function frozenResult(frame:LiveFrame):RecognitionResult {
const subjects=frame.tracks.filter(track=>track.appearance!=='lost').map(track=>({rank:track.id,box:track.box,
state:track.appearance==='confirmed'&&track.state==='candidate'?'candidate' as const:'unknown' as const,
reason:track.candidates[0]?.scoreType==='dongniao_confidence'?'dongniao_review':track.state,candidates:track.candidates}));
const first=subjects.find(subject=>subject.state==='candidate');
const model=frame.tracks.find(track=>track.model);
const reviewed=subjects.some(subject=>subject.reason==='dongniao_review');
return {analysisId:frame.id,kind:'photo',state:first?'candidate':'unknown',reason:'live_frame',subjects,
candidates:first?.candidates||[],frameContext:frame.context,model:{name:reviewed?'实时检测 + 懂鸟':model?.model||'实时检测',backend:'live',revision:frame.revision,catalogVersion:model?.catalogVersion},
example:subjects.some(subject=>subject.candidates.some(candidate=>candidate.scoreType==='mock'))};
}

export async function liveLocation():Promise<Record<string,number>> {
let timer:ReturnType<typeof setTimeout> | undefined;
let expired = false;
const deadline = new Promise<Record<string,number>>(resolve => {
timer = setTimeout(() => { expired = true; resolve({}); }, 2500);
});
const locate = async ():Promise<Record<string,number>> => {
const settings = await wx.getSetting({});
if (expired || !settings.authSetting['scope.userLocation']) return {};
const {latitude, longitude, accuracy} = await wx.getLocation({type:'wgs84'});
if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return {};
return Number.isFinite(accuracy) && accuracy > 0 && accuracy <= 1000 ? {latitude, longitude} : {};
};
try { return await Promise.race([locate(), deadline]); }
catch { return {}; }
finally { if (timer !== undefined) clearTimeout(timer); }
}

export class LiveVision {
private sampling=new LiveSampling();
private reviews?:LiveReview;
private connection?:VisionConnection;
private path='';
private socket?:WechatMiniprogram.SocketTask;
private listener?:WechatMiniprogram.CameraFrameListener;
private listening=false;
private wake?:()=>void;
private wakeTimer?:ReturnType<typeof setTimeout>;
private upload?:WechatMiniprogram.RequestTask;
private uploadGeneration=0;
private encodeGeneration=0;
private encoding=false;
private pending?:{id:string;capturedAt:string;image:ArrayBuffer};
private timeout?:ReturnType<typeof setTimeout>;
private reconnect?:ReturnType<typeof setTimeout>;
private next=0;
private sequence=0;
private interval=500;
private retries=0;
private delayed=0;
private misses=0;
// One higher-detail VK sample after three misses. Retain normal pacing and a single outstanding frame.
sampleSide(){return this.misses>0&&this.misses%3===0?896:640;}
private stopped=false;
private ready=false;
private revision='';
private progress:LiveProgress={phase:'camera',received:0,sent:0,accepted:0,returned:0,detected:0,width:0,height:0,revision:'',lastEncodeMs:0,maxEncodeMs:0,totalEncodeMs:0,encoder:'',encodeAttempts:0,lastPrepareMs:0,maxPrepareMs:0,lastRoundTripMs:0,maxRoundTripMs:0};
diagnostics(){return {...this.progress};}
setWake(fn?:()=>void){this.wake=fn;}
hasInFlight(){return !!(this.encoding||this.upload||this.pending);}
nextSampleDelay(now=Date.now()){
if(this.stopped||!this.ready||this.pending||this.upload||this.encoding)return Infinity;
return Math.max(0,this.next-now,this.sampling.nextDelay(now,this.mode(),this.interval));
}
private scheduleWake(){
if(this.stopped)return;if(this.wakeTimer){clearTimeout(this.wakeTimer);this.wakeTimer=undefined;}
const delay=this.nextSampleDelay(Date.now());
if(!Number.isFinite(delay))return;
const trigger=()=>{if(this.stopped)return;if(this.externallyFed)this.wake?.();else if(this.listener&&!this.listening){this.listening=true;const listener=this.listener;nativeEffect(fail=>listener.start({success:()=>{},fail}),'live-frame-resume',()=>{this.listening=false;});}};
if(delay<=10)trigger();else this.wakeTimer=setTimeout(()=>{this.wakeTimer=undefined;trigger();},Math.ceil(delay)+15);
}
private pauseStandalone(){
if(this.externallyFed||!this.listener||!this.listening)return;
this.listening=false;try{this.listener.stop({success:()=>{},fail:()=>{}});}catch{}
}
private report(phase:LiveProgress['phase']){this.progress.phase=phase;this.progress.revision=this.revision;this.progressChanged(this.diagnostics());}
constructor(private camera:WechatMiniprogram.CameraContext,private canvas:WechatMiniprogram.Canvas,
private mode:()=>string,private status:(message:string,keepLastFrame?:boolean)=>void,private result:(frame:LiveFrame,refresh?:boolean)=>void,
private failed:(message:string)=>void,private externallyFed=false,private progressChanged:(progress:LiveProgress)=>void=()=>{}) {}

async start(){
try {
warmCameraEncoder();
this.connection=await connectVision();
if(this.stopped)return;
const connection=this.connection;
if(connection.origin.startsWith('https://')){
this.reviews=new LiveReview((image,reason)=>startRecognition(photoTransport(connection,image,{live_review_reason:reason}),
{kind:'photo',filePath:'memory://live-frame',reference:'live-frame'}),this.result);
}
const location=await liveLocation();
if(this.stopped)return;
const session=await sessionRequest(this.connection,sessions,'POST',{observation_mode:'live',...location});
if(typeof session?.session_id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(session.session_id)) throw new Error('视觉会话响应无效。');
this.path=sessions+'/'+session.session_id;
if(this.stopped){this.release();return;}
if(session.websocket_path!==this.path+'/events')throw new Error('视觉事件地址无效。');
this.interval=Math.max(200,Number(session.recommended_frame_interval_ms)||500);
this.listen();
}catch(err){this.fail(err instanceof Error?err.message:'实时识别启动失败。');}
}
private fail(message:string){if(!this.stopped){this.stop();this.failed(message);}}
private listen(){
if(this.stopped||!this.connection)return;
const connection=this.connection;
nativeEffect(fail=>{this.socket=wx.connectSocket({url:connection.origin.replace(/^http/,'ws')+this.path+'/events',header:connection.header,success:()=>{},fail});return this.socket;},'live-connect',()=>this.fail('实时连接未建立，可拍照后分析。'));
const socket=this.socket;if(!socket||this.stopped)return;
const disconnected=()=>{
if(this.stopped||this.socket!==socket)return;
this.socket=undefined;this.ready=false;this.clearFrame();this.cancelUpload();this.reviews?.clear();nativeEffect(fail=>socket.close({success:()=>{},fail}),'live-reconnect-close');
if(++this.retries>3){this.fail('实时连接已断开，可重新开启。');return;}
this.status('连接中断，正在恢复取景识别');
this.reconnect=setTimeout(()=>this.listen(),500*this.retries);
};
this.timeout=setTimeout(disconnected,12000);
socket.onError(disconnected);socket.onClose(disconnected);
socket.onMessage(event=>{
if(this.stopped||this.socket!==socket)return;
try {
if(typeof event.data!=='string'||event.data.length>1024*1024)throw new Error();
const msg=JSON.parse(event.data);
if(sessions+'/'+msg.session_id!==this.path)return;
if(msg.type==='vision.session.started'){
this.clearFrame();this.sampling=new LiveSampling();this.misses=0;this.ready=true;this.revision=msg.details?.model_revision||'';this.report('camera');
this.status(msg.details?.latitude==null?'正在寻找鸟类 · 未提供定位，候选范围较广':'正在寻找鸟类');
this.timeout=setTimeout(()=>this.fail('未收到相机画面，可拍照后分析。'),12000);
if(!this.externallyFed&&!this.listener){this.listener=this.camera.onCameraFrame(frame=>this.frame(frame));this.listening=true;const listener=this.listener;nativeEffect(fail=>listener.start({success:()=>{},fail}),'live-frame-start',()=>this.fail('无法读取相机帧，可拍照后分析。'));}
else this.scheduleWake();
}else if(msg.type==='vision.session.closed') this.fail('视觉会话已结束，可重新开启。');
else if(this.pending && msg.frame_id===this.pending.id){
const pending=this.pending;this.clearFrame();
if(msg.type==='vision.frame.dropped'){this.cancelUpload();this.status('已跳过过期帧，等待新画面',true);this.scheduleWake();return;}
if(msg.type==='vision.frame.error'){this.fail('云端处理此帧失败，可重新开启。');return;}
if(msg.type!=='vision.frame.result'||!Array.isArray(msg.tracks)||msg.tracks.length>1000||![msg.image_width,msg.image_height].every(n=>Number.isSafeInteger(n)&&n>0&&n<=16384))throw new Error();
this.cancelUpload();this.retries=0;this.delayed=0;this.progress.lastRoundTripMs=Math.max(0,Date.now()-Date.parse(pending.capturedAt));this.progress.maxRoundTripMs=Math.max(this.progress.maxRoundTripMs||0,this.progress.lastRoundTripMs);
const context=msg.observation_context;
const tracks=msg.tracks.map(readTrack);this.sampling.roundTrip(this.progress.lastRoundTripMs!);this.sampling.feedback(tracks);this.progress.returned++;this.progress.detected=tracks.filter((track:LiveTrack)=>track.appearance!=='lost').length;this.misses=this.progress.detected?0:this.misses+1;this.report('result');this.scheduleWake();
const frame={...pending,width:msg.image_width,height:msg.image_height,tracks,revision:this.revision,
context:{sessionId:msg.session_id,capturedAt:pending.capturedAt,latitude:context?.latitude??null,longitude:context?.longitude??null,regionCode:context?.region_code??null}};
if(this.reviews)this.reviews.receive(frame);else this.result(frame);
}
}catch{this.fail('实时结果无法读取，可重新开启或拍照复核。');}
});
}
acceptFrame(frame:WechatMiniprogram.OnCameraFrameCallbackResult){return this.frame(frame);}
canAcceptEncoded(now=Date.now()){
return !this.stopped&&this.ready&&!!this.connection&&!this.pending&&!this.upload&&!this.encoding&&now>=this.next&&this.sampling.nextDelay(now,this.mode(),this.interval)===0;
}
acceptEncoded(encoded:EncodedCameraFrame,motionSig?:number[]):boolean{
const now=Date.now();
if(!this.canAcceptEncoded(now))return false;
this.progress.received++;
this.sampling.recordSignature(now,this.mode(),motionSig);
this.next=now+Math.max(this.interval,250);
if(this.timeout)clearTimeout(this.timeout);
const run=++this.encodeGeneration;
this.progress.encodeAttempts=(this.progress.encodeAttempts||0)+1;
return !!this.dispatchEncoded(encoded,now,run);
}
photoFeedback(maxAge:number){return this.reviews?.photoFeedback(maxAge);}
pendingPhotoReview(){return this.reviews?.pendingPhotoReview();}
private dispatchEncoded(encoded:EncodedCameraFrame,captured:number,run:number):EncodedCameraFrame|undefined{
if(this.stopped||!this.ready||!this.connection||run!==this.encodeGeneration)return;
this.encoding=false;
const connection=this.connection,path=this.path,{image,width,height}=encoded,elapsed=encoded.encodeMs??Math.max(0,Date.now()-captured);
this.progress.lastEncodeMs=elapsed;this.progress.maxEncodeMs=Math.max(this.progress.maxEncodeMs,elapsed);this.progress.totalEncodeMs+=elapsed;this.progress.encoder=encoded.encoder||(encoded.native?'native-async':'sync-fallback');this.progress.lastPrepareMs=encoded.prepareMs??elapsed;this.progress.maxPrepareMs=Math.max(this.progress.maxPrepareMs||0,this.progress.lastPrepareMs);
try{
const id='frame-'+(++this.sequence),capturedAt=new Date(captured).toISOString();
if(this.sampling.sceneChanged()){
  this.reviews?.clear();
  this.misses=0;this.status('画面已变化，正在重新识别');
}
this.pending={id,capturedAt,image};this.progress.width=width;this.progress.height=height;this.progress.sent++;this.report('uploading');
// A missing event must not hold the only frame slot for most of quick mode.
this.timeout=setTimeout(()=>{
  if(this.stopped||this.pending?.id!==id)return;
  this.clearFrame();this.cancelUpload();this.reviews?.clear();
  if(++this.delayed>2){this.fail('等待识别结果超时，请重新开启。');return;}
  this.status('上一帧超时，正在重新取景');
  this.scheduleWake();
},8000);
const generation=++this.uploadGeneration;let settled=false;
const upload=sendImage(connection,path+'/frames','frame',image,{frame_id:id,captured_at:capturedAt,capture_time_precision:'exact'},res=>{
if(this.stopped||generation!==this.uploadGeneration)return;
settled=true;this.upload=undefined;
if(res.statusCode===202){
this.progress.accepted++;if(this.pending?.id===id)this.report('processing');
this.next=Math.max(this.next,Date.now()+this.interval+80);
}else if(res.statusCode===429){
const error=recognitionFailure(res);
this.clearFrame();
this.next=Date.now()+Math.max(this.interval+80,(error.retryAfterSeconds??1)*1000);
this.status('实时服务繁忙，仍可按快门拍照',true);this.scheduleWake();
}else this.fail(recognitionFailure(res).message);
},()=>{if(this.stopped||generation!==this.uploadGeneration)return;settled=true;this.upload=undefined;if(this.ready)this.fail('画面上传失败，请检查网络后重新开启。');});
if(!settled&&!this.stopped&&generation===this.uploadGeneration)this.upload=upload;
return encoded;
}catch{this.fail('此设备无法编码取景画面，可重新开启或拍照分析。');return undefined;}
}
private frame(frame:WechatMiniprogram.OnCameraFrameCallbackResult):EncodedCameraFrame|Promise<EncodedCameraFrame|undefined>|undefined{
if(this.stopped||!this.ready||!this.connection)return;
this.progress.received++;
if(!Number.isSafeInteger(frame.width)||!Number.isSafeInteger(frame.height)||frame.width<2||frame.height<2||frame.width*frame.height>8*1024*1024||frame.data.byteLength!==frame.width*frame.height*4){this.fail('相机画面数据不完整，请重启取景或拍原图识别。');return;}
if(this.pending||this.upload||this.encoding||cameraEncoding(this.canvas)||Date.now()<this.next)return;
if(!this.sampling.allow(Date.now(),this.mode(),this.interval,frame.data,frame.width,frame.height))return;
this.next=Date.now()+Math.max(this.interval,250);
if(this.timeout)clearTimeout(this.timeout);
const captured=Date.now(),run=++this.encodeGeneration;this.encoding=true;this.progress.encodeAttempts=(this.progress.encodeAttempts||0)+1;
const current=()=>!this.stopped&&this.ready&&run===this.encodeGeneration;
const failed=()=>{if(current()){this.encoding=false;this.fail('此设备无法编码取景画面，可重新开启或拍照分析。');}};
const send=(encoded:EncodedCameraFrame)=>this.dispatchEncoded(encoded,captured,run);
this.pauseStandalone();
try{const quality=Math.max(frame.width,frame.height)>720?.85:.90,encoded=encodeCameraFrame(this.canvas,frame,quality,960,current);if(!encoded){this.encoding=false;this.scheduleWake();return;}if(encoded instanceof Promise){this.report('encoding');return encoded.then(send,err=>{if(current()&&err instanceof Error&&(err.message==='worker-killed'||err.message==='worker-reset')){this.encoding=false;this.scheduleWake();return undefined;}failed();return undefined;});}return send(encoded);}catch{failed();}
}
private clearFrame(){this.pending=undefined;if(this.timeout)clearTimeout(this.timeout);}
private cancelUpload(){
this.encodeGeneration++;this.encoding=false;this.uploadGeneration++;const upload=this.upload;this.upload=undefined;
if(upload)nativeEffect(()=>upload.abort(),'live-upload-abort');
}
private release(){if(this.connection&&this.path){void sessionRequest(this.connection,this.path,'DELETE').catch(()=>{});this.path='';}}
stop(){
if(!this.stopped&&(this.progress.sent||this.progress.encodeAttempts))try{const p=this.progress;wx.setStorageSync?.('bird-assistant.live-diagnostic.v1',{at:new Date().toISOString(),received:p.received,sent:p.sent,accepted:p.accepted,returned:p.returned,width:p.width,height:p.height,lastEncodeMs:p.lastEncodeMs,maxEncodeMs:p.maxEncodeMs,totalEncodeMs:p.totalEncodeMs,encoder:p.encoder,encodeAttempts:p.encodeAttempts,lastPrepareMs:p.lastPrepareMs,maxPrepareMs:p.maxPrepareMs,lastRoundTripMs:p.lastRoundTripMs,maxRoundTripMs:p.maxRoundTripMs});}catch{/* Diagnostics cannot prevent camera release. */}
this.stopped=true;this.ready=false;this.clearFrame();this.reviews?.clear();if(this.reconnect)clearTimeout(this.reconnect);if(this.wakeTimer)clearTimeout(this.wakeTimer);this.wakeTimer=undefined;
const listener=this.listener,socket=this.socket;this.listener=undefined;this.listening=false;this.socket=undefined;this.cancelUpload();
if(listener)nativeEffect(fail=>listener.stop({success:()=>{},fail}),'live-frame-stop');
if(socket)nativeEffect(fail=>socket.close({success:()=>{},fail}),'live-socket-close');this.release();
}
}
