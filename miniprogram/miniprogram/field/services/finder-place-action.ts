import {api,sessionRevision} from '../../services/community';
import {showAppModal} from '../../services/app-dialogs';
import {nativeOperation} from '../../services/native-deadline';
import {FinderAdvice,finderPoint,finderUrl} from '../../services/finder-evidence';
import {finderDistance} from './finder-areas';
type Host={data:any;setData(value:any):void;project():void;focusAdvice?(id:string):void};
export function finderPlaceConfirmation(name:string,source?:{title:string;areaLabel:string}){return source?{title:'核对地点匹配',content:name+'\n匹配为：'+source.title+'\n'+source.areaLabel+'\n与引用地点一致后再采用；这是地名定位，不是鸟的出现位置。',confirmText:'采用地点'}:{title:'为来源地名选择地图点',content:name+'\n请在系统地图中核对城市与地点。所选位置只用于找鸟计划，不证明来源或当天鸟况。',confirmText:'去地图选点'};}
/** A selected name may be located; neither provider confidence nor a manual pin verifies bird presence. */
export async function locateFinderAdvice(host:Host,place:FinderAdvice,manual=false){
 if(host.data.locatingId||!host.data._active||!host.data.advice.some((p:FinderAdvice)=>p.id===place.id))return;
 const sequence=host.data._adviceSequence,revision=sessionRevision(),token=(host.data._locationSequence||0)+1,origin={...host.data.origin},radius=host.data.radius;
 host.data._locationSequence=token;const current=()=>host.data._active&&sequence===host.data._adviceSequence&&token===host.data._locationSequence&&revision===sessionRevision()&&host.data.advice.some((p:FinderAdvice)=>p.id===place.id);
 host.setData({locatingId:place.id,locationNotice:'',locationNoticeId:place.id});
 try{
  let point:any,source:any,mappingLabel:string;
  if(manual||!host.data.placeLookupConfigured){
   const reply=await showAppModal(finderPlaceConfirmation(place.name));if(!reply.confirm||!current())return;
   point=await nativeOperation<WechatMiniprogram.ChooseLocationSuccessCallbackResult>((success,fail)=>wx.chooseLocation({...origin,success,fail}),'地图选点未完成，原线索仍保留。','finder-manual-place');if(!current())return;
   source={provider:'手动选点',url:'',retrievedAt:new Date().toISOString(),title:String(point.name||place.name).slice(0,120),areaLabel:String(point.address||'').slice(0,120)};mappingLabel='手动选择的地点 · 非鸟种出现证明';
  }else{
   const result=await api('/api/v1/map/find-birds-place','POST',{version:1,name:place.name,...origin,radius,speciesIds:host.data.birds.filter((b:any)=>!host.data.only||b.id===host.data.only).map((b:any)=>b.id)});if(!current())return;
   if(result?.version!==1||result.queryName!==place.name||result.available!==true){const why=result?.code==='FINDER_PLACE_OUTSIDE'?'匹配位置超出所选半径':result?.code==='FINDER_PLACE_AMBIGUOUS'?'地名存在歧义，未采用坐标':'地名暂未匹配';throw Error(why+'；可使用「手动选点」，原线索仍保留。');}
   if(!finderPoint({latitude:result.latitude,longitude:result.longitude})||result.pointSource!=='geocoded'||result.spatialMeaning!=='name-location-not-bird-presence'||typeof result.title!=='string'||result.title.length>120||typeof result.areaLabel!=='string'||result.areaLabel.length>400||!finderUrl(result.source?.url)||result.source?.provider!=='腾讯位置服务'||!Number.isFinite(Date.parse(result.source?.retrievedAt)))throw Error('地点匹配结果暂不能核验，未采用坐标。');
   point=result;source={provider:result.source.provider,url:result.source.url,retrievedAt:result.source.retrievedAt,title:result.title,areaLabel:result.areaLabel};
   if(finderDistance(origin,point)>radius)throw Error('匹配位置超出本次半径，未采用坐标。');
   const reply=await showAppModal(finderPlaceConfirmation(place.name,source));if(!reply.confirm||!current())return;
   mappingLabel='腾讯地名匹配 · '+source.title+' · 非鸟种出现证明';
  }
  if(!current())return;if(!finderPoint(point)||finderDistance(origin,point)>radius)throw Error('所选地点无效或超出本次半径，原线索仍保留。');
  const updated:FinderAdvice={...place,latitude:point.latitude,longitude:point.longitude,mapped:true,pointSource:source.provider==='手动选点'?'manual':'geocoded',locationSource:source,mappingLabel};
  host.setData({advice:host.data.advice.map((p:FinderAdvice)=>p.id===place.id?updated:p),selected:place.id,locationNotice:'已采用地点；原有检索来源与不确定性保留。',locationNoticeId:place.id});host.project();host.focusAdvice?.(place.id);
 }catch(error){if(current()&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||'')))host.setData({locationNotice:error instanceof Error?error.message:'地点暂未匹配，原线索仍保留。',locationNoticeId:place.id});}
 finally{if(token===host.data._locationSequence)host.setData({locatingId:''});}
}
