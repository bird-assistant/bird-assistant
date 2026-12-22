import {comparePublicAreas} from '../../services/finder-comparison';
import {finderAreas,finderAreaPalette,finderFocusPoints} from '../../services/finder-areas';
import {askFinder,loadFinderContext,finderAction,refreshFinderDates} from '../../services/finder-controller';
import {FinderAdvice as AdvicePlace,finderDate} from '../../services/finder-evidence';
import {queryPlaceLabel,areaFeedback,areaFailure} from '../../services/place-label';
import {mapPalette} from '../../../services/map-style';
import {showAppModal} from '../../../services/app-dialogs';
import {bindTheme,unbindTheme,themeData} from '../../../services/theme';
import {layout} from '../../../services/layout';
import {api,sessionRevision} from '../../../services/community';
import {beijingDate} from '../../../services/observation-context';
import {detailedPlace} from '../../../services/place-names';
import {nearbyWatch,watchNearby,unwatchNearby,WatchBird} from '../../services/nearby-watch';
import {occurrenceAreas,occurrenceDates,occurrenceCircles,occurrenceMarkers,OccurrenceRow,OccurrenceArea} from '../../services/occurrence-map';
import {densityLocators,occurrenceDensity} from '../../services/occurrence-density';
import {finderFailure} from '../../services/finder-status';

type Tap=WechatMiniprogram.TouchEvent;

Component({
 properties:{darkMap:Boolean,height:{type:Number,value:600},centerLatitude:Number,centerLongitude:Number,intent:{type:Object,value:{}}},
 data:{...themeData(),insightTop:0,areaAnchor:'',siteAnchor:'',publicHint:'',topFolded:false,exploring:false,explored:false,compareOpen:false,matchAll:false,nearFirst:false,priorityBird:'',compareLimit:12,comparison:null as ReturnType<typeof comparePublicAreas>['comparison']|null,resultsFolded:false,scheduleManual:false,dateOpen:false,timeOpen:false,scheduleRevision:0,sourceWindow:'all',sourceWindowLabel:'',readingExpanded:false,candidateAreasVisible:true,candidateCellKm:5,candidateMapped:0,candidateCells:0,candidateUnmapped:0,candidateFills:finderAreaPalette().fills,placeLookupConfigured:false,locatingId:'',locationNotice:'',locationNoticeId:'',_locationSequence:0,weatherDetails:null as any,areaLabel:'',areaSource:'',areaNotice:'',areaBusy:false,_geoSequence:0,densityDetail:'',densityFills:mapPalette().density,_active:false,_sequence:0,_adviceSequence:0,_contextSequence:0,_sessionRevision:0,knowledge:null as any,contextBusy:false,contextNotice:'',today:'',lastDay:'',generatedLabel:'',birds:[] as WatchBird[],only:'',birdIds:[] as string[],searchOpen:false,searchLimit:180,originOpen:false,originBottom:66,sheetBottom:98,originOptions:['当前地图中心','我的位置','地图选点'],originDescriptions:['使用地图当前显示的中心，距离从此处计算','定位后，以我的当前位置为检索中心','在地图上手动选择检索中心'],filterOpen:false,densityKm:2.2,densityAvailable:true,mode:'records',ranges:[10,30,50,80],radiusIndex:1,radius:30,periodLabels:['近一周','近一月','近一季','近一年','全部日期'],periodValues:[7,30,90,365,0],periodIndex:2,days:90,origin:{latitude:39.92,longitude:116.4},originLabel:'地图中心',originCoordinates:'',date:beijingDate(),time:new Date(Date.now()+8*3600000).toISOString().slice(11,16),rows:[] as OccurrenceRow[],areas:[] as OccurrenceArea[],busy:false,notice:'',adviceBusy:false,advice:[] as AdvicePlace[],adviceSummary:'',adviceSources:[] as Array<{id:string;title:string;url:string}>,adviceNotice:'',tripAlternative:false,weatherLabel:'',selected:'',recordsHeight:0,listHeight:190},
 observers:{height(){this.fit();},darkMap(){if(this.data._active)this.project();}},
 pageLifetimes:{hide(){this.closeSchedulePickers();},show(){if(this.data._active&&this.data._sessionRevision!==sessionRevision())this.close();else refreshFinderDates(this,true);}},
 lifetimes:{attached(){this.data._active=true;this.data._sessionRevision=sessionRevision();refreshFinderDates(this,true);bindTheme(this);const intent=this.data.intent as {originLabel?:string;point?:{latitude:number;longitude:number};bird?:WatchBird};if(intent.bird)watchNearby(intent.bird);const origin=intent.point||{latitude:this.data.centerLatitude,longitude:this.data.centerLongitude};const birds=nearbyWatch();this.setData({birds,birdIds:birds.map(bird=>bird.id),topFolded:!!birds.length&&this.data.height<560});this.fit();this.setOrigin(origin,intent.originLabel||'地图中心');},detached(){this.data._locationSequence++;this.data._geoSequence++;this.data._contextSequence++;this.data._active=false;this.data._sequence++;this.data._adviceSequence++;unbindTheme(this);}},
 methods:{
  pinGesture(event:WechatMiniprogram.TouchEvent){
    const copy=(points:WechatMiniprogram.TouchEvent['touches'])=>points?.map(({clientX,clientY})=>({clientX,clientY}));
    this.triggerEvent('pin',{type:event.type,touches:copy(event.touches),changedTouches:copy(event.changedTouches)});
  },
  choosePin(){this.triggerEvent('pickplace');},
  close(){this.closeSchedulePickers();this.data._locationSequence++;this.data._geoSequence++;this.data._contextSequence++;this.data._active=false;this.data._sequence++;this.data._adviceSequence++;this.triggerEvent('close');},
  foldFinder(){this.setData({topFolded:!(this.data.topFolded||this.data.exploring),exploring:false,filterOpen:false,searchOpen:false,originOpen:false});},
  foldResults(){this.setData({resultsFolded:!(this.data.resultsFolded||this.data.exploring),readingExpanded:false,exploring:false});},
  fit(){const listHeight=Math.min(180,Math.max(80,Math.round(this.data.height*.20)));this.setData({listHeight,recordsHeight:Math.min(listHeight,this.data.areas.length*80),searchLimit:Math.max(54,Math.min(216,this.data.height-380)),originBottom:layout().tabHeight,sheetBottom:layout().tabHeight+32});},
  toggleSearch(){this.setData({searchOpen:!this.data.searchOpen,filterOpen:false,originOpen:false});},
  toggleFilters(){refreshFinderDates(this,true);this.setData({filterOpen:!this.data.filterOpen,searchOpen:false,originOpen:false});},
  addBird(event:WechatMiniprogram.CustomEvent<WatchBird>){const bird=event.detail;if(!bird?.id||!bird.name)return;if(this.data.birds.length>=5&&!this.data.birds.some(row=>row.id===bird.id)){wx.showToast({title:'最多同时找5种鸟',icon:'none'});return;}const birds=watchNearby(bird);this.setData({birds,birdIds:birds.map(row=>row.id),priorityBird:'',matchAll:false,only:'',searchOpen:false});this.invalidateAdvice();void this.load();},
  removeBird(event:Tap){const birds=unwatchNearby(String(event.currentTarget.dataset.id));this.setData({birds,birdIds:birds.map(row=>row.id),priorityBird:'',matchAll:false,only:''});this.invalidateAdvice();void this.load();},
  chooseBird(event:Tap){const only=String(event.currentTarget.dataset.id||'');if(only&&!this.data.birds.some(b=>b.id===only))return;this.setData({only,selected:'',priorityBird:'',matchAll:false,compareLimit:12});this.invalidateAdvice();},
  changeRadius(event:WechatMiniprogram.CustomEvent<{value:string}>){const i=Number(event.detail.value);if(!Number.isInteger(i)||i<0||i>=this.data.ranges.length)return;this.setData({radiusIndex:i,radius:this.data.ranges[i]});this.invalidateAdvice();void this.load();},
  changePeriod(event:WechatMiniprogram.CustomEvent<{value:string}>){const i=Number(event.detail.value);if(!Number.isInteger(i)||i<0||i>=this.data.periodValues.length)return;this.setData({periodIndex:i,days:this.data.periodValues[i]});this.invalidateAdvice();void this.load();},
  radiusOption(event:Tap){this.changeRadius({detail:{value:String(event.currentTarget.dataset.value)}} as WechatMiniprogram.CustomEvent<{value:string}>);},
  periodOption(event:Tap){this.changePeriod({detail:{value:String(event.currentTarget.dataset.value)}} as WechatMiniprogram.CustomEvent<{value:string}>);},
  changeSourceWindow(event:Tap){const sourceWindow=String(event.currentTarget.dataset.window);if(!['all','recent30'].includes(sourceWindow)||sourceWindow===this.data.sourceWindow)return;this.setData({sourceWindow});this.invalidateAdvice();},
  changeDate(event:WechatMiniprogram.CustomEvent<{value:string}>){refreshFinderDates(this);if(!finderDate(event.detail.value))return;this.setData({date:event.detail.value,scheduleManual:true});this.invalidateAdvice();},
  changeTime(event:WechatMiniprogram.CustomEvent<{value:string}>){if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.detail.value))return;this.setData({time:event.detail.value,scheduleManual:true});this.invalidateAdvice();},
  openSchedule(event:Tap){if(!this.data._active||this.data._sessionRevision!==sessionRevision())return;refreshFinderDates(this,true);wx.hideKeyboard?.();const field=String(event.currentTarget.dataset.field);if(field==='date'||field==='time')this.setData({dateOpen:field==='date',timeOpen:field==='time',scheduleRevision:sessionRevision()});},
  closeSchedulePickers(){if(this.data.dateOpen||this.data.timeOpen)this.setData({dateOpen:false,timeOpen:false});},
  scheduleDate(event:WechatMiniprogram.CustomEvent<{from:string}>){const valid=this.data.dateOpen&&this.data._active&&this.data.scheduleRevision===sessionRevision();this.closeSchedulePickers();if(valid)this.changeDate({detail:{value:event.detail.from}} as WechatMiniprogram.CustomEvent<{value:string}>);},
  scheduleTime(event:WechatMiniprogram.CustomEvent<{value:string}>){const valid=this.data.timeOpen&&this.data._active&&this.data.scheduleRevision===sessionRevision();this.closeSchedulePickers();if(valid)this.changeTime(event);},
  invalidateAdvice(){this.data._locationSequence++;this.data._adviceSequence++;this.setData({advice:[],adviceSummary:'',adviceSources:[],adviceNotice:'',tripAlternative:false,weatherLabel:'',weatherDetails:null,generatedLabel:'',sourceWindowLabel:'',adviceBusy:false,locatingId:'',locationNotice:'',locationNoticeId:''});if(this.data.mode==='ai')void loadFinderContext(this);this.project();},
  async refreshArea(event?:Tap){const sequence=++this.data._geoSequence,revision=sessionRevision(),point={...this.data.origin};if(!this.data._active)return;this.setData({areaBusy:true,areaNotice:'',areaLabel:'',areaSource:''});try{const response=await queryPlaceLabel(point,!!event?.currentTarget),result=response.value;if(!this.data._active||sequence!==this.data._geoSequence||revision!==sessionRevision())return;if(result)this.setData({areaLabel:result.label,areaSource:result.source});else this.setData({areaNotice:areaFeedback(response)});}catch(error){if(this.data._active&&sequence===this.data._geoSequence&&revision===sessionRevision())this.setData({areaNotice:areaFailure(error)});}finally{if(sequence===this.data._geoSequence)this.setData({areaBusy:false});}},
  setOrigin(point:{latitude:number;longitude:number},label:string){if(!Number.isFinite(point.latitude)||Math.abs(point.latitude)>90||!Number.isFinite(point.longitude)||Math.abs(point.longitude)>180)return;this.data._geoSequence++;this.setData({areaLabel:'',areaSource:'',areaNotice:'',explored:false,exploring:false,origin:point,originLabel:label,originCoordinates:point.latitude.toFixed(4)+'，'+point.longitude.toFixed(4)});this.invalidateAdvice();this.triggerEvent('focus',point);void this.refreshArea();void this.load();},
  chooseOrigin(){this.setData({originOpen:true,filterOpen:false,searchOpen:false});},
  closeOrigin(){this.setData({originOpen:false});},
  originChanged(event:WechatMiniprogram.CustomEvent<{value:number}>){const value=event.detail.value;if(!this.data._active||![0,1,2].includes(value))return;this.setData({originOpen:false});if(value===0)this.triggerEvent('originrequest');else this.triggerEvent('chooseorigin',{kind:value===1?'gps':'manual',point:{...this.data.origin}});},
  async load(){const seq=++this.data._sequence,revision=sessionRevision(),birds=this.data.birds.slice(),point=this.data.origin,dates=occurrenceDates(this.data.days,beijingDate());this.setData({busy:!!birds.length,notice:'',compareLimit:12,rows:[],areas:[],selected:''});this.project();if(!birds.length)return;
   const rows=await Promise.all(birds.map(async bird=>{try{const result=await api('/api/v1/species/'+encodeURIComponent(bird.id)+'/places','GET',{...point,limit:50,sort:'distance',...dates});if(!Array.isArray(result.items))throw new Error('记录响应无效');return {...bird,places:result.items.map((place:any)=>({...place,placeName:detailedPlace(place).name})),limited:Number(result.placeCount)>50,error:''};}catch(error){return {...bird,places:[],limited:false,error:error instanceof Error?error.message:'记录读取失败'};}}));
   if(!this.data._active||seq!==this.data._sequence||revision!==sessionRevision())return;this.setData({rows,busy:false,notice:rows.some(row=>row.error)?'部分记录读取失败，请刷新重试。':rows.some(row=>row.limited)?'每种鸟最多显示最近50个公开区域。':''});this.project();
  },
  explainMode(){const density=this.data.mode==='density',ai=this.data.mode==='ai';void showAppModal({title:density?'记录分布怎么看':ai?'如何比较找鸟区域':'公开记录怎么看',content:density?'按边长约 '+this.data.densityKm+' 公里分组统计公开记录，颜色越深记录越多，点击标记可查看条数和鸟种。':ai?'公开对照按记录鸟种数和距离排序。紫色网格标出网页线索的大致候选区域，结合季节与天气生成，仅供参考。':'数字为公开记录数，点击区域可在地图查看位置。',showCancel:false,confirmText:'知道了'});},
  changeMode(event:Tap){refreshFinderDates(this,true);const mode=String(event.currentTarget.dataset.mode);if(!['records','density','ai'].includes(mode)||mode===this.data.mode)return;
   this.setData({mode,compareOpen:mode==='ai',selected:'',readingExpanded:false,resultsFolded:false,searchOpen:false,filterOpen:false});if(mode==='ai')void loadFinderContext(this);this.project();},
  onAppThemeChange(){if(this.data._active)this.project();},
  explore(moving:boolean){
   if(this.data.exploring===moving||!this.data._active)return;
   this.setData({exploring:moving,explored:true});
  },
  searchHere(){if(this.data._active&&!this.data.exploring)this.triggerEvent('originrequest');},
  showEvidence(event:Tap){
   const compareOpen=event.currentTarget.dataset.panel==='public';
   if(this.data.mode!=='ai')return;
   if(!compareOpen&&!this.data.advice.length&&!this.data.adviceBusy)return this.askAi();
   if(this.data.compareOpen===compareOpen)return;
   this.setData({compareOpen,selected:'',resultsFolded:false});this.project();
  },
  sortSites(event:Tap){
   const action=event.currentTarget.dataset.sort;
   if(action==='all')this.setData({matchAll:!this.data.matchAll,selected:''});
   else if(action==='near'||action==='coverage')this.setData({nearFirst:action==='near'});
   else if(action==='priority'){
    const id=String(event.currentTarget.dataset.id);
    if(this.data.only||!this.data.birds.some(b=>b.id===id))return;
    this.setData({priorityBird:this.data.priorityBird===id?'':id});
   }else return;
   this.setData({compareLimit:12});this.project();
  },
  moreSites(){this.setData({compareLimit:Math.min(250,this.data.compareLimit+12)});this.project();},
  project(){
   const raw=occurrenceAreas(this.data.rows,this.data.radius,this.data.only);
   const comparing=this.data.mode==='ai'&&this.data.compareOpen;
   const ranked=this.data.mode==='ai'?comparePublicAreas(this.data,raw):null;
   const {areas,comparison}=comparing&&ranked?ranked:{areas:raw,comparison:null};
   const top=ranked?.comparison.sites[0];
   const publicHint=top?'公开对照 · '+top.name+'（'+top.count+'/'+ranked!.comparison.targets+' 种）\n'+top.details.join('  /  '):'近期暂无匹配的公开记录。';
   this.setData({areas,comparison,publicHint,recordsHeight:Math.min(this.data.listHeight,areas.length*80)});
   // Keep the key and fills in sync. Unbacked outlines must contrast with the actual map.
   const layer=this.data.darkMap?'dark':'light';
   const palette=mapPalette(this.data.uiTheme),records=this.data.mode!=='ai'||comparing,density=occurrenceDensity(areas,this.data.uiTheme,layer,this.data.selected),densityAvailable=typeof wx.canIUse!=='function'||wx.canIUse('map.polygons');
   this.setData({densityKm:density.cellKm,densityAvailable,densityFills:palette.density});
   const candidate=finderAreas(this.data.advice,this.data.origin,this.data.radius,this.data.selected,this.data.uiTheme,densityAvailable,this.data.candidateAreasVisible,layer);
   this.setData({candidateCellKm:candidate.cellKm,candidateMapped:candidate.mapped,candidateCells:candidate.cells.length,candidateUnmapped:candidate.unmapped,candidateFills:finderAreaPalette(this.data.uiTheme).fills});
   const densityOnly=this.data.mode==='density'&&densityAvailable;
   const grouped=densityOnly?densityLocators(areas,density.cells,this.data.selected,this.data.uiTheme):null;
   if(this.data.densityDetail!==(grouped?.detail||''))this.setData({densityDetail:grouped?.detail||''});
   const markers=grouped?grouped.markers:records?occurrenceMarkers(areas,this.data.selected,this.data.uiTheme):candidate.markers;
   this.triggerEvent('change',{markers,counts:records&&!densityOnly?areas.map(area=>area.records):[],circles:records?(this.data.mode!=='density'||!densityAvailable?occurrenceCircles(areas.filter(area=>area.id===this.data.selected),this.data.selected,layer):[]):candidate.circles,polygons:this.data.mode==='density'&&densityAvailable?density.polygons:!records?candidate.polygons:[]});
  },
  selectArea(event:Tap){const area=this.data.areas.find(row=>row.id===String(event.currentTarget.dataset.id));if(area){this.setData({selected:area.id,areaAnchor:'',siteAnchor:'',readingExpanded:false,topFolded:true,filterOpen:false,searchOpen:false});
    this.project();
    const glide=()=>{if(!this.data._active||this.data.selected!==area.id)return;
      this.triggerEvent('focus',area);
      const index=this.data.areas.findIndex(a=>a.id===area.id),site=this.data.comparison?.sites.findIndex(a=>a.id===area.id)??-1;
      this.setData({areaAnchor:index<0?'':'area-'+index,siteAnchor:site<0?'':'site-'+site});
    };
    if(wx.nextTick)wx.nextTick(glide);else glide();}},
  toggleReading(){if(this.data.mode!=='ai')return;this.setData({resultsFolded:false,readingExpanded:!this.data.readingExpanded,filterOpen:false,searchOpen:false,originOpen:false});},
  toggleCandidateAreas(){if(!this.data.candidateCells||this.data.mode!=='ai'||this.data.compareOpen)return;this.setData({candidateAreasVisible:!this.data.candidateAreasVisible});this.project();},
  revealAdvice(e:WechatMiniprogram.CustomEvent<{id:string;offset:number}>){
    const {id,offset}=e.detail;
    if(id!==this.data.selected||this.data.mode!=='ai'||this.data.compareOpen||!Number.isFinite(offset))return;
    const q=this.createSelectorQuery();
    q.select('.finder-detail').boundingClientRect();
    q.select('.finder-detail').scrollOffset();
    q.select('.finder-results-ai').boundingClientRect();
    q.exec(rows=>{
      if(!rows?.[0]||!rows[1]||!rows[2]||this.data.selected!==id||this.data.compareOpen)return;
      const top=Math.max(0,Math.round(rows[1].scrollTop+rows[2].top-rows[0].top+offset-6));
      if(Number.isFinite(top)){this.data.insightTop=rows[1].scrollTop;this.setData({insightTop:top});}
    });
  },
  focusAdvice(id:string){const place=this.data.advice.find(p=>p.id===id);if(!place?.mapped||!Number.isFinite(place.latitude)||!Number.isFinite(place.longitude))return;this.setData({selected:id,readingExpanded:false});this.project();this.selectComponent('#finder-insight')?.reveal?.(id);this.triggerEvent('focus',{latitude:place.latitude,longitude:place.longitude,points:finderFocusPoints(place,this.data.radius)});},
  selectAdvice(event:Tap){this.focusAdvice(String(event.currentTarget.dataset.id));},
  selectMarker(marker:number){if(marker>=10000){const place=this.data.advice[marker-10000];if(place)this.focusAdvice(place.id);}else{const area=this.data.areas[marker-5000];if(area)this.selectArea({currentTarget:{dataset:{id:area.id}}} as unknown as Tap);}},
  copySource(event:Tap){const url=String(event.currentTarget.dataset.url||'');if(/^https?:\/\//.test(url))wx.setClipboardData({data:url});},
  openTripDraft(){if(this.data.mode==='ai'&&!this.data.compareOpen&&!this.data.searchOpen&&!this.data.resultsFolded&&!this.data.exploring)return finderAction(this,{detail:{action:'plan-only'}});},
  adviceAction(event:WechatMiniprogram.CustomEvent<{action:string;id?:string;url?:string}>){return finderAction(this,event);},
  askAi(){if(!this.data.birds.length||this.data.adviceBusy)return;this.setData({compareOpen:false,resultsFolded:false,selected:''});return askFinder(this,finderFailure);}
 }
});
