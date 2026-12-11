export function mediaReviewLayout(width:number,height:number){
  const split=width>=760&&height>=380;
  return {mediaSplit:split,mediaPaneHeight:Math.max(0,height),mediaMainWidth:split?Math.round(width>=1000?width*2/3:width/2):width};
}
export function reviewPhotoFit(width:number,_height:number,sourceWidth:number,sourceHeight:number){const w=Math.max(1,width),ratio=Math.max(1,sourceHeight)/Math.max(1,sourceWidth),h=w*ratio;return {previewHeight:h,reviewPhotoWidth:w,reviewPhotoHeight:h,reviewPhotoLeft:0,reviewPhotoTop:0};}
export function fileNameParts(name:string){const dot=name.lastIndexOf('.'),file=dot>0&&/^[a-z0-9]{1,10}$/i.test(name.slice(dot+1)),stem=file?name.slice(0,dot):name,tail=file?Array.from(stem).slice(-3).join('')+name.slice(dot):'';return {nameStart:file?stem.slice(0,stem.length-(tail.length-(name.length-dot))):name,nameEnd:tail};}
export function audioTime(value:number){const seconds=Math.max(0,Math.floor(Number.isFinite(value)?value:0));return Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toString().padStart(2,'0');}

interface PairSource {id:string;kind:string;path:string;name:string;included:boolean;status:string;duration?:number;birdName?:string;analysis?:{state:string;candidates:Array<{name:string}>};}
export function pairedEvidence(assets:PairSource[],mode:string,currentId:string,photoId='',audioId=''){
  const included=assets.filter(a=>a.included),active=included.find(a=>a.id===currentId);
  const choose=(kind:string,last:string)=>included.find(a=>a.kind===kind&&a.id===(active?.kind===kind?active.id:last))||included.find(a=>a.kind===kind);
  const photo=mode==='both'?choose('photo',photoId):null,audio=mode==='both'?choose('audio',audioId):null;
  const row=(a:PairSource)=>({id:a.id,kind:a.kind,path:a.path,name:a.name,duration:a.duration,...fileNameParts(a.name),status:a.status,hasResult:!!a.analysis,confirmed:a.birdName||'',candidate:a.analysis?.candidates[0]?.name||'',unknown:a.analysis?.state==='unknown'});
  return photo&&audio?{pairedPhoto:row(photo),pairedAudio:row(audio),pairedRows:[row(photo),row(audio)]}:{pairedPhoto:null,pairedAudio:null,pairedRows:[]};
}
