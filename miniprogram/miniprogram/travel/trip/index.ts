import {keepTripSession,takeTripSession,clearTripSession} from '../services/trip-session';
import {takeFinderIntent,FinderAdvice} from '../services/finder-evidence';
import {lookupPlaceLabel,coarseSelection} from '../services/place-label';
import {fuzzyLocation} from '../../services/native-deadline';
import {showAppModal} from '../../services/app-dialogs';
import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {departurePoint,departureAccuracy} from '../services/departure-origin';
import {nearbyWatch,nearbyEvidence,departureScene,WatchBird} from '../services/nearby-watch';
import {departureRegionLabel,chosenPlace} from '../services/region-label';
import {readMapView} from '../../services/map-view';
import {navigate,scrollPage} from '../../services/navigation';
import {api,hub,key,openMap,sessionRevision,sessionState} from '../../services/community';
import {beijingDate,beijingDateTime} from '../../services/observation-context';
import {presentTrip,TripPlan as Plan} from '../services/trip-plan';
import {readTripHistory,saveTripHistory,removeTripHistory,tripHistoryOwner,TripConversation,TripConditions} from '../services/trip-history';
import {adviceParagraphs,adviceSections,adviceHeading} from '../services/trip-advice';

type Tap = WechatMiniprogram.TouchEvent;
type Input = WechatMiniprogram.CustomEvent<{value:string}>;
type Point = {latitude:number;longitude:number;accuracy?:number};
function safeLabel(value:string){try{return decodeURIComponent(value).slice(0,320);}catch{return value.slice(0,320);}}
const day = 86400000;
const ranges = [10,30,50,80];
const times = Array.from({length:24},(_,hour)=>String(hour).padStart(2,'0')+':00');

function finderPrompt(place:FinderAdvice|null,selected:WatchBird[],time:string){
 const target=selected.map(b=>b.name).join('、')||'所有鸟种';
 const where=place?'想去'+place.name+'观察':'请按公开记录比较附近的公园，目标为';
 return (time+' 出发，'+where+target+'。请核对季节、生境和通行情况，说明证据与未知项。').slice(0,240);
}
function targetFields(watchBirds:WatchBird[]){
  watchBirds=watchBirds.map(bird=>({...bird}));
  return {watchBirds,species:watchBirds.length===1?watchBirds[0].id:'',speciesLabel:watchBirds.map(bird=>bird.name).join('、')||'所有鸟种'};
}

Page({
  data:{...themeData(),progress:'',elapsed:0,planningElapsed:0,targetSource:'本次咨询',placeArea:'',placeSource:'',placeLookupNotice:'',placeLookupBusy:false,requestedPlace:null as FinderAdvice|null,conditionsOpen:false,scene:'dawn',nearbyOpen:false,watchBirds:[] as WatchBird[],evidenceRows:[] as Array<{id:string;name:string;places:any[];expanded?:boolean;error:string;limited:boolean}>,evidenceBusy:false,evidenceError:'',regionLabel:'',filterMaxBody:270,filterOpen:false,filterField:'',filterOptions:[] as string[],filterSelected:0,filterTitle:'',calendarOpen:false,answerExpanded:false,tripExpanded:{} as Record<string,boolean>,accountChecking:false,showHistory:false,historyLoading:false,historyRows:[] as {id:string;question:string;place:string;updated:string;date:string;conditions:string;excerpt:string;turns:number}[],historyNotice:'',historySaved:'',point:null as Point|null,locationAccuracy:null as number|null,place:'还未选择起点',today:'',lastDay:'',date:'',hour:7,times,
    finderDraft:false,finderTime:'',hours:2,durations:[1,2,3,4],radius:30,ranges,species:'',speciesLabel:'所有鸟种',question:'',
    resultHeading:adviceHeading(undefined),sections:[] as {title:string;lines:string[]}[],paragraphs:[] as string[],sourcesOpen:false,detailOpen:false,historyOpen:false,exchanges:[] as {turn:string;question:string;answer:string}[],answer:null as Plan|null,asked:'',busy:false,error:'',windowLabel:''},
  _evidenceSequence:0,_owner:'',_accountVersion:0,_version:0,_conversation:null as TripConversation|null,
  _pendingId:'',_pendingBody:'',_finderRevision:-1,_requestTimer:0 as ReturnType<typeof setInterval>|0,_sessionRevision:-1,_parkForMap:false,_discardThrough:0,
  onLoad(options:Record<string,string|undefined>){bindTheme(this,true);this._sessionRevision=sessionRevision();
    const saved=!options.history&&!options.finder&&!options.fresh?takeTripSession<{data:Record<string,unknown>;owner:string;conversation:TripConversation|null;pendingId:string;pendingBody:string;finderRevision:number}>():null;
    if(saved){this._owner=saved.owner;this._conversation=saved.conversation;this._pendingId=saved.pendingId;this._pendingBody=saved.pendingBody;this._finderRevision=saved.finderRevision;this.setData({...saved.data,busy:false,progress:'',filterOpen:false,calendarOpen:false,accountChecking:!!saved.owner});return;}
    if(Object.keys(options).length)clearTripSession();
    if(options.history==='1'){this.setData({showHistory:true});wx.setNavigationBarTitle?.({title:'观鸟咨询记录'});void this.loadHistory();return;}
    const now=Date.now(),instant=new Date(now).toISOString(),today=beijingDate(instant);
    const nextHour=Number(beijingDateTime(instant).slice(11,13))+1;
    const latitude=Number(options.lat),longitude=Number(options.lon);
    const point=departurePoint({latitude,longitude});
    let selected=nearbyWatch();
    if(options.species){
      const bird={id:options.species,name:safeLabel(options.label||options.species)};
      selected=[bird];
    }
    this.setData({point,locationAccuracy:null,place:point?(options.place?safeLabel(options.place):'当前地图中心'):'还未选择起点',regionLabel:departureRegionLabel(point,options.place?safeLabel(options.place):''),today,lastDay:beijingDate(new Date(now+6*day).toISOString()),
      date:nextHour>17?beijingDate(new Date(now+day).toISOString()):today,hour:nextHour>17?7:Math.max(6,nextHour),
      ...targetFields(selected),targetSource:options.species?'从鸟种入口带入':selected.length?'从找鸟复制 · 本次可单独修改':'本次咨询',scene:departureScene(nextHour>17?7:Math.max(6,nextHour)),nearbyOpen:options.nearby==='1'});
    const intent=takeFinderIntent(options.finder,sessionRevision());this._finderRevision=intent?sessionRevision():-1;this.setData({requestedPlace:intent?.place||null,finderTime:'',finderDraft:false});
    if(intent){
      const time=intent.time&&/^([01]\d|2[0-3]):[0-5]\d$/.test(intent.time)&&Number(intent.time.slice(0,2))===intent.hour?intent.time:times[intent.hour];
      this.setData({finderTime:time,finderDraft:true,point:intent.origin,place:intent.originLabel,regionLabel:departureRegionLabel(intent.origin,intent.originLabel),date:intent.date,hour:intent.hour,radius:intent.radius,...targetFields(intent.birds),targetSource:'从找鸟带入 · 本次可单独修改',scene:departureScene(intent.hour),question:finderPrompt(intent.place||null,intent.birds,time)});}else if(options.finder)this.setData({error:'找鸟条件已过期或账号已切换，请返回重新带入。'});
    if(this.data.nearbyOpen)void this.loadNearby();
  },
  _geoSequence:0,_geoActive:false,
  async refreshPlaceLabel(event?:WechatMiniprogram.TouchEvent){const point=this.data.point;if(!point||!this._geoActive)return;const token=++this._geoSequence,revision=sessionRevision();this.setData({placeLookupBusy:true,placeLookupNotice:''});try{const result=await lookupPlaceLabel(point,!!event?.currentTarget);if(!this._geoActive||token!==this._geoSequence||revision!==sessionRevision())return;if(result){this.setData({placeArea:result.label,placeSource:result.source,...(coarseSelection(this.data.place)?{place:result.label,regionLabel:result.label}:{})});}else this.setData({placeLookupNotice:'暂未补全区县，所选地点仍可使用。'});}catch{if(this._geoActive&&token===this._geoSequence&&revision===sessionRevision())this.setData({placeLookupNotice:'区县暂未取得，可继续使用所选地点。'});}finally{if(token===this._geoSequence)this.setData({placeLookupBusy:false});}},
  onHide(){if(this.data.busy)this.cancelAsk();this._geoActive=false;this._geoSequence++;this.setData({placeLookupBusy:false});this._evidenceSequence++;this.setData({evidenceBusy:false});this.setData({filterOpen:false,calendarOpen:false});this._version++;this._accountVersion++;this.setData({busy:false,accountChecking:!!this._owner});},
  onShow(){this._geoActive=true;if(this.data.point)void this.refreshPlaceLabel();bindTheme(this,true);if(this._finderRevision>=0&&this._finderRevision!==sessionRevision()){this.clearAccount();return;}if(this._sessionRevision!==sessionRevision()){this.clearAccount();return;}if(this.data.accountChecking)void this.checkAccount();},
  onUnload(){this.stopRequestClock();if(this._parkForMap&&this._sessionRevision===sessionRevision()){this._parkForMap=false;keepTripSession({data:{...this.data,busy:false,progress:'',accountChecking:!!this._owner},owner:this._owner,conversation:this._conversation,pendingId:this._pendingId,pendingBody:this._pendingBody,finderRevision:this._finderRevision});}this._geoActive=false;this._geoSequence++;unbindTheme(this);this._evidenceSequence++;this._version++;this._accountVersion++;},
  clearAccount(){clearTripSession();this.stopRequestClock();this._version++;this._sessionRevision=sessionRevision();this._finderRevision=-1;this.setData({requestedPlace:null,finderDraft:false,finderTime:''});this._geoSequence++;this.setData({placeArea:'',placeSource:'',placeLookupBusy:false,placeLookupNotice:''});this._evidenceSequence++;this.setData({evidenceRows:[],evidenceBusy:false});this._conversation=null;this._owner='';this._pendingId='';this._pendingBody='';this.setData({...targetFields([]),progress:'',targetSource:'本次咨询',answer:null,exchanges:[],historyRows:[],point:null,locationAccuracy:null,place:'还未选择起点',regionLabel:'',asked:'',question:'',historyNotice:'',historySaved:'',accountChecking:false,busy:false,error:'请先登录当前社区账号，再打开咨询记录。'});},
  async checkAccount(){const token=++this._accountVersion,revision=sessionRevision();if(sessionState()==='out'){this.clearAccount();return;}try{const owner=await tripHistoryOwner();if(token!==this._accountVersion||revision!==sessionRevision())return;if(owner!==this._owner)this.clearAccount();else this.setData({accountChecking:false});}catch{if(token===this._accountVersion)this.setData({error:'暂时无法确认当前账号，请重试。'});}},
  back(){wx.navigateBack({fail:()=>wx.switchTab({url:'/pages/home/index'})});},
  heroFailed(){if(this.data.scene!=='dawn')this.setData({scene:'dawn'});},
  toggleNearby(){this.setData({nearbyOpen:!this.data.nearbyOpen});if(this.data.nearbyOpen&&this.data.watchBirds.length)void this.loadNearby();},
  updateTargets(selected:WatchBird[]){
    if(selected.length===this.data.watchBirds.length&&selected.every((bird,index)=>bird.id===this.data.watchBirds[index].id))return;
    this.restart();
    this.setData({...targetFields(selected),...(this.data.finderDraft?{question:finderPrompt(this.data.requestedPlace,selected,this.data.finderTime||times[this.data.hour])}:{})});
    if(this.data.nearbyOpen)void this.loadNearby();
  },
  addWatch(event:WechatMiniprogram.CustomEvent<{id:string;name:string}>){
    const bird=event.detail;if(!bird?.id||!bird.name)return;
    if(this.data.watchBirds.length>=5&&!this.data.watchBirds.some(row=>row.id===bird.id)){wx.showToast({title:'已关注5种，先移除一种再添加',icon:'none'});return;}
    this.setData({nearbyOpen:true});
    if(!bird?.id||!bird.name)return;this.updateTargets(this.data.watchBirds.some(row=>row.id===bird.id)?this.data.watchBirds:[...this.data.watchBirds,bird]);
  },
  removeWatch(event:Tap){this.updateTargets(this.data.watchBirds.filter(bird=>bird.id!==String(event.currentTarget.dataset.id)));},
  compareMap(){const p=this.data.point;navigate({url:'/field/nearby/index'+(p?'?lat='+p.latitude+'&lon='+p.longitude+'&radius='+this.data.radius:'')});},
  toggleNearbyBird(event:Tap){
    const id=String(event.currentTarget.dataset.id);
    const row=this.data.evidenceRows.find(bird=>bird.id===id);
    if(!row||row.places.length<=3)return;
    this.setData({evidenceRows:this.data.evidenceRows.map(bird=>bird===row?{...bird,expanded:!row.expanded}:bird)});
  },
  watchMap(event:Tap){const row=this.data.evidenceRows.find(bird=>bird.id===event.currentTarget.dataset.bird),place=row?.places.find(item=>item.id===event.currentTarget.dataset.id);if(row&&place)this.openTripMap(place.displayLocation,row.id,row.name,1);},
  async loadNearby(){
    const sequence=++this._evidenceSequence,point=this.data.point,radius=this.data.radius,birds=this.data.watchBirds.slice();
    if(!point||!birds.length){this.setData({evidenceRows:[],evidenceBusy:false,evidenceError:point?'添加想看的鸟，最多五种。':'先选择出发区域，再查附近的公开记录。'});return;}
    this.setData({evidenceBusy:true,evidenceError:''});
    const rows=await Promise.all(birds.map(async bird=>{try{const result=await api('/api/v1/species/'+encodeURIComponent(bird.id)+'/places','GET',{latitude:point.latitude,longitude:point.longitude,sort:'distance',limit:50});return {...bird,places:nearbyEvidence(result.items||[],radius),limited:(result.placeCount||0)>50,error:''};}catch(error){return {...bird,places:[],limited:false,error:error instanceof Error?error.message:'暂时未查到记录，请重试。'};}}));
    if(sequence===this._evidenceSequence)this.setData({evidenceRows:rows,evidenceBusy:false});
  },
  newConsultation(){clearTripSession();this.restart();this.setData({question:''});this.onLoad({fresh:'1'});this.setData({showHistory:false});wx.setNavigationBarTitle?.({title:'观鸟出行顾问'});},
  changed(){this.stopRequestClock();this._evidenceSequence++;this.setData({evidenceBusy:false,evidenceRows:[]});this._conversation=null;this._version++;this._pendingBody='';this._pendingId='';this.setData({answer:null,asked:'',exchanges:[],historyOpen:false,error:'',busy:false});},
  restart(){this.changed();this.setData({historyNotice:'',historySaved:''});},
  async loadHistory(){const version=++this._version,revision=sessionRevision();this.setData({historyLoading:true,error:''});try{const owner=await tripHistoryOwner();if(version!==this._version||revision!==sessionRevision())return;this._owner=owner;const rows=readTripHistory(owner);this.setData({historyRows:rows.map(row=>({id:row.id,question:row.turns[row.turns.length-1]?.question||'观鸟咨询',place:row.conditions.place,updated:beijingDateTime(row.updated),date:row.conditions.date,conditions:row.conditions.hours+'小时 · '+row.conditions.radius+'公里 · '+row.conditions.speciesLabel,excerpt:row.turns[row.turns.length-1]?.plan.brief?.headline||row.turns[row.turns.length-1]?.plan.answer.slice(0,110)||'',turns:row.turns.length}))});}catch(error){if(version===this._version)this.setData({error:error instanceof Error?error.message:'记录暂时无法读取。'});}finally{if(version===this._version)this.setData({historyLoading:false});}},
  async removeHistory(event:Tap){const id=String(event.currentTarget.dataset.id);if(!id||!this._owner)return;const owner=this._owner,revision=sessionRevision();const result=await showAppModal({title:'删除这次咨询记录？',content:'仅删除这段本地咨询记录。',confirmText:'删除记录'});if(!result.confirm||owner!==this._owner||revision!==sessionRevision())return;try{removeTripHistory(owner,id);void this.loadHistory();}catch(error){this.setData({error:error instanceof Error?error.message:'删除失败。'});}},
  async openHistory(event:Tap){const version=++this._version,revision=sessionRevision();try{const owner=await tripHistoryOwner();if(version!==this._version||revision!==sessionRevision())return;this._owner=owner;const row=readTripHistory(owner).find(item=>item.id===event.currentTarget.dataset.id);if(!row)return;this._conversation=row;const last=row.turns[row.turns.length-1];this.onLoad({fresh:'1'});this._conversation=row;const answer=presentTrip(last.plan,row.conditions.point),expired=Date.now()-Date.parse(last.saved)>=3600000;
    const stored=row.conditions;this._finderRevision=stored.requestedPlace?sessionRevision():-1;
    const selected=stored.watchBirds??(stored.species?[{id:stored.species,name:stored.speciesLabel}]:[]);
    this.setData({...stored,finderDraft:false,finderTime:stored.date>=this.data.today&&stored.startMinute?times[stored.hour].slice(0,3)+String(stored.startMinute).padStart(2,'0'):'',locationAccuracy:stored.locationAccuracy??null,...targetFields(selected),targetSource:'从咨询记录恢复 · 本次可单独修改',evidenceRows:[],evidenceError:'',scene:departureScene(stored.hour),regionLabel:departureRegionLabel(stored.point,stored.place),...(stored.date<this.data.today?{date:this.data.date,hour:this.data.hour}:{}),showHistory:false,answer,asked:last.question,resultHeading:adviceHeading(answer.brief?.headline),sections:adviceSections(answer.brief),paragraphs:adviceParagraphs(answer.answer),exchanges:row.turns.slice(0,-1).map(turn=>({turn:turn.plan.turn,question:turn.question,answer:turn.plan.answer})),historyNotice:expired?'这是历史建议，天气和鸟讯可能已变化，追问将开启新咨询。':'这是保存的咨询，可在原对话有效期内继续追问。',windowLabel:answer.start.slice(0,16).replace('T',' ')+' 至 '+answer.end.slice(5,16).replace('T',' ')});
    wx.setNavigationBarTitle?.({title:'观鸟出行顾问'});this.showResults();
  }catch(error){if(version===this._version)this.setData({error:error instanceof Error?error.message:'记录未打开。'});}},
  showResults(){const version=this._version,scroll=()=>{if(version===this._version&&this.data.answer&&!this.data.showHistory)scrollPage({selector:'.trip-results',offsetTop:-16,duration:0,fail:()=>{}});};if(wx.nextTick)wx.nextTick(scroll);else scroll();},
  listHistory(){this.setData({showHistory:true});void this.loadHistory();},
  setPoint(point:Point,place:string){
    const origin=departurePoint(point);
    if(!origin){this.setData({error:'未取得有效位置，请重新定位或在地图选点。'});return;}
    this._geoSequence++;this.changed();this.setData({placeArea:'',placeSource:'',placeLookupNotice:'',point:origin,locationAccuracy:departureAccuracy(point.accuracy),place,regionLabel:departureRegionLabel(origin,place)});void this.refreshPlaceLabel();if(this.data.nearbyOpen)void this.loadNearby();
  },
  async locate(){try{const point=await fuzzyLocation('gcj02');this.setPoint(point,'我的位置附近');}
    catch{this.setData({error:'未取得定位，可以使用地图中心或手动选点。'});}},
  pick(){navigate({url:'/field/picker/index',events:{point:(point:Point&{name?:string;address?:string})=>this.setPoint(point,chosenPlace(point))}});},
  openCondition(event:Tap){const field=String(event.currentTarget.dataset.field);if(field==='date'){this.setData({calendarOpen:true,filterOpen:false});return;}if(field==='origin'){this.setData({filterMaxBody:270,calendarOpen:false,filterOpen:true,filterField:field,filterTitle:'选择出发区域',filterOptions:['使用我的位置','在地图选点'],filterSelected:-1});return;}const options=field==='hour'?this.data.times:field==='hours'?this.data.durations.map(value=>String(value)+' 小时'):this.data.ranges.map(value=>String(value)+' 公里');this.setData({calendarOpen:false,filterMaxBody:270,filterOpen:true,filterField:field,filterTitle:field==='hour'?'出发时间':field==='hours'?'停留时长':'搜索范围',filterOptions:options,filterSelected:field==='hour'?this.data.hour:field==='hours'?this.data.hours-1:this.data.ranges.indexOf(this.data.radius)});},
  closeCondition(){this.setData({filterOpen:false,calendarOpen:false});},
  chooseCondition(event:WechatMiniprogram.CustomEvent<{value:number}>){if(this.data.filterField==='origin'){this.closeCondition();if(event.detail.value===0)void this.locate();else if(event.detail.value===1)this.pick();return;}this.filters({currentTarget:{dataset:{field:this.data.filterField}},detail:{value:String(event.detail.value)}} as unknown as Input);this.closeCondition();},
  chooseDate(event:WechatMiniprogram.CustomEvent<{from:string}>){if(event.detail.from)this.filters({currentTarget:{dataset:{field:'date'}},detail:{value:event.detail.from}} as unknown as Input);this.closeCondition();},
  filters(event:Input){
    const field=event.currentTarget.dataset.field,value=event.detail.value;
    this.changed();
    if(field==='date')this.setData({date:value});
    if(field==='hour')this.setData({hour:Number(value),scene:departureScene(Number(value)),finderTime:'',...(this.data.finderDraft?{question:finderPrompt(this.data.requestedPlace,this.data.watchBirds,times[Number(value)])}:{})});
    if(field==='hours')this.setData({hours:Number(value)+1});
    if(field==='radius')this.setData({radius:ranges[Number(value)]});
    if(this.data.nearbyOpen)void this.loadNearby();
  },
  requestedMap(){const p=this.data.requestedPlace;if(p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude))wx.openLocation({latitude:p.latitude!,longitude:p.longitude!,name:p.name,scale:14,fail:()=>wx.showToast({title:'地图未打开，可稍后重试',icon:'none'})});},
  clearRequested(){this.restart();this._finderRevision=-1;this.setData({requestedPlace:null,finderDraft:false,question:this.data.finderDraft?'':this.data.question});},
  allBirds(){this.updateTargets([]);},
  input(event:Input){this.setData({finderDraft:false,question:event.detail.value});},
  toggleConditions(){this.setData({conditionsOpen:!this.data.conditionsOpen});},
  prompt(event:Tap){this.setData({finderDraft:false,question:String(event.currentTarget.dataset.text)});},
  stopRequestClock(){if(this._requestTimer)clearInterval(this._requestTimer);this._requestTimer=0;},
  cancelAsk(){if(!this.data.busy)return;this.stopRequestClock();this._discardThrough=this._version;this._version++;this.setData({busy:false,progress:'',error:'已停止等待，可随时重试。'});},
  openTripMap(point:Point,species:string,label:string,scope=1,options?:{scale:number;precisionLabel:string}){this._parkForMap=true;openMap(point,species,label,scope,options);},
  async ask(){
    const data={...this.data},baseConversation=this._conversation?JSON.parse(JSON.stringify(this._conversation)) as TripConversation:null;
    if(data.busy)return;
    if(!data.point){this.setData({error:'请先定位或选择出发区域。'});return;}
    const selected=data.watchBirds;
    const question=data.question.trim()||(selected.length?`这个时段去哪里找${data.speciesLabel}？有哪些公开记录？`:'这个时段去哪儿观鸟，可以留意哪些鸟？');
    const version=++this._version,revision=sessionRevision();
    this.stopRequestClock();const started=Date.now();let requested=0;this.setData({busy:true,error:'',elapsed:0,planningElapsed:0,progress:'正在确认当前账号'});
    this._requestTimer=setInterval(()=>{if(version===this._version&&this.data.busy)this.setData({elapsed:Math.floor((Date.now()-started)/1000),planningElapsed:requested?Math.max(0,Math.floor((Date.now()-requested)/1000)):0});},1000);
    try{
      const owner=await tripHistoryOwner();if(version!==this._version||revision!==sessionRevision())return;if(this._owner&&this._owner!==owner){this.clearAccount();return;}this._owner=owner;
      const last=baseConversation?.turns[baseConversation.turns.length-1],expired=last&&Date.now()-Date.parse(last.saved)>=3600000;
      const minute=Number(data.finderTime.slice(3))||0;
      if(minute){
        const support=await api('/api/v1/map/trip-capabilities');
        if(version!==this._version||revision!==sessionRevision())return;
        if(support?.version!==1||support.minutePrecision!==true){
          this.setData({error:'当前仅支持整点出发时间，请重新选择后再提交。',conditionsOpen:true});
          return;
        }
      }
      const payload={latitude:data.point.latitude,longitude:data.point.longitude,date:data.date,startHour:data.hour,...(minute?{startMinute:minute}:{}),hours:data.hours,radius:data.radius,
        species:data.species,...(selected.length>1?{speciesIds:selected.map(bird=>bird.id)}:{}),question,parentTurn:expired?null:data.answer?.turn||null};
      const signature=JSON.stringify(payload);
      if(this._pendingBody!==signature){this._pendingId=key();this._pendingBody=signature;}
      const requestId=this._pendingId;
      requested=Date.now();this.setData({progress:'云端正在整合鸟讯、天气与建议'});
      const raw:Plan=await api('/api/v1/map/trip-plan','POST',{...payload,requestId});
      if(minute&&raw?.start?.slice(11,16)!==data.finderTime)throw Error('返回的出发时间与选择不一致，请核对后再试。');
      const answer=presentTrip(raw,data.point);
      if(version<=this._discardThrough||revision!==sessionRevision())return;
      const saved=new Date().toISOString(),conditions:TripConditions={point:data.point,place:data.place,date:data.date,hour:data.hour,...(minute?{startMinute:minute}:{}),hours:data.hours,radius:data.radius,species:data.species,speciesLabel:data.speciesLabel,watchBirds:selected,...(data.requestedPlace?{requestedPlace:data.requestedPlace}:{}),...(data.locationAccuracy!==null?{locationAccuracy:data.locationAccuracy}:{})};
      const conversation:TripConversation={id:baseConversation?.id||requestId,updated:saved,conditions,turns:[...(baseConversation?.turns||[]),{question,plan:answer,saved}].slice(-6)};
      let historySaved='已保存到本机咨询记录';try{saveTripHistory(owner,conversation);}catch(error){historySaved=error instanceof Error?error.message:'记录保存失败，请重试。';}
      if(version!==this._version)return;
      this._conversation=conversation;
      const exchanges=data.answer?[...data.exchanges,{turn:data.answer.turn,question:data.asked,answer:data.answer.answer}].slice(-3):[];
      this._pendingBody='';this.setData({answer,conditionsOpen:false,historySaved,historyNotice:expired?'原对话已过期，本次已开启新咨询。':'',resultHeading:adviceHeading(answer.brief?.headline),sections:adviceSections(answer.brief),paragraphs:adviceParagraphs(answer.answer),sourcesOpen:false,detailOpen:false,answerExpanded:false,tripExpanded:{},asked:question,question:'',finderDraft:false,exchanges,
        windowLabel:answer.start.slice(0,16).replace('T',' ')+' 至 '+answer.end.slice(5,16).replace('T',' ')});this.showResults();
    }catch(error){
      if(version!==this._version||revision!==sessionRevision())return;
      if(error instanceof Error&&/对话已过期/.test(error.message)&&this._conversation?.turns.length)this._conversation.turns[this._conversation.turns.length-1].saved='1970-01-01T00:00:00Z';
      const failure=error as {statusCode?:number;code?:string};
      let message=error instanceof Error?error.message:'生成失败，请重试。';
      if(failure?.statusCode===422&&failure.code!=='TRIP_TIME'){
        if(selected.length>1)message='暂不支持多鸟种咨询，请先选一种鸟。';
        else if(data.radius===50)message='暂不支持50公里范围，请改选30或80公里。';
      }
      this.setData({error:message});
    }
    finally{if(version===this._version){this.stopRequestClock();this.setData({busy:false,progress:''});}}
  },
  referenceMap(event:Tap){const item=this.data.answer?.referenceMap?.find(row=>row.id===event.currentTarget.dataset.id);if(item)this.openTripMap(item.point,this.data.species,this.data.speciesLabel,item.kind==='area'?1:0,{scale:item.kind==='area'?11:14,precisionLabel:item.precisionLabel});},
  map(event:Tap){const stop=this.data.answer?.stops[Number(event.currentTarget.dataset.index)];
    if(stop)this.openTripMap(stop.point,this.data.species,this.data.speciesLabel,1);},
  history(){this.setData({historyOpen:!this.data.historyOpen});},
  toggleAnswer(){this.setData({answerExpanded:!this.data.answerExpanded});},
  toggleTripSection(event:Tap){const id=String(event.currentTarget.dataset.id);this.setData({tripExpanded:{...this.data.tripExpanded,[id]:!this.data.tripExpanded[id]}});},
  details(){this.setData({detailOpen:!this.data.detailOpen});},
  copySource(event:Tap){const url=event.currentTarget.dataset.url;if(typeof url==='string'&&url.startsWith('https://'))void wx.setClipboardData({data:url});},
  sources(){this.setData({sourcesOpen:!this.data.sourcesOpen});},
  externalMap(event:Tap){const stop=this.data.answer?.stops[Number(event.currentTarget.dataset.index)];
    if(stop)wx.openLocation({...stop.point,name:stop.name+'（公开观测区域）',address:'仅代表约十公里公开区域，非精确拍摄点。',scale:readMapView()?.scale??12,fail:()=>this.setData({error:'位置未打开，可使用「羽迹地图」查看该区域。'})});},
  park(event:Tap){const {index,source}=event.currentTarget.dataset;
    const park=source==='site'?this.data.answer?.stops[Number(index)]?.park:this.data.answer?.parks[Number(index)];
    if(park)wx.openLocation({...park.point,name:park.name,scale:readMapView()?.scale??12,fail:()=>this.setData({error:'地点未打开，请稍后重试。'})});},
  bird(event:Tap){hub('species',event.currentTarget.dataset.id);},
  record(event:Tap){hub('record',event.currentTarget.dataset.id);}
});
