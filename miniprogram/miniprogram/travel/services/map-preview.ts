import {api,imageUrl} from '../../services/community';
import {chinesePlace} from '../../services/place-names';

export interface MapRecord {
  id:string;speciesId?:string;speciesName?:string;source?:string;placeName?:string;date?:string;
  image?:string;visibility?:string;precisionLabel?:string;displayLocation?:{latitude:number;longitude:number};
}
export type MapRecordView=MapRecord & {speciesName:string;placeName:string;date:string;dateLabel:string;thumb:string;locationLabel:string};
export function mapRecordView(row:MapRecord):MapRecordView {
  const date=String(row.date||''),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return {...row,speciesName:row.speciesName||'待鉴定',placeName:chinesePlace(row.placeName||''),date,
    dateLabel:match?match[1]+'年'+Number(match[2])+'月'+Number(match[3])+'日':date||'日期未填',
    // Private observation summaries intentionally contain no public photo URL.
    thumb:row.visibility==='public'&&row.image?imageUrl(row.image):'',
    locationLabel:row.visibility==='private'?'仅自己':row.precisionLabel||'公开区域'};
}
export type MapPreviewState={previewState:'loading'|'ready'|'empty'|'error';mapPreview:MapRecordView|null};
type Request=(query:Record<string,unknown>)=>Promise<{items:MapRecord[]}>;
/** One debounced record per settled viewport. Closing invalidates every late response. */
export function mapPreview(update:(state:MapPreviewState)=>void,request:Request=query=>api('/api/v1/map/observations','GET',query),delay=360){
  let generation=0,key='',timer=0 as unknown as ReturnType<typeof setTimeout>;
  const close=()=>{generation++;clearTimeout(timer);key='';};
  return {
    schedule(query:Record<string,unknown>,force=false){
      const next=JSON.stringify(query);if(next===key&&!force)return;
      close();key=next;const token=generation,snapshot={...query};
      update({previewState:'loading',mapPreview:null});
      timer=setTimeout(()=>{void request({...snapshot,sort:'recent',limit:1}).then(result=>{
        if(token!==generation)return;
        const row=result.items?.[0];update({previewState:row?'ready':'empty',mapPreview:row?mapRecordView(row):null});
      }).catch(()=>{if(token===generation)update({previewState:'error',mapPreview:null});});},delay);
    },close
  };
}
