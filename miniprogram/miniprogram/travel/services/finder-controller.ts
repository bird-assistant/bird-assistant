import {pickMapPoint} from '../../services/manual-place';
import {finderAnswer,finderKnowledge} from './finder-evidence-view';
import {api,sessionRevision} from '../../services/community';
import {navigate} from '../../services/navigation';
import {savePlace} from '../../services/saved-places';
import {finderDates,finderDate,finderPoint,finderUrl,putFinderIntent,FinderAdvice} from './finder-evidence';
import {showAppModal} from '../../services/app-dialogs';
import {finderDistance} from './finder-areas';
import {locateFinderAdvice} from './finder-place-action';
type Host={data:any;setData(value:any):void;project():void;triggerEvent(name:string,value?:any):void;focusAdvice?(id:string):void};
function targets(host:Host){return host.data.birds.filter((b:any)=>!host.data.only||b.id===host.data.only);}
function body(host:Host){return {version:1,...host.data.origin,date:host.data.date,startHour:Number(host.data.time.slice(0,2)),startMinute:Number(host.data.time.slice(3,5))||0,radius:host.data.radius,speciesIds:targets(host).map((b:any)=>b.id)};}
function current(host:Host,seq:number,revision:number,field='_adviceSequence'){return host.data._active&&seq===host.data[field]&&revision===sessionRevision();}
export function refreshFinderDates(host:Host,refreshClock=false){const dates=finderDates(),automatic=refreshClock&&!host.data.scheduleManual&&!host.data.adviceBusy&&!host.data.advice?.length;host.setData({...dates,...(!finderDate(host.data.date)?{date:dates.today}:{}),...(automatic?{date:dates.today,time:new Date(Date.now()+8*3600000).toISOString().slice(11,16)}:{})});}
export async function loadFinderContext(host:Host){
 const seq=++host.data._contextSequence,revision=sessionRevision(),birds=targets(host);
 const active=()=>current(host,seq,revision,'_contextSequence');
 host.setData({knowledge:null,contextNotice:'',contextBusy:!!birds.length});
 if(!birds.length)return;
 try{
  const result=await api('/api/v1/map/find-birds-context','POST',body(host));
  if(!active())return;
  try{host.setData({knowledge:finderKnowledge(result,birds)});}
  catch{host.setData({contextNotice:'生境资料格式有误，公开记录仍可查看。'});}
 }catch(error){
  if(!active())return;
  const status=(error as {statusCode?:number})?.statusCode;
  host.setData({contextNotice:status===404?'当前服务未提供生境与各月记录。':
   status===401||status===403?'当前账号无法读取生境资料。':status===429?'生境查询较频繁，请稍后重试。':'生境与各月记录暂未取得，可重试。'});
 }finally{if(active())host.setData({contextBusy:false});}
}
export async function askFinder(host:Host,failure:(error:unknown)=>string){if(!host.data.birds.length||host.data.adviceBusy)return;refreshFinderDates(host);const seq=++host.data._adviceSequence,revision=sessionRevision(),birds=targets(host),request={...body(host),sourceWindow:host.data.sourceWindow==='recent30'?'recent30':'all'},forceRefresh=host.data.advice.length>0;host.setData({adviceBusy:true,tripAlternative:false,adviceNotice:'',advice:[],adviceSources:[],adviceSummary:'',weatherLabel:'',weatherDetails:null,generatedLabel:'',sourceWindowLabel:'',locatingId:'',locationNotice:''});host.project();let stage='服务检查';try{const capability=await api('/api/v1/map/find-birds-capabilities');if(!current(host,seq,revision))return;if(capability.version!==1||typeof capability.configured!=='boolean')throw Object.assign(Error('invalid capabilities'),{code:'FINDER_CAPABILITY'});if(!capability.configured)throw Object.assign(Error('not configured'),{code:'NOT_CONFIGURED'});if(request.sourceWindow==='recent30'&&capability.sourceFreshness!==1)throw Object.assign(Error('recent search unsupported'),{code:'FINDER_FRESHNESS'});host.setData({placeLookupConfigured:capability.placeLookupConfigured===true});const {sourceWindow,...legacyRequest}=request;stage='网页检索';const result=await api('/api/v1/map/find-birds','POST',{...legacyRequest,...(request.sourceWindow==='recent30'?{sourceWindow:request.sourceWindow}:{}),...(capability.shortResultCache===1?{forceRefresh}:{})});if(!current(host,seq,revision))return;stage='线索核验';try{host.setData(finderAnswer(result,birds,request));}catch{throw {code:'FINDER_OUTPUT'};}host.project();}catch(error){if(current(host,seq,revision)){
 const problem=error as {statusCode?:number;code?:string};
 const tripAlternative=problem?.code!=='FINDER_PROTECTED'&&(problem?.statusCode===404||problem?.code==='NOT_CONFIGURED');
 host.setData({adviceNotice:tripAlternative?(problem?.statusCode===404?'找鸟服务未上线，可先按公开记录规划。':'检索尚未配置，可先按公开记录规划。'):stage+' · '+failure(error),tripAlternative});
};}finally{if(host.data._active&&seq===host.data._adviceSequence)host.setData({adviceBusy:false});}}
export function cancelFinder(host:Host){host.data._adviceSequence++;host.setData({adviceBusy:false,adviceNotice:'已停止等待；未完成的查询结果不会显示。'});}
// Carry conditions only. A missing web search has no verified place, pin or citation.
function offerTrip(host:Host){
 const state=host.data;
 if(!state._active||state.adviceBusy||!state.tripAlternative||!state.adviceNotice)return;
 const birds=targets(host).map(({id,name}: {id:string;name:string})=>({id,name}));
 try{
  const token=putFinderIntent({origin:{latitude:state.origin.latitude,longitude:state.origin.longitude},
   originLabel:state.originLabel,birds,date:state.date,time:state.time,hour:Number(state.time.slice(0,2)),
   radius:state.radius},sessionRevision());
  navigate({url:'/travel/trip/index?finder='+token});
 }catch{host.setData({adviceNotice:'请检查找鸟日期、时刻和鸟种，再带入出行顾问。'});}
}
export async function finderAction(host:Host,event:{detail:{action:string;id?:string;url?:string}}){const {action,id,url}=event.detail;if(action==='plan-only')return offerTrip(host);if(action==='cancel-location'){host.data._locationSequence=(host.data._locationSequence||0)+1;host.setData({locatingId:'',locationNotice:'已取消。'});return;}if(action==='highlight'){if(host.data.advice.some((p:FinderAdvice)=>p.id===id)){host.setData({selected:id});host.project();}return;}if(action==='context'){refreshFinderDates(host);void loadFinderContext(host);return;}if(action==='cancel'){cancelFinder(host);return;}if(action==='source'){if(finderUrl(url))wx.setClipboardData({data:url});return;}const place:FinderAdvice|undefined=host.data.advice.find((p:FinderAdvice)=>p.id===id);if(!place||!host.data._active)return;if(action==='locate'||action==='manual'){await locateFinderAdvice(host,place,action==='manual');return;}if(action==='map'){if(finderPoint(place)){if(host.focusAdvice)host.focusAdvice(place.id);else{host.setData({selected:place.id});host.triggerEvent('focus',place);}}return;}if(action==='copy'){wx.setClipboardData({data:place.name});return;}const revision=sessionRevision(),sequence=host.data._adviceSequence;if(action==='save'){try{let point=place,name=place.name,address='AI候选地点 · 请核对来源与通行情况';if(!finderPoint(place)){const choice=await showAppModal({title:'为地名选择地图点',content:'这条线索没有已核验坐标。下一步由你在地图选择地点，不会自动把地名当作鸟的出现位置。',confirmText:'去选点'});if(!choice.confirm||!current(host,sequence,revision))return;const selected=await pickMapPoint({latitude:host.data.origin.latitude,longitude:host.data.origin.longitude});if(!current(host,sequence,revision))return;point={...place,latitude:selected.latitude,longitude:selected.longitude};name=selected.name||place.name;address='手动选点 · '+(selected.address||'');}if(!current(host,sequence,revision)||!finderPoint(point))return;if(finderDistance(host.data.origin,point)>host.data.radius)throw Error('所选地点超出本次半径，未加入收藏。');savePlace({name,address,latitude:point.latitude,longitude:point.longitude});wx.showToast({title:'已存到「我的·收藏地点」',icon:'none'});}catch(error){if(host.data._active&&revision===sessionRevision()&&!String((error as any)?.errMsg||'').includes('cancel'))host.setData({adviceNotice:error instanceof Error?error.message:'地点未保存，可重试。'});}return;}if(action==='trip'){try{refreshFinderDates(host);const token=putFinderIntent({origin:{...host.data.origin},originLabel:host.data.originLabel,place,birds:targets(host),date:host.data.date,time:host.data.time,hour:Number(host.data.time.slice(0,2)),radius:host.data.radius},revision);navigate({url:'/travel/trip/index?finder='+token});}catch(error){host.setData({adviceNotice:error instanceof Error?error.message:'出行条件未传入，请重试。'});}}}
