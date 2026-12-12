export const delivery098Kinds=['identifyTarget','identifyCrowded','identifyNoBird','identifySending','identifyWaiting','identifyUnavailable','identifyPaused','identifyCameraError','identifyZoomOpen','identifyLongCandidate','identifyCollapsed','identifyControls'];
export function delivery098Fixture(kind,defaults,module,width,height,profile,project){
 const path='pages/identify/index',base={...defaults(path),view:'live',demo:false,paused:false,cameraReady:true,bufferReady:true,bufferCount:0,captureCard:null,recoveryCount:0,liveActive:false,clueCollapsed:false,expanded:false};
 const data=project(path,base,width,height,'resize').data,vision=module('services/vision-live');Object.assign(data,{liveActive:true,liveText:'候选 · 欧亚喜鹊',liveFrameStatus:'云端已收 3 帧 · 已返回 3 帧 · 1 个目标',recoveryCount:2});
 const zoom=module('services/camera-zoom');Object.assign(data,{zoomEnabled:true,maxZoom:5,zoomRange:'1.0–5.0×',zoomShortcuts:zoom.zoomShortcuts(5),zoomTicks:zoom.zoomTicks(1,5,2*zoom.ZOOM_OCTAVE_PX*Math.log2(5))});
 const candidate={rank:1,name:'欧亚喜鹊',speciesId:'pica-pica',score:.6,scoreType:'relative_similarity',scoreText:'相对相似度 60%'};
 let tracks=[{id:9,box:{x1:.2667,y1:.1184,x2:.5785,y2:.9051},appearance:'confirmed',label:'候选 · 欧亚喜鹊',state:'candidate',candidates:[candidate],model:'controlled-candidate-fixture',scope:'',catalogVersion:''}];
 if(kind==='identifyCrowded')tracks.push({...tracks[0],id:10,box:{x1:.3406,y1:.1184,x2:.5776,y2:.5660}});
 if(kind==='identifyLongCandidate'){tracks[0].label='几种鸟外观接近，可展开看候选';tracks[0].candidates=[{...candidate,name:'候选鸟类名称与待复核的长说明'}];Object.assign(data,{liveText:tracks[0].label,expanded:true});}
 if(kind==='identifyNoBird'||kind==='identifySending'||kind==='identifyWaiting'){tracks=[];Object.assign(data,{recoveryCount:0,expanded:true,liveText:kind==='identifyNoBird'?'暂未检出鸟形，可放大或拍原图':kind==='identifySending'?'正在发送画面':'正在寻找鸟类',liveFrameStatus:kind==='identifyNoBird'?'云端已收 3 帧 · 已返回 3 帧 · 0 个目标':kind==='identifySending'?'正在发送画面':'云端已收 1 帧 · 已返回 0 帧 · 等待检测'});}
 if(kind==='identifyUnavailable'){tracks[0].candidates=[];tracks[0].label='鸟种模型暂不可用';tracks[0].state='unavailable';data.liveText=tracks[0].label;data.expanded=true;}
 if(kind==='identifyCameraError'){
   tracks=[];
   Object.assign(data,{cameraError:'相机暂不可用；可导入素材，或查看明确标注的取景示例。',liveActive:false,paused:false,cameraReady:false,pageVisible:false,clueCollapsed:true});
 }
 if(kind==='identifyPaused'){tracks=[];Object.assign(data,{liveActive:false,paused:true,cameraReady:false,liveFrameStatus:'',recoveryCount:0});}
 if(kind==='identifyZoomOpen'){
   data.zoomOpen=true;
   if(profile?.zoomCeiling){
     if(profile.zoomOnly){tracks=[];Object.assign(data,{liveActive:false,liveText:'实时识别未开启',liveFrameStatus:'',clueCollapsed:true});}
     const max=zoom.cameraZoomMax(profile.zoomCeiling);
     Object.assign(data,{maxZoom:max,zoomEnabled:max>1,zoomRange:'1.0–'+max.toFixed(1)+'×',zoomShortcuts:zoom.zoomShortcuts(max,profile.zoomProfile),zoomTicks:zoom.zoomTicks(1,max,2*zoom.ZOOM_OCTAVE_PX*Math.log2(max))});
   }
 }
 if(kind==='identifyCollapsed')data.clueCollapsed=true;
 if(kind==='identifyControls'){data.expanded=true;data.bufferCount=2;data.bufferStatus='已有两张片段副本，可复核';}
 const viewWidth=data.cameraPaneWidth||width,viewHeight=data.cameraPaneHeight||height;
 data.liveTracks=vision.trackOverlays(tracks,1280,853,viewWidth,viewHeight,{top:data.cameraShort?86:120,bottom:data.captureSplit?viewHeight:viewHeight-Math.min(250,viewHeight*.45)});
 return {path,data};
}
