import {FinderAdvice,FinderPoint,finderPoint} from '../../services/finder-evidence';

const radians=(n:number)=>n*Math.PI/180;
const longitude=(n:number)=>((n+180)%360+360)%360-180;
export function finderDistance(a:FinderPoint,b:FinderPoint){const lat=radians(b.latitude-a.latitude),lon=radians(longitude(b.longitude-a.longitude)),v=Math.sin(lat/2)**2+Math.cos(radians(a.latitude))*Math.cos(radians(b.latitude))*Math.sin(lon/2)**2;return 12742*Math.asin(Math.sqrt(Math.max(0,Math.min(1,v))));}
export function finderAreaPalette(theme='light'){return theme==='dark'?{fills:['#d7b4f395','#c39be66b','#aa87d44d'],stroke:'#e3c7ff',selected:'#f6e9ff',callout:'#38244f',ink:'#f6e9ff'}:{fills:['#79539b8c','#9975b16b','#b69ac94d'],stroke:'#755194',selected:'#51256d',callout:'#f4eafc',ink:'#4a2b5f'};}
/** Coarse cells locate public candidate places. Their rank is retrieval order, never habitat coverage or probability. */
export function finderAreas(advice:FinderAdvice[],origin:FinderPoint,radius:number,selected='',theme='light',polygonsAvailable=true,showAreas=true,layer=theme){
 const palette=finderAreaPalette(theme),outline=finderAreaPalette(layer),cellKm=radius<=10?2:radius<=50?5:10,step=cellKm/111.2;
 const cells=new Map<string,{latitude:number;longitude:number;lonStep:number;rank:number;ids:string[];names:string[]}>(),markers:any[]=[],circles:any[]=[],polygons:any[]=[];
 if(!finderPoint(origin)||![10,30,50,80].includes(radius))return {markers,circles,polygons,cellKm,cells:[],mapped:0,unmapped:advice.length,meaning:'retrieval-order-not-presence'};
 for(let i=0;i<Math.min(advice.length,5);i++){
  const place=advice[i];if(!place.mapped||!finderPoint(place)||finderDistance(origin,place)>radius)continue;
  markers.push({id:10000+i,latitude:place.latitude,longitude:place.longitude,iconPath:'/assets/icons/map-cluster.png',width:30,height:30,anchor:{x:.5,y:.5},callout:{content:'AI候选 '+(i+1),display:place.id===selected?'ALWAYS':'BYCLICK',padding:6,borderRadius:10,color:palette.ink,bgColor:palette.callout}});
  if(Math.abs(place.latitude)>=85)continue;
  const lat=Math.floor((place.latitude+90)/step)*step-90,band=lat+step/2,lonStep=360/Math.ceil(360/(step/Math.max(.08,Math.cos(radians(band))))),lon=Math.floor((longitude(place.longitude)+180)/lonStep)*lonStep-180,key=lat.toFixed(6)+'|'+lon.toFixed(6),old=cells.get(key);
  if(old){old.ids.push(place.id);old.names.push(place.name);}else cells.set(key,{latitude:lat,longitude:lon,lonStep,rank:i+1,ids:[place.id],names:[place.name]});
 }
 if(showAreas)for(const cell of cells.values()){
  const active=cell.ids.includes(selected),strokeColor=active?outline.selected:outline.stroke,color=palette.fills[cell.rank===1?0:cell.rank<=3?1:2],south=Math.max(-85,cell.latitude),north=Math.min(85,cell.latitude+step),west=Math.max(-180,cell.longitude),east=Math.min(180,cell.longitude+cell.lonStep),id=polygons.length;
  if(polygonsAvailable){
   if(east>west)polygons.push({id,points:[{latitude:south,longitude:west},{latitude:north,longitude:west},{latitude:north,longitude:east},{latitude:south,longitude:east}],fillColor:color,strokeColor,strokeWidth:active?3:1,zIndex:active?4:2});

  }else circles.push({latitude:(south+north)/2,longitude:longitude(cell.longitude+cell.lonStep/2),radius:cellKm*500,color:strokeColor,fillColor:color,strokeWidth:active?3:1});
 }
 return {markers,circles,polygons,cellKm,cells:[...cells.values()].map(c=>({rank:c.rank,ids:c.ids,names:c.names})),mapped:markers.length,unmapped:advice.length-markers.length,meaning:'retrieval-order-not-presence'};
}
export function finderFocusPoints(place:FinderAdvice,radius:number):FinderPoint[]{
 if(!place.mapped||!finderPoint(place)||Math.abs(place.latitude)>=85)return [];
 const half=(radius<=10?2:radius<=50?5:10)/222.4,lon=half/Math.max(.08,Math.cos(radians(place.latitude)));
 return [{latitude:place.latitude-half,longitude:Math.max(-180,place.longitude-lon)},{latitude:place.latitude+half,longitude:Math.min(180,place.longitude+lon)}];
}
