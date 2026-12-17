/** Frames reference generated raster artwork; no icon paths are drawn in code. */
const frames:Record<string,[number,number,number]>={
  trash:[168.5,293,260],pen:[473,291,260],share:[783.5,288,260],folder:[1090.5,295,260],
  back:[168,628.5,260],plus:[472.5,627,260],minus:[783,627.5,260],resize:[1042.5,678.5,180],
  grip:[165.5,962,230],restore:[474,964,260],close:[783,961.5,230],more:[1090.5,959.5,240]
};
export function renderedIconStyle(kind:string){
  if(kind==='video'||kind==='check'||kind==='pen')return 'width:100%;height:100%;left:0;top:0;';
  const frame=fieldFrames[kind]||frames[kind]||frames.more,x=frame[0],y=frame[1],side=frame[2];
  if(fieldFrames[kind])return 'width:'+(1262/side*100)+'%;height:'+(1246/side*100)+'%;left:'+(-(x-side/2)/side*100)+'%;top:'+(-(y-side/2)/side*100)+'%;';
  return 'width:'+(1254/side*100)+'%;height:'+(1254/side*100)+'%;left:'+(-(x-side/2)/side*100)+'%;top:'+(-(y-side/2)/side*100)+'%;';
}

const fieldFrames:Record<string,[number,number,number]>={
 pin:[172,173,270],chevron:[477,175,270],forward:[786,174,270],chat:[1099,174,270],
 people:[174,485,270],photo:[478,485,270],copy:[785,485,270],download:[1097,485,270],
 calendar:[174,793,270],filter:[478,793,270],vote:[785,793,270],link:[1099,793,270],
 location:[174,1100,270],clock:[478,1100,270],search:[785,1100,270],camera:[1099,1100,270]
};
export function renderedIconSource(kind:string){if(kind==='video')return '/assets/icons/video.png';if(kind==='pen')return '/assets/icons/pencil-field.png';if(kind==='check')return '/assets/icons/check.png';return '/assets/companion/'+(fieldFrames[kind]?'field-tools':'notes-tools')+'.png';}
