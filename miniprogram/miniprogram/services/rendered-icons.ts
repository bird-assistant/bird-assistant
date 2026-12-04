/** Frames reference generated raster artwork; no icon paths are drawn in code. */
const frames:Record<string,[number,number,number]>={
  trash:[168.5,293,260],pen:[473,291,260],share:[783.5,288,260],folder:[1090.5,295,260],
  back:[168,628.5,260],plus:[472.5,627,260],minus:[783,627.5,260],resize:[1042.5,678.5,180],
  grip:[165.5,962,230],restore:[474,964,260],close:[783,961.5,230],more:[1090.5,959.5,240]
};
export function renderedIconStyle(kind:string){
  const frame=frames[kind]||frames.more,x=frame[0],y=frame[1],side=frame[2];
  return 'width:'+(1254/side*100)+'%;height:'+(1254/side*100)+'%;left:'+(-(x-side/2)/side*100)+'%;top:'+(-(y-side/2)/side*100)+'%;';
}
