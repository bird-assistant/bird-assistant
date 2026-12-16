/** One timestamp per batch; an album may choose its own display name after receiving the file. */
export function journalExportStamp(date=new Date()){
 return new Date(date.getTime()+8*3600000).toISOString().slice(0,19).replace(/[-:]/g,'').replace('T','-');
}
export function journalExportName(title:string,stamp:string,page?:number){
 const safe=title.replace(/[\x00-\x1f\\/:*?"<>|]/g,' ').replace(/\s+/g,' ').trim().slice(0,60)||'观鸟手帐';
 return 'yuji-'+safe+'_'+stamp+(page==null?'': '_p'+String(page).padStart(2,'0'))+(page==null?'.pdf':'.png');
}
