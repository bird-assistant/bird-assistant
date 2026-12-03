// Illustrative results over an AI-created pond photograph. Never inference/phone evidence.
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,dirname} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
export const identificationKinds=['identifyLive','identifyFragments','identifyImport','identifyReview','identifyUnanalysed','identifyAudio','noteCompanion','noteCompanionLeft','noteCompanionRight','noteCompanionError'];
export function identificationFixture(kind,width,height,defaults,theme){
 const pond=pathToFileURL(resolve(root,'docs/design/identification-0.4.57/fixtures/pond.jpg')).href;
 const {captureWorkspace}=require('../.test-build/services/capture-workspace.js'),{reviewPhotoFit,mediaReviewLayout}=require('../.test-build/services/media-review.js'),{reviewTargets}=require('../.test-build/services/review-targets.js'),{overlay,trackLabel}=require('../.test-build/services/vision-live.js');
 const top=68,bodyHeight=height-top-66;
 const subjects=[{rank:1,box:{x1:.05,y1:.22,x2:.43,y2:.63},state:'candidate',reason:'layout_fixture',candidates:[{rank:1,name:'黑天鹅',scientificName:'Cygnus atratus',speciesId:'black-swan',scoreText:'候选',scoreType:'relative_similarity'}]},{rank:2,box:{x1:.7,y1:.46,x2:.92,y2:.63},state:'candidate',reason:'layout_fixture',candidates:[{rank:1,name:'鸳鸯',scientificName:'Aix galericulata',speciesId:'mandarin-duck',scoreText:'候选',scoreType:'relative_similarity'}]}];
 const analysis={analysisId:'illustrative-only',kind:'photo',state:'candidate',reason:'layout_fixture',subjects,candidates:subjects.flatMap(s=>s.candidates),model:{name:'布局样本 · 非识别输出',backend:'layout-fixture'},example:false};
 const confirmations=[{rank:1,analysis:analysis.analysisId,name:'黑天鹅',species:'black-swan'}];
 const assets=[{id:'photo',path:pond,kind:'photo',source:'camera',included:true,selected:true,name:'湖边相遇.jpg',status:'待复核',birdName:'黑天鹅',sample:false,analysis,confirmedTargets:confirmations}];
 let data={...defaults('pages/identify/index'),...theme,headerHeight:top,height:bodyHeight,...captureWorkspace(width,bodyHeight),...mediaReviewLayout(width,height-top),mediaHeaderHeight:top,...reviewPhotoFit(width-54,height-top,1536,1024),reviewImageReady:true};
 let path='pages/identify/index',tab=false,cameraPhoto='',overlayState={...theme,visible:true,keyboardOpen:false,dialog:null,note:{body:'',expanded:false,side:'right',ratio:.5,dirty:false,error:'',saved:''},x:width-46,y:Math.round(height*.46),noteWidth:46,noteHeight:58};
 if(kind.startsWith('noteCompanion')){
  path='field/notes/index';const {workspaceLayout}=require('../.test-build/services/workspace-layout.js'),{placeNote}=require('../.test-build/services/floating-note.js');
  const rows=[{id:'one',title:'湖边又见到了黑天鹅',excerpt:'安静地等了一会儿，两只水鸟慢慢游近。先记下颈部、嘴与羽色，回去再仔细核对。',when:'2026-12-03 07:40',tags:['湖边','想再去'],linked:'荷清园附近',pinned:true},{id:'two',title:'听见一声很短的鸟鸣',excerpt:'林缘的低枝很热闹。没有看清的，先记成待鉴定。',when:'2026-12-02 16:25',tags:['鸟鸣'],linked:'',pinned:false}];
  data={...defaults(path),...theme,...workspaceLayout(width,height,top),workspaceTop:top,headerHeight:top,rows,count:2,trashCount:0,tags:['湖边','鸟鸣','想再去']};
  const expanded=!['noteCompanionLeft','noteCompanionRight'].includes(kind),side=kind==='noteCompanionLeft'?'left':'right',pos=placeNote({width,height,top,bottom:90},expanded,side==='left'?0:width-310,height*.52);
  overlayState={...overlayState,x:pos.x,y:pos.y,noteWidth:pos.width,noteHeight:pos.height,note:{...overlayState.note,expanded,side,body:'湖边看到黑天鹅和鸳鸯，先把嘴与羽色的差别记下来。',saved:'已保存在随手记',error:kind==='noteCompanionError'?'本机空间不足，当前文字仍保留。':''}};
 }else if(kind==='identifyLive'||kind==='identifyFragments'){
  tab=true;cameraPhoto=pathToFileURL(resolve(root,'docs/design/identification-0.4.57/fixtures/pond-portrait.jpg')).href;const cameraSubjects=subjects.map((s,i)=>({...s,box:i===0?{x1:.12,y1:.35,x2:.53,y2:.55}:{x1:.59,y1:.44,x2:.87,y2:.55}}));const tracks=cameraSubjects.map((s,index)=>({id:s.rank,box:s.box,label:'候选 · '+s.candidates[0].name,appearance:'confirmed',state:'candidate',candidates:s.candidates,scope:'',style:overlay(s.box,1024,1536,data.cameraPaneWidth,data.cameraPaneHeight),labelStyle:trackLabel(s.box,1024,1536,data.cameraPaneWidth,data.cameraPaneHeight,index)}));
  Object.assign(data,{view:'live',paused:false,demo:false,pageVisible:true,cameraReady:true,bufferReady:true,liveActive:true,liveText:'候选 · 黑天鹅、鸳鸯',liveTracks:tracks,zoom:3.5,zoomText:'3.5',zoomEnabled:true,clueCollapsed:false,assets:[],expanded:false});
  if(kind==='identifyFragments')overlayState={...overlayState,dialog:{id:1,kind:'sheet',title:'复核片段',content:'取景副本，快门原图另存。可一并保留，再逐张确认。',options:['一起复核 · 2 张','片段 1 · 07:40:15','片段 2 · 07:40:16'],thumbnails:['',pond,pond],descriptions:['保留全部线索，进入素材条逐张查看','640 × 426 · 尚未识别','640 × 426 · 已有候选']}};
 }else if(kind==='identifyImport')Object.assign(data,{view:'import',assets:[],importKind:'gallery'});
 else{const audio=kind==='identifyAudio',unanalysed=kind==='identifyUnanalysed';Object.assign(data,{view:'review',assets,imagePath:pond,currentId:'photo',currentName:'湖边相遇.jpg',mediaKind:'photo',source:'camera',albumStatus:'原照片 · 已保留在本机',analysis:unanalysed?null:analysis,birdName:'黑天鹅',...reviewTargets(unanalysed?null:analysis,confirmations,2)});if(audio){const audioResult={...analysis,kind:'audio',subjects:[],candidates:[{...analysis.candidates[0],scoreText:'0.72',scoreType:'birdnet_confidence'}]};Object.assign(data,{imagePath:'fixture-audio.m4a',mediaKind:'audio',currentName:'湖边鸟鸣.m4a',analysis:audioResult,assets:[{...assets[0],kind:'audio',path:'fixture-audio.m4a',name:'湖边鸟鸣.m4a'}],...reviewTargets(audioResult)});}}
 return {path,data,tab,overlay:overlayState,cameraPhoto};
}
