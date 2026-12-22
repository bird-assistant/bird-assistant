import {showAppActionSheet,showAppModal} from '../../../services/app-dialogs';
import {takeFindBirdIntent,FindBirdIntent} from '../../../services/find-birds-navigation';
import {themeData,bindTheme,unbindTheme} from '../../../services/theme';
import {mapStyle,resolveMapStyle,mapPalette,mapIconVariant} from '../../../services/map-style';
import {departurePoint} from '../../services/departure-origin';
import {SheetSnap} from '../../services/sheet-snap';
import {bookmarkMarkers,BookmarkTargets,pinPosition} from '../../services/map-bookmarks';
import {MapViewportWork} from '../../services/map-viewport-work';
import {faultSummary} from '../../../services/diagnostics';
import {readBookmarksVisible,saveBookmarksVisible} from '../../services/map-layers';
import {mapDateRange,mapRippleCircles,MapRipple} from '../../services/map-effects';
import {nativeDeadline,nativeEffect} from '../../../services/native-deadline';
import {readSavedPlaces,savePlace} from '../../../services/saved-places';
import {navigate} from '../../../services/navigation';
import {api,hub,takeMapFocus,sessionRevision} from '../../../services/community';
import {beijingDate} from '../../../services/observation-context';
import {isSimulator,layout} from '../../../services/layout';
import {readMapView,saveMapView} from '../../../services/map-view';
import {speciesSearch} from '../../../services/species-search';
import {spacedClusters} from '../../services/map-clusters';
import {mapPanes,mapToolbarHeight,mapCenterOffset,clusterMarker,speciesResultsHeight,speciesResultsSpace,recordPane} from '../../services/map-presentation';
import {MapTargets} from '../../services/map-targets';
import {getCanvas} from '../../../services/canvas';
import {birdFrame,MapIconCache} from '../../services/map-icons';
import {mapPreview,mapRecordView,MapRecordView} from '../../services/map-preview';
import {resetSheetDrag} from '../../../services/sheet-gesture';

type Pin=MapRecordView;
type Input=WechatMiniprogram.CustomEvent<{value:string}>;
type Bounds={minLatitude:number;maxLatitude:number;minLongitude:number;maxLongitude:number};
type Cluster=Bounds & {latitude:number;longitude:number;count:number};
type Viewport={region:WechatMiniprogram.GetRegionSuccessCallbackResult;scale:number;center:{latitude:number;longitude:number}|null};
const hints=new WeakMap<object,Partial<Viewport>>();
type Focus={latitude:number;longitude:number;scale:number;label:string;id?:string;until:number};
const focuses=new WeakMap<object,Focus>();
const ripples=new WeakMap<object,MapRipple>();
const pinRequests=new WeakMap<object,object>();
const finderBase=new WeakMap<object,any[]>();
type PinTouch={type:string;touches?:{clientX:number;clientY:number}[];changedTouches?:{clientX:number;clientY:number}[]};
const savedTargets=new WeakMap<object,BookmarkTargets>();
const placeChoices=new WeakMap<object,{point?:Focus}>();
const finderChoices=new WeakMap<object,object>();
const observations='/api/v1/map/observations';
const searches=new WeakMap<object,ReturnType<typeof speciesSearch>>();
const targets=new WeakMap<object,MapTargets>();
const cellQueries=new WeakMap<object,Record<string,unknown>>();
const settling=new WeakMap<object,number>();
// Do not keep native BYCLICK count balloons after a tap. A temporary label
// covers a cold canvas or export failure. The finished PNG is self-contained.
function countIcon(marker:ReturnType<typeof clusterMarker>,count:number,path?:string){
  const {callout,...pin}=marker;
  const exact=count>9999?{callout}:{};
  if(path)return {...pin,iconPath:path,...exact};
  const content=count>9999?'9999+':String(count);
  const fontSize=[0,17,16,14,12,10][content.length];
  return {...pin,...exact,label:{content,fontSize,color:'#ffffff',textAlign:'center',anchorX:0,anchorY:-Math.ceil(fontSize*.62),padding:0}};
}
const icons=new WeakMap<object,MapIconCache>();
type NativeViewport=[WechatMiniprogram.GetRegionSuccessCallbackResult,number,{latitude:number;longitude:number}|null];
const viewportWork=new WeakMap<object,MapViewportWork<NativeViewport>>();
const previewTouches=new WeakMap<object,{x:number;y:number;dy:number}>();
const panelGestures=new WeakMap<object,SheetSnap>();
const previews=new WeakMap<object,ReturnType<typeof mapPreview>>();
Component({
  data:{...themeData(),pin:null as ReturnType<typeof pinPosition>,pinHeld:false,pinSaving:false,
    restoredSheet:false,finderOpen:false,_finderSeq:0,_finderMarkerSeq:0,finderIntent:{} as FindBirdIntent,finderMarkers:[] as any[],finderCircles:[] as any[],finderPolygons:[] as any[],showBookmarks:true,detailStack:[] as Array<{screen:string;id:string}>,detailScreen:'',detailId:'',_centerKey:'',_recordRefresh:false,_touchActive:false,previewCollapsed:false,filtersExpanded:false,_settleTimer:0,_gestureTimer:0,_lastMapUpdate:0,previewDragStyle:'',tiny:false,short:false,nativeLeft:0,nativeWidth:0,mapPreview:null as MapRecordView|null,previewState:'loading',sheetDragStyle:'',filterDescriptions:[] as string[],filterSubtitle:'',searchActive:false,dockHeight:186,collapsedDockHeight:72,nativeHeight:444,initialBearing:0,initialTilt:0,rotate:0,skew:0,circles:[] as ReturnType<typeof mapRippleCircles>,_rippleTimer:0,_focusSeq:0,locatePulse:0,recordFocusLocked:false,recordAnchor:'',focusedRecordId:'',filterOpen:false,filterField:'',filterOptions:[] as string[],filterTitle:'',filterSelected:0,_iconSeq:0,_locationSeq:0,locating:false,showUserLocation:false,recordOrder:'recent',previousRegion:false,_rowsOwner:-1,orderingNotice:'',focusLabel:'',nativeActive:true,_tripSeq:0,_watchTimer:0,mapMoving:false,_restoreExpanded:true,sheetCollapsed:false,recordsLoading:false,recordsError:'',_recordSeq:0,_moving:false,_motionTimer:0,_recordQuery:{} as Record<string,unknown>,searchHeight:176,drawerWidth:366,searchMore:false,headerHeight:88,fieldHeight:600,toolbarHeight:112,mapHeight:488,sheetHeight:224,sheetHeaderHeight:88,collapsedHeaderHeight:70,collapsedSheetHeight:94,creditReserve:0,compact:false,listHeight:136,listTotal:0,listTitle:'本区域观察',wide:false,searching:false,searchError:'',_searchSeq:0,_visible:true,_shown:false,_seq:0,_viewRead:0,_viewKey:'',_ready:false,_timer:0,_zoom:12,_groups:[] as Cluster[],_query:{} as Record<string,unknown>,_bounds:{} as Partial<Bounds>,cursor:'',listOpen:false,latitude:39.92,longitude:116.4,scale:12,scope:0,scopes:['公开与我的','公开鸟讯','我的观察与收藏'],
    mapStyle,mapStyleEnabled:resolveMapStyle('light').configured||resolveMapStyle('dark').configured,mapLayerStyle:1,mapStyleDark:false,mapStyleRejected:false,
    origin:0,origins:['全部来源','羽迹鸟友','外部鸟讯'],period:0,periods:['所有日期','近一周','近一月','近一季','近一年'],keyword:'',species:'',speciesLabel:'所有鸟种',matches:[] as any[],
    markers:[] as Array<{id:number;latitude:number;longitude:number;iconPath:string;width:number;height:number}>,selected:[] as Pin[],total:0,error:'',loading:false,dirty:false},
  lifetimes:{attached(){bindTheme(this);const view=readMapView();this.setData({showBookmarks:readBookmarksVisible(),...(view||{})});},ready(){
    this.startPreview();this.resizeMap();
    this.triggerEvent?.('mapready');
    const pages=typeof getCurrentPages==='function'?getCurrentPages():[],top=pages[pages.length-1]?.route;
    // The subpackage may finish while another tab is in front. Arm the first visible load.
    if(!this.data._visible||(top&&top!=='pages/home/index')){this.suspend();this.data._ready=true;return;}
    if(!this.data._shown)this.resumeMap();else this.resumeFinder();
    this.watchViewport();
    this.data._ready=true;
    const load=()=>{if(this.data._visible&&!focuses.has(this))void this.load();};
    if(wx.nextTick)wx.nextTick(load);else load();
  },detached(){finderChoices.delete(this);unbindTheme(this);this.suspend();viewportWork.delete(this);previews.delete(this);panelGestures.delete(this);icons.get(this)?.close();icons.delete(this);savedTargets.delete(this);searches.delete(this);targets.delete(this);cellQueries.delete(this);hints.delete(this);focuses.delete(this);placeChoices.delete(this);this.data._ready=false;}},
  pageLifetimes:{resize(){this.resizeMap();this.queueLoad();},hide(){this.suspend();},show(){this.resumeMap();}},
  methods:{
    resumeMap(){
    const reload=this.data._ready;
    this.data._shown=true;this.data._visible=true;if(this.data.listOpen&&this.data._rowsOwner!==sessionRevision())this.closeList();this.resumeFinder();if(this.data.finderOpen)this.setData({finderMarkers:this.withFinderPlaces(finderBase.get(this)||[])});this.renderClusters(this.data._zoom||this.data.scale);hints.delete(this);const choice=placeChoices.get(this),focus=choice?choice.point:takeMapFocus();
    // Restore the last native camera in the mount patch. A second patch while
    // the native view is attaching can race a pending species/record focus.
    const restored=focus||focuses.has(this)?null:readMapView();
    this.setData({nativeActive:true,restoredSheet:this.data.listOpen,...(restored||{}),
      ...(!this.data.nativeActive?{initialBearing:this.data.rotate,initialTilt:this.data.skew}:{})},()=>{
      if(!this.data._visible)return;this.centerMap?.();
      if(choice&&!choice.point){this.watchViewport();this.queueLoad(0);return;} // A chooser return must not stop ordinary map updates.
      if(choice)placeChoices.delete(this);
      if(focus){this.closeList();if('species' in focus)this.setData({species:focus.species,speciesLabel:focus.speciesLabel,keyword:focus.species?focus.speciesLabel:'',scope:focus.scope,origin:0,period:0});this.focusMap({...focus,label:'label' in focus?String(focus.label):focus.focusLabel||focus.speciesLabel||'',until:Date.now()+5000},!!choice);}
      else if(!focuses.has(this)){this.watchViewport();if(reload){const load=()=>{if(this.data._visible&&!focuses.has(this))void this.load();};if(wx.nextTick)wx.nextTick(load);else load();}}
    });
    },
    onAppThemeChange(){const result=resolveMapStyle(this.data.uiTheme,this.data.mapStyleRejected,this.data.mapStyle);this.setData({mapLayerStyle:result.layerStyle,mapStyleDark:false});this.stopMapRipple();if(this.data._visible)this.renderClusters(this.data._zoom||this.data.scale);},
    mapStyleSucceeded(event:WechatMiniprogram.CustomEvent){if(event.detail?.ability!=='layer-style')return;const result=resolveMapStyle(this.data.uiTheme,this.data.mapStyleRejected,this.data.mapStyle);this.setData({mapStyleDark:result.darkRequested});},
    mapStyleFailed(event:WechatMiniprogram.CustomEvent){if(event.detail?.ability!=='layer-style')return;this.setData({mapStyleRejected:true,mapStyleDark:false,mapLayerStyle:1});this.stopMapRipple();},
    startPreview(){if(!previews.has(this))previews.set(this,mapPreview(state=>{if(this.data._visible)this.setData(state);}));},
    refreshPreview(force=false){
      if(this.data._moving||this.data.listOpen||!this.data._visible)return;
      const preview=previews.get(this);if(!preview)return;
      if(!this.data.total){preview.close();this.setData({previewState:'empty',mapPreview:null});return;}
      preview.schedule(this.data._query,force);
    },
    previewImageFailed(event:WechatMiniprogram.TouchEvent){const row=this.data.mapPreview;if(row&&row.id===event.currentTarget.dataset.id)this.setData({mapPreview:{...row,thumb:''}});},
    recordImageFailed(event:WechatMiniprogram.TouchEvent){this.setData({selected:this.data.selected.map(row=>row.id===event.currentTarget.dataset.id?{...row,thumb:''}:row)});},
    panelGesture(){let gesture=panelGestures.get(this);if(!gesture){gesture=new SheetSnap();panelGestures.set(this,gesture);}return gesture;},
    previewDragStart(event:WechatMiniprogram.TouchEvent){this.panelGesture().begin(event);},
    previewDragMove(event:WechatMiniprogram.TouchEvent){const offset=this.panelGesture().move(event);this.setData({previewDragStyle:offset===null?'':'transform:translateY('+offset+'px);transition:none;'});},
    previewDragEnd(event:WechatMiniprogram.TouchEvent){const direction=this.panelGesture().end(event);this.setData({previewDragStyle:''});if(direction==='down')this.collapsePreview();else if(direction==='up'){if(this.data.previewCollapsed&&!this.data.compact)this.expandPreview();else this.list();}},
    collapsePreview(){this.data._restoreExpanded=false;this.setData({previewCollapsed:true});this.centerMap?.();},
    expandPreview(){this.data._restoreExpanded=true;this.setData({previewCollapsed:false});this.centerMap?.();},
    togglePreview(){if(this.panelGesture().consumesTap())return;if(this.data.previewCollapsed&&!this.data.compact)this.expandPreview();else this.list();},
    toggleFilters(){if(!this.data.compact)return;this.closeSearch();this.setData({filtersExpanded:!this.data.filtersExpanded,toolbarHeight:mapToolbarHeight(this.data.tiny,true,!this.data.filtersExpanded)});this.centerMap?.();},
    toolbarDragStart(event:WechatMiniprogram.TouchEvent){if(!this.data.compact)return;const touch=event.touches[0];if(touch)previewTouches.set(this,{x:touch.clientX,y:touch.clientY,dy:0});},
    toolbarDragEnd(event:WechatMiniprogram.TouchEvent){if(!this.data.compact)return;const start=previewTouches.get(this),touch=event.changedTouches[0];previewTouches.delete(this);if(start&&touch&&Math.abs(touch.clientX-start.x)<36&&Math.abs(touch.clientY-start.y)>28){this.closeSearch();this.setData({filtersExpanded:touch.clientY>start.y,toolbarHeight:mapToolbarHeight(this.data.tiny,true,touch.clientY>start.y)});this.centerMap?.();}},
    previewDragCancel(){this.panelGesture().cancel();this.setData({previewDragStyle:'',sheetDragStyle:''});},
    async locatePreview(){const row=this.data.mapPreview;if(!row?.displayLocation)return;const token=++this.data._focusSeq,viewSequence=this.data._seq;this.setData({focusedRecordId:row.id,locatePulse:this.data.locatePulse+1});let scale=hints.get(this)?.scale??readMapView()?.scale??this.data._zoom??this.data.scale;try{const actual=await nativeDeadline<number>((resolve,reject)=>wx.createMapContext('field-map',this).getScale({success:value=>resolve(value.scale),fail:reject}),1200,'地图倍率读取超时','map-locate-scale');if(Number.isFinite(actual)&&actual>=3&&actual<=20)scale=actual;}catch{}if(!this.data._visible||token!==this.data._focusSeq||viewSequence!==this.data._seq||this.data._moving)return;this.focusMap({...row.displayLocation,scale,label:(row.placeName||row.speciesName)+' · '+(row.visibility==='private'?'我的拍摄点':row.precisionLabel||'公开区域，非精确拍摄点'),id:row.id,until:0});},
    openPreview(){if(this.data.mapPreview?.id){this.panelGesture().cancel();this.openDetail('record',this.data.mapPreview.id);}else if(this.data.previewState==='error')this.refreshPreview(true);else this.list();},
    searchFocus(){this.setData({searchActive:true,...(this.data.compact?{filtersExpanded:false,toolbarHeight:mapToolbarHeight(this.data.tiny,true)}:{})});},
    recordDragStart(event:WechatMiniprogram.TouchEvent){this.panelGesture().begin(event);},
    recordDragMove(event:WechatMiniprogram.TouchEvent){const offset=this.panelGesture().move(event);this.setData({sheetDragStyle:offset===null?'':'transform:translateY('+offset+'px);transition:none;'});},
    recordDragEnd(event:WechatMiniprogram.TouchEvent){const direction=this.panelGesture().end(event);this.setData({sheetDragStyle:''});if(direction==='down')this.collapseList();else if(direction==='up')this.openListPanel();},
    recordDragCancel(){this.panelGesture().cancel();this.setData({sheetDragStyle:''});},
    collapseList(){this.data._restoreExpanded=false;this.setData({sheetCollapsed:true});this.centerMap?.();},
    openListPanel(){this.data._restoreExpanded=true;this.setData({sheetCollapsed:false});this.centerMap?.();},
    holdPanel(){},
    openFilter(event:WechatMiniprogram.TouchEvent){const field=String(event.currentTarget.dataset.field),sets:Record<string,{title:string;options:string[];selected:number;subtitle?:string;descriptions?:string[]}>={scope:{title:'显示哪些观察',options:this.data.scopes,selected:this.data.scope,subtitle:'绿色为公开鸟讯，青蓝为私人观察，金色为收藏地点。收藏显示可独立关闭。',descriptions:['公开鸟讯及自己的观察；收藏按下方开关显示','审核通过的公开地图记录；收藏按下方开关显示','自己的私人观察与收藏地点']},period:{title:'观察日期',options:this.data.periods,selected:this.data.period,subtitle:'按观察日期筛选当前地图区域。'},origin:{title:'记录来源',options:this.data.origins,selected:this.data.origin,subtitle:'分别查看鸟友分享和外部公开鸟讯。',descriptions:['合并显示符合其他筛选条件的记录','来自羽迹用户的观察与公开分享','来自 iNaturalist 等外部来源']}};const set=sets[field];if(!set)return;this.closeSearch();this.setData({filterOpen:true,filterField:field,filterTitle:set.title,filterOptions:set.options,filterSelected:set.selected,filterDescriptions:set.descriptions||[],filterSubtitle:set.subtitle||''});this.triggerEvent('overlaychange',{open:true});},
    closeFilter(){if(!this.data.filterOpen)return;this.setData({filterOpen:false});this.triggerEvent('overlaychange',{open:false});},
    chooseFilter(event:Input){const field=this.data.filterField,value=Number(event.detail.value);if(!['scope','period','origin'].includes(field)||!Number.isInteger(value)||value<0||value>=this.data.filterOptions.length)return;this.closeFilter();this.filter({currentTarget:{dataset:{field}},detail:{value:String(value)}} as unknown as Input);},
    toggleBookmarks(event:WechatMiniprogram.CustomEvent<{value:boolean}>){const visible=typeof event.detail?.value==='boolean'?event.detail.value:!this.data.showBookmarks;saveBookmarksVisible(visible);this.setData({showBookmarks:visible});this.renderClusters(this.data._zoom||this.data.scale);},
    pinGesture(event:PinTouch){
      const state=this.data;
      if(!state._visible||!state.nativeActive||state.pinSaving)return;
      if(event.type==='touchcancel'||(event.touches?.length||0)>1){this.cancelPin();return;}
      const start=event.type==='longpress'||(event.type==='touchstart'&&state.pin);
      if(!start&&!state.pinHeld)return;
      const end=event.type==='touchend';
      const touch=end?event.changedTouches?.[0]:event.touches?.[0];
      const pin=touch&&pinPosition(touch.clientX,touch.clientY,state.nativeWidth,state.mapHeight,state.headerHeight);
      if(!pin&&!state.pin)return;
      if(start&&!state.pin&&state._moving){wx.showToast({title:'地图停稳后再拖动',icon:'none'});return;}
      this.setData({pin:pin||state.pin,pinHeld:!end});
    },
    finderPin(event:WechatMiniprogram.CustomEvent<PinTouch>){
      if(this.data.finderOpen)this.pinGesture(event.detail);
    },
    cancelPin(){
      pinRequests.delete(this);
      if(this.data.pin)this.setData({pin:null,pinHeld:false,pinSaving:false});
    },
    async confirmPin(){
      const pin=this.data.pin;
      if(!pin||this.data.pinHeld||this.data.pinSaving||!this.data._visible||!this.data.nativeActive)return;
      const request={};pinRequests.set(this,request);this.setData({pinSaving:true});
      const current=()=>pinRequests.get(this)===request&&this.data._visible&&this.data.nativeActive;
      try{
        const context=wx.createMapContext('field-map',this);
        if(typeof context.fromScreenLocation!=='function'){
          this.cancelPin();await this.saveMapPlace();return;
        }
        const point=await nativeDeadline<WechatMiniprogram.GetCenterLocationSuccessCallbackResult>(
          (success,fail)=>context.fromScreenLocation({x:pin.x,y:pin.y,success,fail}),2500,'地点读取超时','bookmark-point');
        if(!current())return;
        const {latitude,longitude}=point;
        if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw Error('无法读取该地点，请移动后重试。');
        const existing=readSavedPlaces().find(p=>Math.abs(p.latitude-latitude)<.00001&&Math.abs(p.longitude-longitude)<.00001);
        if(!existing)savePlace({latitude,longitude,name:'收藏点 '+latitude.toFixed(4)+' / '+longitude.toFixed(4),address:''});
        this.cancelPin();this.savedPin();
      }catch(error){
        if(!current())return;
        pinRequests.delete(this);this.setData({pinSaving:false});
        wx.showToast({title:error instanceof Error?error.message:'无法收藏，请重试或轻点书签选点',icon:'none'});
      }
    },
    async bookmarkOptions(){
      if(this.data.pin||!this.data._visible||!this.data.nativeActive)return;
      const {tapIndex}=await showAppActionSheet({
        title:'收藏地点',content:'也可以长按金色书签，直接拖到地图上。',
        itemList:['在地图上放置书签','搜索地点或地址'],
        descriptions:['拖动调整位置，点勾确认','打开地点选择器']
      });
      const d=this.data;
      if(!d._visible||!d.nativeActive||d.pin||![0,1].includes(tapIndex))return;
      if(tapIndex===1)return this.saveMapPlace();
      if(d._moving){wx.showToast({title:'请等地图停稳',icon:'none'});return;}
      const pin=pinPosition(d.nativeWidth/2,d.headerHeight+d.mapHeight/2,d.nativeWidth,d.mapHeight,d.headerHeight);
      if(!pin)return this.saveMapPlace();
      this.setData({pin,pinHeld:false});
    },
    savedPin(){
      saveBookmarksVisible(true);
      this.setData({showBookmarks:true});
      this.renderClusters(this.data._zoom||this.data.scale);
      if(this.data.finderOpen)this.setData({finderMarkers:this.withFinderPlaces(finderBase.get(this)||[])});
      wx.showToast({title:'已收藏地点',icon:'success',duration:1600});
    },
    withFinderPlaces(markers:any[]){
      finderBase.set(this,markers);
      if(!this.data.showBookmarks)return markers;
      const saved=savedTargets.get(this)||new BookmarkTargets();savedTargets.set(this,saved);
      const bookmarks=saved.assign(bookmarkMarkers(this.mapSavedPlaces(),[],this.data._zoom||this.data.scale));
      return [...markers,...bookmarks];
    },
    async saveMapPlace(){if(this.data.pin)return;try{const point=readMapView()||this.data;const choice=await wx.chooseLocation({latitude:point.latitude,longitude:point.longitude});savePlace({name:choice.name||'我的地点',address:choice.address||'',latitude:choice.latitude,longitude:choice.longitude});if(this.data._visible)this.savedPin();}catch(error){if(!/cancel/i.test(String((error as {errMsg?:string})?.errMsg||''))&&this.data._visible)this.setData({error:error instanceof Error?error.message:'未能收藏地点，请重试。'});}},

    suspend(){this.cancelPin();this.data._finderSeq++;this.data._finderMarkerSeq++;viewportWork.get(this)?.clear();clearTimeout(this.data._settleTimer);clearTimeout(this.data._gestureTimer);this.previewDragCancel();previews.get(this)?.close();resetSheetDrag(this);this.stopMapRipple();this.data._focusSeq++;this.closeFilter();this.data._iconSeq++;this.data._locationSeq++;this.data._tripSeq++;clearTimeout(this.data._watchTimer);this.data._watchTimer=0;hints.delete(this);this.data._centerKey='';this.data._touchActive=false;this.data._visible=false;this.data._moving=false;searches.get(this)?.close();this.data._viewRead++;this.data._seq++;this.data._recordSeq++;this.data._searchSeq++;clearTimeout(this.data._timer);clearTimeout(this.data._motionTimer);this.data._timer=0;this.data._motionTimer=0;this.setData({locating:false,nativeActive:false,mapMoving:false,loading:false,recordsLoading:false,searching:false,matches:[],searchError:'',searchActive:false,mapPreview:null,previewState:'loading'});},
    watchViewport(){
      if(!this.data._visible||this.data._watchTimer)return;
      // Keep the phone watchdog for missed native region events. In DevTools,
      // check once after entry or interaction instead of forever on a still map.
      const repeat=!isSimulator();
      this.data._watchTimer=setTimeout(()=>{
        this.data._watchTimer=0;
        if(!this.data._visible)return;
        void this.updateViewport(false).catch(error=>faultSummary('map-watch',error)).finally(()=>{if(repeat)this.watchViewport();});
      },2500);
    },
    mapSavedPlaces(){try{return readSavedPlaces();}catch{return [];}},
    markerIcons(){let cache=icons.get(this);if(!cache){cache=new MapIconCache(()=>getCanvas(this,'#map-marker-canvas',96,96),path=>{try{wx.getFileSystemManager().unlink({filePath:path,fail:()=>{}});}catch{}});icons.set(this,cache);}return cache;},
    renderClusters(scale:number){
      const version=++this.data._iconSeq;
      const groups=spacedClusters(this.data._groups,scale),registry=targets.get(this)||new MapTargets();
      targets.set(this,registry);
      const ids=registry.assign(groups,cellQueries.get(this)||this.data._query,scale);
      const cache=this.markerIcons();
      const kind=birdFrame(this.data.species?this.data.speciesLabel:'');
      const frame=(visibility:string)=>mapIconVariant(visibility,this.data.uiTheme).replace(/^(public|private)/,'$1-'+kind);
      const saved=savedTargets.get(this)||new BookmarkTargets();savedTargets.set(this,saved);
      const bookmarks=saved.assign(bookmarkMarkers(this.data.showBookmarks?this.mapSavedPlaces():[],groups,scale,this.data.rotate,this.data.skew));
      const project=()=>[...groups.map((group,index)=>countIcon(
        {...clusterMarker(group,index,scale,this.data.uiTheme),id:ids[index]},group.count,
        cache.get(group.count,frame(group.visibility||'public')))),...bookmarks];
      const markers=project();
      if(JSON.stringify(markers)!==JSON.stringify(this.data.markers))this.setData({markers});
      const current=()=>this.data._visible&&version===this.data._iconSeq;
      for(const visibility of ['public','private']){
        const variant=frame(visibility),counts=groups.filter(g=>(g.visibility||'public')===visibility).map(g=>g.count);
        if(counts.some(n=>!cache.get(n,variant)))void cache.prepare(counts,variant,current).then(()=>{
          if(current())this.setData({markers:project()});
        }).catch(()=>{/* Keep the readable fallback on canvas failure. */});
      }
    },
    explainMarkers(){void showAppModal({title:'怎样看地图',content:'数字是当前位置的观察记录数，放大地图可拆分相邻地点。绿色表示公开鸟讯，蓝色表示仅自己可见。鸟饰随筛选的鸟种和记录分组变化，不代表稀有程度。',showCancel:false,confirmText:'知道了'});},
    resizeMap(){if(this.data.pin)this.cancelPin();panelGestures.get(this)?.cancel();previewTouches.delete(this);const box=layout(),panes=mapPanes(box.width,box.height,this.data.filtersExpanded);this.setData({previewDragStyle:'',sheetDragStyle:'',headerHeight:box.headerHeight,...panes,filtersExpanded:panes.compact&&this.data.filtersExpanded,searchHeight:speciesResultsHeight(this.data.matches.length,this.data.searchMore,speciesResultsSpace(panes.mapHeight,panes.toolbarHeight,panes.tiny))});this.sizeRecords?.();this.centerMap?.();},
    sizeRecords(){const panes=mapPanes(wx.getWindowInfo().windowWidth,this.data.fieldHeight);this.setData(this.data.wide?{sheetHeight:panes.sheetHeight,listHeight:panes.listHeight}:recordPane(panes.sheetHeight,this.data.sheetHeaderHeight,this.data.selected.length,!!this.data.cursor,this.data.recordsLoading));},
    centerMap(){
      if(this.data.finderOpen||!this.data.nativeActive||!this.data._visible||typeof wx.getWindowInfo!=='function')return;
      const width=wx.getWindowInfo().windowWidth,side=this.data.wide&&!!(this.data.detailId||this.data.listOpen&&!this.data.sheetCollapsed),right=side?this.data.drawerWidth+16:0;
      const top=(this.data.compact?8:16)+this.data.toolbarHeight;
      const lower=this.data.listOpen?(this.data.sheetCollapsed?this.data.collapsedSheetHeight:this.data.sheetHeight):this.data.previewCollapsed?this.data.collapsedDockHeight:this.data.dockHeight;
      const bottom=side?0:lower;
      const offset=mapCenterOffset(width,this.data.mapHeight,top,bottom,right);
      const key=offset.join(',');if(key===this.data._centerKey)return;this.data._centerKey=key;settling.set(this,Date.now()+400);
      nativeEffect(fail=>wx.createMapContext('field-map',this).setCenterOffset?.({offset,fail}),'map-center-offset');
    },
    focusMap(point:Focus,fromChooser=false){
      if(!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude)||Math.abs(point.latitude)>90||Math.abs(point.longitude)>180)return;
      settling.set(this,Date.now()+550);this.centerMap?.();hints.delete(this);this.data._viewRead++;this.data._seq++;this.data._viewKey='';
      const focus={...point,until:Date.now()+5000};
      focuses.set(this,focus);
      this.data._zoom=point.scale;
      this.startMapRipple(point);
      saveMapView({latitude:point.latitude,longitude:point.longitude,scale:point.scale});
      this.setData({latitude:point.latitude,longitude:point.longitude,scale:point.scale,focusLabel:point.label},()=>{
        const move=()=>{if(!this.data._visible||focuses.get(this)!==focus)return;
        // Row/preview locations already set the map's center and scale together.
        // A second native camera move can reset the zoom and race the data binding.
        const map=wx.createMapContext('field-map',this);if(fromChooser)nativeEffect(fail=>map.moveToLocation?.({latitude:point.latitude,longitude:point.longitude,fail,complete:()=>this.queueLoad(0)}),'map-move');this.watchViewport();this.queueLoad(0);};
        if(wx.nextTick)wx.nextTick(move);else move();
      });
    },
    async focusRecord(event:WechatMiniprogram.TouchEvent){
      if(this.data.previousRegion)return;
      const row=this.data.selected.find(item=>item.id===event.currentTarget.dataset.id);if(!row?.displayLocation)return;
      const token=++this.data._focusSeq;this.setData({focusedRecordId:row.id,locatePulse:this.data.locatePulse+1,recordFocusLocked:true,recordAnchor:''});
      let scale=hints.get(this)?.scale??readMapView()?.scale??this.data._zoom??this.data.scale;
      try{const actual=await nativeDeadline<number>((resolve,reject)=>wx.createMapContext('field-map',this).getScale({success:value=>resolve(value.scale),fail:reject}),1200,'地图倍率读取超时','map-locate-scale');if(Number.isFinite(actual)&&actual>=3&&actual<=20)scale=actual;}catch{/* Preserve the last observed scale if native callbacks are unavailable. */}
      if(!this.data._visible||token!==this.data._focusSeq||this.data._moving||!this.data.selected.some(r=>r.id===row.id))return;
      this.focusMap({...row.displayLocation,scale,label:(row.placeName||row.speciesName)+' · '+(row.visibility==='private'?'我的拍摄点':row.precisionLabel||'公开区域，非精确拍摄点'),id:row.id,until:0});
      const anchor=()=>{if(this.data._visible&&token===this.data._focusSeq)this.setData({recordAnchor:'map-record-'+this.data.selected.findIndex(item=>item.id===row.id)});};if(wx.nextTick)wx.nextTick(anchor);else anchor();
    },
    startMapRipple(point:{latitude:number;longitude:number;id?:string}){
      this.stopMapRipple();
      const row=this.data.selected.find(item=>item.id===point.id)||(this.data.mapPreview?.id===point.id?this.data.mapPreview:null);
      // A dark app can still be drawing on Tencent's default light layer.
      const palette=mapPalette(this.data.mapStyleDark?'dark':'light');
      ripples.set(this,{latitude:point.latitude,longitude:point.longitude,started:Date.now(),
        color:row?.visibility==='private'?palette.privateRipple:palette.ripple,
        background:this.data.mapStyleDark?'#14261e':'#fafbf5'});
      this.paintMapRipple();
    },
    paintMapRipple(){const effect=ripples.get(this);if(!effect||!this.data._visible)return;const circles=mapRippleCircles(effect,Date.now(),hints.get(this)?.scale??this.data._zoom??this.data.scale);this.setData({circles});if(!circles.length){ripples.delete(this);this.data._rippleTimer=0;return;}this.data._rippleTimer=setTimeout(()=>this.paintMapRipple(),90);},
    stopMapRipple(){clearTimeout(this.data._rippleTimer);this.data._rippleTimer=0;ripples.delete(this);if(this.data.circles?.length)this.setData({circles:[]});},
    releaseRecordFocus(){this.stopMapRipple();this.data._focusSeq++;this.setData({focusedRecordId:'',recordFocusLocked:false,recordAnchor:''});},
    query(){let query=searches.get(this);if(!query){query=speciesSearch(state=>{if(this.data._visible)this.setData({...state,searchHeight:speciesResultsHeight(state.matches.length,state.searchMore,speciesResultsSpace(this.data.mapHeight,this.data.toolbarHeight,this.data.tiny))});});searches.set(this,query);}return query;},
    moreSpecies(){void this.query().more();},
    closeSearch(){const active=this.data.searchActive||this.data.searching;this.setData({searchActive:false});searches.get(this)?.close();this.data._searchSeq++;this.setData({matches:[],searching:false,searchError:''});if(active)nativeEffect(fail=>wx.hideKeyboard?.({fail}),'hide-keyboard');},
    clearSpecies(){this.closeSearch();this.closeList();this.setData({species:'',keyword:'',speciesLabel:'所有鸟种'});void this.load();},
    returnToPreview(){this.closeList();this.expandPreview();},
    closeList(){resetSheetDrag(this);this.releaseRecordFocus();this.data._recordSeq++;this.setData({listOpen:false,restoredSheet:false,sheetCollapsed:false,selected:[],cursor:'',recordsLoading:false,previousRegion:false,recordsError:''});this.centerMap?.();this.refreshPreview();},
    expandList(){if(this.panelGesture().consumesTap())return;const locked=this.data.recordFocusLocked;this.releaseRecordFocus();if(locked){this.data._bounds={};this.openListPanel();this.setData({listTitle:'本区域观察'});void this.showRecords(false);return;}if(this.data.sheetCollapsed)this.openListPanel();else this.collapseList();},
    retryRecords(){if(this.data.error&&!Object.keys(this.data._bounds).length)void this.load();else void this.showRecords(false);},
    findBirds(){this.openFinder();},
    async openFinder(intent:FindBirdIntent={}){const sequence=++this.data._finderSeq;let point=intent.point||departurePoint(readMapView()||this.data)||{latitude:this.data.latitude,longitude:this.data.longitude};
      if(!intent.point)try{const actual=await nativeDeadline<WechatMiniprogram.GetCenterLocationSuccessCallbackResult>((resolve,reject)=>wx.createMapContext('field-map',this).getCenterLocation({success:resolve,fail:reject}),1200,'地图中心暂未读取','finder-open-center');point=departurePoint(actual)||point;}catch{/* Retain the explicitly labelled last settled map center. */}
      if(!this.data._visible||sequence!==this.data._finderSeq)return;this.closeSearch();this.closeList();this.cancelPin();this.setData({finderOpen:true,finderIntent:{...intent,point},finderMarkers:this.withFinderPlaces([]),finderCircles:[],finderPolygons:[]});},
    finderChooseOrigin(event:WechatMiniprogram.CustomEvent<{kind:string;point:{latitude:number;longitude:number}}>){
      if(!this.data.finderOpen||finderChoices.has(this))return;const choice={};finderChoices.set(this,choice);
      const finish=(point:{latitude:number;longitude:number;name?:string})=>{if(finderChoices.get(this)!==choice||!this.data.finderOpen)return;finderChoices.delete(this);const valid=departurePoint(point);if(!valid)return;const label=event.detail.kind==='gps'?'我的位置':point.name||'手动选点';this.setData({finderIntent:{...this.data.finderIntent,point:valid,originLabel:label},...valid});if(this.data._visible)this.selectComponent('#bird-finder')?.setOrigin(valid,label);};
      const fail=(error:unknown)=>{if(finderChoices.get(this)!==choice)return;finderChoices.delete(this);if(this.data._visible&&!/cancel/i.test(String((error as {errMsg?:string})?.errMsg)))this.selectComponent('#bird-finder')?.setData({notice:'检索中心未能取得。'});};
      // Native location selection legitimately hides the page; the parent retains its result.
      try{if(event.detail.kind==='gps')wx.getLocation({type:'gcj02',success:finish,fail});else if(event.detail.kind==='manual')wx.chooseLocation({...event.detail.point,success:finish,fail});else finderChoices.delete(this);}catch(error){fail(error);}
    },
    async finderOrigin(){const sequence=++this.data._finderSeq;try{const actual=await nativeDeadline<WechatMiniprogram.GetCenterLocationSuccessCallbackResult>((resolve,reject)=>wx.createMapContext('field-map',this).getCenterLocation({success:resolve,fail:reject}),1200,'地图中心暂未读取','finder-current-center');const point=departurePoint(actual);if(this.data._visible&&this.data.finderOpen&&sequence===this.data._finderSeq&&point){this.setData({finderIntent:{...this.data.finderIntent,point,originLabel:'选定的地图中心'}});this.selectComponent('#bird-finder')?.setOrigin(point,'选定的地图中心');}}catch{if(this.data._visible&&this.data.finderOpen&&sequence===this.data._finderSeq)this.selectComponent('#bird-finder')?.setData({notice:'地图中心暂未取得。'});}},
    resumeFinder(){const intent=takeFindBirdIntent();if(intent)this.openFinder(intent);},
    finderClose(){this.cancelPin();finderBase.delete(this);settling.set(this,Date.now()+450);finderChoices.delete(this);this.data._finderSeq++;this.data._finderMarkerSeq++;this.setData({finderOpen:false,finderMarkers:[],finderCircles:[],finderPolygons:[]});this.centerMap?.();this.queueLoad(0);},
    finderChange(event:WechatMiniprogram.CustomEvent<{markers:any[];circles:any[];polygons?:any[];counts?:number[]}>){
      const version=++this.data._finderMarkerSeq,{markers,circles,polygons=[],counts=[]}=event.detail,cache=this.markerIcons(),variant=mapIconVariant('public',this.data.uiTheme).replace('public','public-finder');
      const project=()=>markers.map((marker,i)=>{if(!counts[i])return marker;const path=cache.get(counts[i],variant);
        return path&&marker.callout?.content===counts[i]+' 条'?countIcon(marker,counts[i],path):marker;});
      this.setData({finderMarkers:this.withFinderPlaces(project()),finderCircles:circles,finderPolygons:polygons});
      if(counts.some(count=>!cache.get(count,variant)))void cache.prepare(counts,variant).then(()=>{if(this.data._visible&&this.data.finderOpen&&version===this.data._finderMarkerSeq)this.setData({finderMarkers:this.withFinderPlaces(project())});}).catch(()=>{/* The high-contrast native count callout remains available. */});
    },
    finderFocus(event:WechatMiniprogram.CustomEvent<{latitude:number;longitude:number;points?:Array<{latitude:number;longitude:number}>}>){
      const point=departurePoint(event.detail);if(!point||this.data.pin||!this.data.finderOpen||!this.data._visible)return;
      const token=++this.data._finderSeq,points=(event.detail.points||[]).filter(p=>departurePoint(p));
      const current=()=>this.data._visible&&this.data.finderOpen&&!this.data.pin&&token===this.data._finderSeq;
      const focus=()=>{if(current()){settling.set(this,Date.now()+500);this.setData(point);}};
      const finder=this.selectComponent('#bird-finder');if(!finder?.createSelectorQuery){focus();return;}
      finder.createSelectorQuery().select('.finder').boundingClientRect().select('.finder-top').boundingClientRect().select('.finder-bottom').boundingClientRect().exec((rows:any[])=>{
        if(!current())return;
        if(rows?.length!==3||rows.some(row=>!row)){focus();return;}
        const frame=rows[0],top=rows[1],bottom=rows[2],height=frame.height,width=frame.width,sideBySide=top.right<bottom.left;
        // nextTick can run during the 260 ms fold. The compact panel ends at
        // 48 px, even if the native selector still reports its expanded height.
        const topEdge=(finder.data as {topFolded?:boolean}|undefined)?.topFolded && Number.isFinite(top.top)?Math.min(top.bottom,top.top+48):top.bottom;
        const padding=sideBySide?[16,Math.max(16,frame.right-bottom.left+8),16,16]:[Math.max(16,topEdge-frame.top+8),20,Math.max(16,frame.bottom-bottom.top+8),20];
        if(height-padding[0]-padding[2]<30||width-padding[1]-padding[3]<30){focus();return;}
        const map=wx.createMapContext('field-map',this);
        // A single result must use the gap left by the live finder panels.
        // includePoints already accounts for padding when fitting an area.
        const offset=points.length>1?[.5,.5]:mapCenterOffset(width,height,padding[0],padding[2],padding[1]-padding[3]);
        const key=offset.join(',');
        settling.set(this,Date.now()+550);
        if(key!==this.data._centerKey&&map.setCenterOffset){
          this.data._centerKey=key;
          nativeEffect(fail=>map.setCenterOffset({offset,fail}),'finder-center');
        }
        if(points.length<2||!map.includePoints){focus();return;}
        nativeEffect(fail=>map.includePoints({points,padding,fail}),'finder-include-points',focus);
      });
    },
    async planTrip(){
      const token=++this.data._tripSeq;let deadline=0;
      try{
        const map=wx.createMapContext('field-map',this);
        const center=await Promise.race([nativeDeadline<WechatMiniprogram.GetCenterLocationSuccessCallbackResult>((resolve,reject)=>map.getCenterLocation({success:resolve,fail:reject}),1800,'地图中心读取超时','map-center'),new Promise<never>((_resolve,reject)=>{deadline=setTimeout(()=>reject(new Error('native map read timeout')),1800);})]);
        if(!this.data._visible||token!==this.data._tripSeq)return;
        const point=departurePoint(center);
        if(!point)throw new Error('invalid map centre');
        const {latitude,longitude}=point;
        navigate({url:`/travel/trip/index?lat=${latitude}&lon=${longitude}&species=${encodeURIComponent(this.data.species)}&label=${encodeURIComponent(this.data.speciesLabel)}&place=${encodeURIComponent(this.data.focusLabel||'')}`});
      }catch{if(this.data._visible&&token===this.data._tripSeq)navigate({url:'/travel/trip/index'});}finally{clearTimeout(deadline);}
    },
    load(){if(this.data.finderOpen)return Promise.resolve();
      previews.get(this)?.close();
      this.data._ready=true;
      clearTimeout(this.data._timer);this.data._timer=0;
      return this.updateViewport(true);
    },
    updateViewport(force:boolean){
      return this.readViewport(force).catch(error=>{faultSummary('map-viewport',error);if(this.data._visible)this.setData({loading:false,dirty:true,error:'地图读取失败。'});});
    },
    async readViewport(force:boolean){
      if(!this.data._visible)return;
      const read=++this.data._viewRead;
      let seq=0;
      try{
        let work=viewportWork.get(this);if(!work){work=new MapViewportWork<NativeViewport>();viewportWork.set(this,work);}
        const viewport=await work.read(()=>{
          const map=wx.createMapContext('field-map',this);
          let deadline:ReturnType<typeof setTimeout>=0;
          return Promise.race([Promise.all([
          nativeDeadline<WechatMiniprogram.GetRegionSuccessCallbackResult>((resolve,reject)=>map.getRegion({success:resolve,fail:reject}),1800,'地图区域读取超时','map-region'),
          nativeDeadline<number>((resolve,reject)=>map.getScale({success:value=>resolve(value.scale),fail:reject}),1800,'地图倍率读取超时','map-scale'),
          nativeDeadline<{latitude:number;longitude:number}|null>((resolve,reject)=>typeof map.getCenterLocation==='function'?map.getCenterLocation({success:resolve,fail:reject}):resolve(null),1800,'地图中心读取超时','map-center').catch(()=>null)
          ]),new Promise<never>((_resolve,reject)=>{deadline=setTimeout(()=>reject(new Error('native map read timeout')),1800);})]).finally(()=>clearTimeout(deadline));
        });
        if(read!==this.data._viewRead||!this.data._visible)return;
        const focus=focuses.get(this);
        if(focus&&viewport[2]&&(Math.abs(viewport[2].latitude-focus.latitude)>.003||Math.abs(viewport[2].longitude-focus.longitude)>.003)){
          if(Date.now()<focus.until)return;focuses.delete(this);this.setData({error:'地图移动失败。'});return;
        }
        if(focus)focuses.delete(this);
        const hint=hints.get(this),region=hint?.region||viewport[0],scale=hint?.scale??viewport[1],center=hint?.center||viewport[2];
        if(hint&&Math.abs(viewport[1]-scale)<.001)hints.delete(this);
        if(this.data._groups.length&&scale!==this.data._zoom)this.renderClusters(scale);
        if(center)saveMapView({...center,scale});
        const dates=mapDateRange(this.data.period,beijingDate());const data={minLatitude:region.southwest.latitude,minLongitude:region.southwest.longitude,
          maxLatitude:region.northeast.latitude,maxLongitude:region.northeast.longitude,coordinateSystem:'GCJ-02',scope:['all','public','mine'][this.data.scope],
          origin:['all','local','external'][this.data.origin],speciesId:this.data.species,...dates};
        const zoom=Math.max(3,Math.min(20,Math.round(scale)));
        const key=JSON.stringify({...data,zoom});
        if(!force&&key===this.data._viewKey){
          this.refreshPreview();
          // Even a gesture ending at the same coordinates restores the sheet.
          if(!this.data.recordFocusLocked&&this.data.listOpen&&!this.data._moving&&(this.data._recordRefresh||this.data._restoreExpanded&&this.data.sheetCollapsed)&&!this.data.recordsLoading){
            this.data._recordRefresh=false;
            this.data._bounds={};this.setData({listTitle:'本区域观察'});void this.showRecords(false);
          }
          return;
        }
        this.data._viewKey=key;
        seq=++this.data._seq;
        this.data._query=data;this.data._zoom=scale;
        if(!this.data.listOpen&&!this.data._moving)previews.get(this)?.schedule(data);
        this.setData({loading:true,dirty:true,error:''});
        if(!this.data.recordFocusLocked&&this.data.listOpen&&!Object.keys(this.data._bounds).length){this.data._recordRefresh=false;this.setData({listTitle:'本区域观察'});void this.showRecords(false);}
        const res=await api(observations,'GET',{...data,zoom});
        if(seq!==this.data._seq)return;
        this.data._groups=res.clusters.map((group:Cluster)=>({...group,...(this.data.scope===2?{visibility:'private' as const}:{})}));cellQueries.set(this,data);
        this.renderClusters(scale);
        this.setData({total:res.total,dirty:false});this.refreshPreview();
      }catch{
        if(seq ? seq===this.data._seq : read===this.data._viewRead){
          if(!seq){
            this.data._seq++;
            if(this.data.previousRegion&&!this.data.recordsLoading){
              this.data._recordSeq++;
              this.setData({previousRegion:false,selected:[],listTotal:0,cursor:'',recordsError:'视野读取失败，请重新加载。'});
            }
          }
          previews.get(this)?.close();this.setData({loading:false,dirty:true,mapPreview:null,previewState:'error',error:'地图记录加载失败，请重试。'});
        }
      }finally{if(seq&&seq===this.data._seq)this.setData({loading:false});}
    },
    queueLoad(delay=100){
      if(!this.data._visible||this.data._timer)return;
      // Throttle, do not debounce: native 'updated' events must not postpone
      // the viewport read indefinitely while zooming or rendering markers.
      this.data._timer=setTimeout(()=>{this.data._timer=0;void this.updateViewport(false);},delay);
    },
    pollMotion(){
      if(!this.data._moving||!this.data._visible)return;
      this.queueLoad(0);
      this.data._motionTimer=setTimeout(()=>this.pollMotion(),160);
    },
    resetPerspective(){this.setData({initialBearing:0,initialTilt:0,rotate:0,skew:0});},
    moved(event:WechatMiniprogram.CustomEvent){
      if(!this.data._ready||!this.data._visible)return;
      const type=event.detail?.type||event.type,cause=event.detail?.causedBy||(event as unknown as {causedBy?:string}).causedBy;
      const detail=event.detail||{},reported=Number(detail.scale);
      if(type==='begin')hints.delete(this);
      if(Number.isFinite(reported)&&reported>=3&&reported<=20){
        const region=detail.region,center=detail.centerLocation;
        hints.set(this,{scale:reported,...(region?{region}:{}),...(center?{center}:{})});
        this.data._zoom=reported;const last=readMapView();saveMapView({latitude:center?.latitude??last?.latitude??this.data.latitude,longitude:center?.longitude??last?.longitude??this.data.longitude,scale:reported});
        if(this.data._groups.length)this.renderClusters(reported);
      }
      if(type==='begin'){
        if(this.panelGesture().active()||this.panelGesture().consumesTap())return;
        const userMove=['drag','scale','gesture','rotate','skew'].includes(cause||'');
        if(cause==='update'||(!userMove&&(!this.data._touchActive||this.data.searchActive||Date.now()<(settling.get(this)||0))))return;
        if(this.data._moving)return;
        if(userMove){this.data._focusSeq++;this.closeSearch();if(this.data.finderOpen){this.data._finderSeq++;this.selectComponent?.('#bird-finder')?.explore?.(true);}}
        if(!(focuses.get(this)?.until&&Date.now()<focuses.get(this)!.until)||userMove){
          focuses.delete(this);this.setData({focusLabel:''});
          previews.get(this)?.close();this.setData({mapMoving:true,previewCollapsed:true});
          this.data._moving=true;this.data._viewRead++;this.data._seq++;this.data._viewKey='';this.data._recordSeq++;
          if(this.data.listOpen){if(!this.data.recordFocusLocked)this.data._bounds={};this.setData({previousRegion:!this.data.recordFocusLocked&&!!this.data.selected.length,mapMoving:true,sheetCollapsed:true,recordsLoading:false,...(!this.data.recordFocusLocked?{listTitle:'本区域观察',cursor:''}:{})});}
          clearTimeout(this.data._settleTimer);clearTimeout(this.data._gestureTimer);this.data._gestureTimer=setTimeout(()=>this.recoverMotion(),1800);clearTimeout(this.data._motionTimer);this.pollMotion();
        }
      }else if(type==='end'){
        const rotate=Number(detail.rotate),skew=Number(detail.skew);
        const angle=Number.isFinite(rotate)?((rotate%360)+360)%360:this.data.rotate,tilt=Number.isFinite(skew)?Math.max(0,Math.min(60,skew)):this.data.skew;
        // Observations only. Echoing native fractional rotation/tilt into
        // bound camera attributes can cause another regionchange on phones.
        const changed=angle!==this.data.rotate||tilt!==this.data.skew;
        this.data.rotate=angle;this.data.skew=tilt;
        if(changed&&this.data.showBookmarks&&this.data._groups.length)this.renderClusters(this.data._zoom);
        if(this.data._moving&&cause==='update')return;
        if(this.data._moving)this.finishMotion();else this.queueLoad(0);
      }else if(hints.has(this))this.queueLoad(0);
    },
    mapTouchStart(){this.data._touchActive=true;},
    mapTouchEnd(){this.data._touchActive=false;if(this.data._moving)this.finishMotion();else if(isSimulator()){this.queueLoad(0);this.watchViewport();}},
    recoverMotion(){if(!this.data._visible)return;if(this.data._touchActive){this.data._gestureTimer=setTimeout(()=>this.recoverMotion(),1200);return;}this.finishMotion();},
    finishMotion(){
      if(!this.data._visible)return;
      this.data._touchActive=false;this.data._moving=false;clearTimeout(this.data._gestureTimer);clearTimeout(this.data._motionTimer);this.data._motionTimer=0;
      if(this.data.finderOpen)this.selectComponent?.('#bird-finder')?.explore?.(false);
      this.setData({mapMoving:false,...(this.data._restoreExpanded?{sheetCollapsed:false,previewCollapsed:false}:{})});
      clearTimeout(this.data._timer);this.data._timer=0;this.data._viewRead++;
      if(this.data.listOpen&&!this.data.recordFocusLocked){this.data._bounds={};this.data._recordRefresh=true;}
      this.centerMap?.();this.refreshPreview();this.queueLoad(0);
    },
    mapUpdated(){
      // Native render events also fire for our own overlays/circles. They are not gestures.
      if(this.data._ready&&this.data._visible&&!this.data.error&&!ripples.has(this)&&Date.now()-this.data._lastMapUpdate>1000){this.data._lastMapUpdate=Date.now();this.queueLoad();}
    },
    filter(event:Input){const key=event.currentTarget.dataset.field;this.closeList();this.setData({[key]:Number(event.detail.value)});void this.load();},
    input(event:Input){this.setData({keyword:event.detail.value});this.query().input(event.detail.value);},
    search(){if(!this.data.keyword.trim()){this.clearSpecies();return;}return this.query().search(this.data.keyword);},
    species(event:WechatMiniprogram.TouchEvent){this.closeSearch();this.closeList();this.setData({species:event.currentTarget.dataset.id,speciesLabel:event.currentTarget.dataset.name,keyword:event.currentTarget.dataset.id?event.currentTarget.dataset.name:''});void this.load();},
    openSavedMarkers(places:Array<ReturnType<typeof readSavedPlaces>[number]>,offset=0){
      if(!places.length||!this.data._visible)return;
      const focus=(place:ReturnType<typeof readSavedPlaces>[number])=>{if(this.data._visible)this.focusMap({...place,scale:this.data._zoom||this.data.scale,label:'收藏 · '+place.name,until:0});};
      if(places.length===1){focus(places[0]);return;}
      const page=places.slice(offset,offset+5),more=offset+5<places.length;
      nativeEffect(fail=>showAppActionSheet({itemList:[...page.map(place=>place.name),...(more?['更多收藏地点…']:[])],success:reply=>{if(reply.tapIndex<page.length)focus(page[reply.tapIndex]);else if(more)this.openSavedMarkers(places,offset+5);},fail}),'map-bookmark-menu');
    },
    marker(event:WechatMiniprogram.CustomEvent<{markerId:number|string}>){if(this.data.pin)return;
      if(!this.data._visible||!this.data.nativeActive)return;
      const saved=savedTargets.get(this)?.get(Number(event.detail.markerId));if(saved){if(this.data.showBookmarks){
        if(this.data.finderOpen)wx.showToast({title:saved[0].name,icon:'none'});
        else this.openSavedMarkers(saved);
      }return;}
      if(this.data.finderOpen){this.selectComponent('#bird-finder')?.selectMarker(Number(event.detail.markerId));return;}
      this.releaseRecordFocus();
      const target=targets.get(this)?.get(event.detail.markerId);
      if(!target)return;
      const {group,query,zoom}=target;
      this.startMapRipple(group);
      this.closeSearch();
      const {minLatitude,maxLatitude,minLongitude,maxLongitude}=group;
      this.data._restoreExpanded=true;this.data._recordQuery=query;this.data._bounds={minLatitude,maxLatitude,minLongitude,maxLongitude};
      this.setData({listOpen:true,sheetCollapsed:false,mapMoving:false,listTotal:group.count,listTitle:'此位置观察'});void this.showRecords(false,true,zoom>=20?group:undefined);
      if(zoom<20 && (group.minLatitude!==group.maxLatitude||group.minLongitude!==group.maxLongitude)){
        hints.delete(this);
        const map=wx.createMapContext('field-map',this);
        const top=this.data.toolbarHeight+(this.data.compact?8:16)+22;
        const bottom=this.data.wide?22:Math.max(22,Math.min(this.data.sheetHeight+22,this.data.mapHeight-top-40));
        const fallback=()=>this.setData({latitude:group.latitude,longitude:group.longitude,scale:Math.min(20,zoom+2)},()=>this.queueLoad());
        if(typeof map.includePoints==='function')nativeEffect(fail=>map.includePoints({points:[{latitude:minLatitude,longitude:minLongitude},{latitude:maxLatitude,longitude:maxLongitude}],padding:[top,this.data.wide?this.data.drawerWidth+32:36,bottom,36],fail,complete:()=>this.queueLoad()}),'map-include-points',fallback);
        else fallback();
      }
    },
    async showRecords(append:boolean,marker=false,point?:{latitude:number;longitude:number}){
      const owner=sessionRevision();
      if(append&&(this.data.previousRegion||owner!==this.data._rowsOwner))return;
      if(append&&this.data.recordsLoading)return;
      if(!append&&!marker&&!Object.keys(this.data._bounds).length)this.data._recordQuery=this.data._query;
      // Keep the last settled layer while panning. A marker, filter or account change
      // is a different selection. Previous rows remain labelled and cannot be opened.
      const seq=++this.data._recordSeq;
      const keep=!marker&&!append&&owner===this.data._rowsOwner&&this.data.selected.length>0;
      this.data._rowsOwner=owner;
      this.setData({recordsLoading:true,previousRegion:keep,listOpen:true,recordsError:'',
        ...(!append?{cursor:'',...(!keep?{selected:[]}: {})}: {})});
      try{const res=await api(observations,'GET',{...this.data._recordQuery,...this.data._bounds,sort:'recent',cursor:append?this.data.cursor:'',limit:60});
        if(seq!==this.data._recordSeq||!this.data._visible)return;
        if(owner!==sessionRevision()){this.closeList();return;}
        const items=res.items.map((row:Pin)=>mapRecordView(row));
        this.setData({previousRegion:false,recordOrder:res.sort||'collected',orderingNotice:res.sort==='recent'?'':'当前服务仍按收录时间返回，本批已按观察日期整理；完整日期排序需更新服务。',selected:(append?Array.from(new Map(this.data.selected.concat(items).map((row:Pin)=>[row.id,row])).values()):items).sort((a:Pin,b:Pin)=>(b.date||'').localeCompare(a.date||'')),cursor:res.nextCursor,listTotal:res.total??this.data.listTotal,...(!this.data._moving?{sheetCollapsed:!this.data._restoreExpanded}:{})});
      }catch{if(seq===this.data._recordSeq&&this.data._visible){if(owner!==sessionRevision()){this.closeList();return;}this.setData({previousRegion:false,...(!append?{selected:[],listTotal:0}:{}),recordsError:'记录加载失败，请重试。',...(!this.data._moving?{sheetCollapsed:!this.data._restoreExpanded}:{})});}}finally{if(seq===this.data._recordSeq&&this.data._visible){this.setData({recordsLoading:false});this.sizeRecords();this.centerMap?.();
        // Wait for the final row count before centring a single location.
        const {minLatitude,maxLatitude,minLongitude,maxLongitude}=this.data._bounds;
        const focus=point||(minLatitude===maxLatitude&&minLongitude===maxLongitude&&typeof minLatitude==='number'&&typeof minLongitude==='number'?{latitude:minLatitude,longitude:minLongitude}:null);
        if(marker&&focus&&!this.data._moving&&this.data.nativeActive&&this.data.listOpen&&!this.data.sheetCollapsed){
          settling.set(this,Date.now()+500);
          nativeEffect(fail=>wx.createMapContext('field-map',this).moveToLocation?.({latitude:focus.latitude,longitude:focus.longitude,fail}),'map-pin-center');
        }
      }}
    },
    more(){if(this.data.cursor&&!this.data.recordsLoading)void this.showRecords(true);},
    list(){this.releaseRecordFocus();if(this.data.listOpen){this.closeList();return;}this.closeSearch();this.data._restoreExpanded=true;this.data._bounds={};this.setData({previewCollapsed:false,sheetCollapsed:false,listTotal:this.data.total,listTitle:'本区域观察'});void this.showRecords(false);},
    openDetail(screen:string,id:string){if(!id)return;this.closeSearch();if(!this.data.wide&&!this.data.detailId){hub(screen,id);return;}const stack=this.data.detailStack.concat({screen,id});this.setData({detailStack:stack,detailScreen:screen,detailId:id});this.centerMap?.();},
    inspectorOpen(event:WechatMiniprogram.CustomEvent<{screen:string;id:string}>){this.openDetail(event.detail.screen,event.detail.id);},
    backDetail(){const stack=this.data.detailStack.slice(0,-1),last=stack[stack.length-1];this.setData({detailStack:stack,detailScreen:last?.screen||'',detailId:last?.id||''});this.centerMap?.();},
    closeDetail(){this.setData({detailStack:[],detailScreen:'',detailId:''});this.centerMap?.();},
    inspectorLocate(event:WechatMiniprogram.CustomEvent<{point:{latitude:number;longitude:number};label:string;scope:number}>){this.closeDetail();this.setData({scope:event.detail.scope});this.focusMap({...event.detail.point,label:event.detail.label,scale:readMapView()?.scale??this.data.scale,until:0});},
    guide(event:WechatMiniprogram.TouchEvent){if(this.data.previousRegion)return;this.openDetail('species',event.currentTarget.dataset.id||this.data.species);},
    go(event:WechatMiniprogram.TouchEvent){if(this.data.previousRegion)return;this.openDetail('record',event.currentTarget.dataset.id);},
    async position(){
      if(this.data.locating)return;const token=++this.data._locationSeq;this.setData({locating:true,error:''});
      try{const point=await nativeDeadline<WechatMiniprogram.GetLocationSuccessCallbackResult>((resolve,reject)=>{
        const result=wx.getLocation({type:'gcj02',isHighAccuracy:true,highAccuracyExpireTime:6000,success:resolve,fail:reject}) as unknown as Promise<WechatMiniprogram.GetLocationSuccessCallbackResult>|undefined;
        if(result&&typeof result.then==='function')void result.then(resolve,reject);
      },10000,'定位请求超时，请重试。');
        if(token!==this.data._locationSeq||!this.data._visible)return;
        if(!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude)||Math.abs(point.latitude)>90||Math.abs(point.longitude)>180)throw new Error('invalid native location');
        this.closeList();this.setData({showUserLocation:true});this.focusMap({latitude:point.latitude,longitude:point.longitude,scale:Math.max(15,hints.get(this)?.scale??readMapView()?.scale??this.data._zoom??this.data.scale),label:point.accuracy>100?'定位精度约'+Math.ceil(point.accuracy)+'米，可重试':'我的位置',until:0});
      }catch{if(token===this.data._locationSeq&&this.data._visible)this.setData({error:'定位不可用。'});}
      finally{if(token===this.data._locationSeq&&this.data._visible)this.setData({locating:false});}
    },
    async place(){
      if(placeChoices.has(this))return;this.closeSearch();const choice:{point?:Focus}={};placeChoices.set(this,choice);
      try{
        const point=await wx.chooseLocation({latitude:this.data.latitude,longitude:this.data.longitude});
        if(placeChoices.get(this)!==choice)return;
        if(!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude))throw new Error('invalid location');
        choice.point={latitude:point.latitude,longitude:point.longitude,scale:readMapView()?.scale??this.data._zoom??this.data.scale,label:point.name||point.address||'所选地点',until:Date.now()+5000};
        // chooseLocation legitimately hides the page. Keep its result until show.
        if(this.data._visible){placeChoices.delete(this);this.closeList();this.focusMap(choice.point,true);}
      }catch(error){if(placeChoices.get(this)===choice){placeChoices.delete(this);if(this.data._visible){this.watchViewport();this.queueLoad(0);}if(!/cancel/i.test(String((error as {errMsg?:string})?.errMsg)))this.setData({error:'地点选择未完成，可重试或拖动地图选区。'});}}
    }
  }
});
