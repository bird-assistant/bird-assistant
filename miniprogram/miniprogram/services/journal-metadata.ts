import {readLocalPhotoMetadata,LocalPhotoMetadata} from './photo-metadata';
import {photoInfo} from './photo-info';
export interface JournalPhotoMetadata {state:LocalPhotoMetadata['state'];extracted:Record<string,string>;manual:Record<string,string>;}
export const journalMetadataFields=[{key:'device',label:'相机 / 机身'},{key:'lens',label:'镜头'},{key:'iso',label:'ISO'},{key:'focal',label:'焦距'},{key:'exposure',label:'快门'},{key:'aperture',label:'光圈'},{key:'resolution',label:'原图尺寸'},{key:'capturedAt',label:'拍摄时间'},{key:'location',label:'拍摄位置'},{key:'photographer',label:'摄影者'},{key:'whiteBalance',label:'白平衡'},{key:'exposureBias',label:'曝光补偿'}];
export function validJournalPhotoMetadata(v:any):v is JournalPhotoMetadata {
  const fields=new Set(journalMetadataFields.map(f=>f.key));
  const clean=(o:any)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.entries(o).every(entry=>fields.has(entry[0])&&typeof entry[1]==='string'&&entry[1].length<=160&&!/[\r\n\x00-\x1f]/.test(entry[1]));
  return !!v&&['ready','missing','unsupported','unavailable'].includes(v.state)&&clean(v.extracted)&&clean(v.manual);
}
export function journalPhotoMetadata(value:LocalPhotoMetadata):JournalPhotoMetadata {
  const extracted:Record<string,string>={},info=photoInfo(value.camera);
  if(value.camera.model||value.camera.make||value.camera.device)extracted.device=info?.title||'';
  for(const row of info?.settings||[])if(journalMetadataFields.some(f=>f.key===row.key))extracted[row.key]=row.value;
  if(value.context?.capturedAt)extracted.capturedAt=value.context.capturedAt;
  if(value.context?.photographer)extracted.photographer=value.context.photographer;
  if(value.context?.latitude!==undefined&&value.context.longitude!==undefined)extracted.location=value.context.latitude+', '+value.context.longitude+' (WGS84)';
  for(const key of Object.keys(extracted))extracted[key]=extracted[key].replace(/[\r\n\x00-\x1f]/g,' ').slice(0,160);
  return {state:value.state,extracted,manual:{}};
}
export async function readJournalPhotoMetadata(path:string){return journalPhotoMetadata(await readLocalPhotoMetadata(path,{journalContext:true}));}
export function journalMetadataRows(metadata?:JournalPhotoMetadata,width=0,height=0){
  return journalMetadataFields.map(f=>{const manual=metadata?.manual[f.key],file=metadata?.extracted[f.key]||(f.key==='resolution'&&width>0&&height>0?width+' × '+height+' px':'');return {...f,value:manual||file||'',source:manual?'手动填写':file?'照片文件':'未提供'};});
}
export function metadataText(metadata:JournalPhotoMetadata,keys:string[],width=0,height=0){return journalMetadataRows(metadata,width,height).filter(f=>keys.includes(f.key)&&f.value).map(f=>f.label+'：'+f.value).join('\n');}
