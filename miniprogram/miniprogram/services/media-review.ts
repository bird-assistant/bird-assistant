export function mediaReviewLayout(width:number,height:number){
  const split=width>=760&&height>=380;
  return {mediaSplit:split,mediaPaneHeight:Math.max(0,height),mediaMainWidth:split?Math.round(width>=1000?width*2/3:width/2):width};
}
export function reviewPhotoFit(width:number,height:number,sourceWidth:number,sourceHeight:number){const previewHeight=Math.max(180,Math.min(260,height*.32)),scale=Math.min(width/Math.max(1,sourceWidth),previewHeight/Math.max(1,sourceHeight));const photoWidth=Math.min(width,sourceWidth*scale),photoHeight=Math.min(previewHeight,sourceHeight*scale);return {previewHeight,reviewPhotoWidth:photoWidth,reviewPhotoHeight:photoHeight,reviewPhotoLeft:(width-photoWidth)/2,reviewPhotoTop:(previewHeight-photoHeight)/2};}
export function audioTime(value:number){const seconds=Math.max(0,Math.floor(Number.isFinite(value)?value:0));return Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toString().padStart(2,'0');}

interface PairSource {id:string;kind:string;path:string;name:string;included:boolean;status:string;birdName?:string;analysis?:{state:string;candidates:Array<{name:string}>};}
export function pairedEvidence(assets:PairSource[],mode:string,currentId:string,photoId='',audioId=''){
  const included=assets.filter(a=>a.included),active=included.find(a=>a.id===currentId);
  const choose=(kind:string,last:string)=>included.find(a=>a.kind===kind&&a.id===(active?.kind===kind?active.id:last))||included.find(a=>a.kind===kind);
  const photo=mode==='both'?choose('photo',photoId):null,audio=mode==='both'?choose('audio',audioId):null;
  const row=(a:PairSource)=>({id:a.id,kind:a.kind,path:a.path,name:a.name,status:a.status,hasResult:!!a.analysis,confirmed:a.birdName||'',candidate:a.analysis?.candidates[0]?.name||'',unknown:a.analysis?.state==='unknown'});
  return photo&&audio?{pairedPhoto:row(photo),pairedAudio:row(audio),pairedRows:[row(photo),row(audio)]}:{pairedPhoto:null,pairedAudio:null,pairedRows:[]};
}
