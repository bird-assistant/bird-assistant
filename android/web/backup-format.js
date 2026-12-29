'use strict';
// BIRDBK01 v7 shares editable pages, note/folder records, pictured
// observations and GCJ-02 places with the original mini-program. The Android
// extension retains extra device data, keyed only by generated media tokens.
const BackupFormat=(()=>{
 const kind='bird-assistant-local-backup',P=PaperKit;
 const ensure=ok=>{if(!ok)throw Error('备份目录有误');};
 function stamp(ms){
  const date=new Date(ms);
  return Number.isFinite(date.getTime())?date.toISOString():'1970-01-01T00:00:00.000Z';
 }
 function portablePoint(p){
  if(!p||!p.point)return undefined;
  const [latitude,longitude]=Atlas.gcj(p.point);
  return {name:String(p.name||'').slice(0,120),latitude,longitude};
 }
 function pack(s){
  const paths=[],media=[],created=new Date().toISOString();
  function asset(path){
   if(!path)return path;
   ensure(typeof path==='string'&&/^(local\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|mov|mp3|m4a|aac|wav|ogg)|[a-z0-9-]+\.(jpg|png)|\/journal\/assets\/papers\/[a-z-]+-(portrait|square|landscape)\.jpg)$/.test(path));
   let i=paths.indexOf(path);
   if(i<0){
    i=paths.push(path)-1;
    media.push({id:'media-'+i,extension:path.slice(path.lastIndexOf('.'))});
   }
   return 'bird-backup:media-'+i;
  }
  const journals=s.books.map(b=>{
   const d=P.portableJournal(P.copy(b));
   for(const a of P.journalMedia(d))a.src=asset(a.src);
   return d;
  });
  const records=s.records.map(r=>{
   const item={id:r.id,name:r.name,latin:r.latin,date:r.date,place:r.place,note:r.note,
    fav:!!r.fav,photo:asset(r.photo),theme:r.theme,point:r.point,width:r.width,height:r.height,
    sourceWidth:r.sourceWidth,sourceHeight:r.sourceHeight,sourcePhoto:asset(r.sourcePhoto)};
   if(r.identification)item.identification=r.identification;
   if(r.wechatResult)item.wechatResult=r.wechatResult;
   if(r.clip)item.clip={type:r.clip.type,src:asset(r.clip.src)};
   if(r.sound){
    const {src,startMs,endMs,durationMs,bird}=r.sound;
    item.sound={src:asset(src),startMs,endMs,durationMs,bird};item.adoptedSound=!!r.adoptedSound;
   }
   return item;
  });
  const observations=records.filter(r=>r.photo||r.clip).map(r=>({
   id:r.id,birdName:r.name||'待辨认',notes:r.note||'',imagePath:r.photo||r.clip.src,source:'album',
   createdAt:stamp((r.date||'')+'T00:00:00Z'),observedAt:null,observedDate:r.date||null,
   timePrecision:r.date?'date':'unknown',timeSource:r.date?'manual':'unknown',
   placeName:r.place||'',placeSource:r.place?'manual':'unknown',mediaKind:r.photo?'photo':r.clip.type,visibility:'private',sync:'local-only'
  }));
  const folders=[],memos=s.memos.map(n=>{
   const note={id:n.id,body:n.body,title:n.title,date:n.date,pin:n.pin,tags:n.tags,folder:n.folder,location:n.location,link:n.link,time:n.time,rev:n.rev};
   note.attachments=(n.attachments||[]).map(a=>{
    const copy=P.copy(a);
    copy.src=asset(a.src);
    if(copy.original)copy.original=asset(copy.original);
    if(copy.media&&copy.media.poster)copy.media.poster=asset(copy.media.poster);
    return copy;
   });
   return note;
  });
  const notes=memos.map(n=>{
   const name=(n.folder||'').slice(0,20),updated=stamp(n.time||0);
   let folder=folders.find(f=>f.name===name);
   if(name&&!folder&&folders.length<32){folder={id:'f'+folders.length,name};folders.push(folder);}
   return {id:n.id,title:(n.title||'').slice(0,80),body:(n.body||'').slice(0,5000),
    tags:(n.tags||'').split(/[\s,，、#＃;；]+/).filter(Boolean).slice(0,6).map(t=>t.slice(0,16)),
    observationId:n.link||'',folderId:folder?folder.id:'',pinned:!!n.pin,createdAt:updated,updatedAt:updated,
    deletedAt:'',revision:n.rev||1,location:portablePoint(n.location)};
  });
  const places=s.places.map((v,i)=>({...portablePoint({name:v.name,point:v.p}),id:'place-'+i,address:'',createdAt:created,updatedAt:created}));
  if(!s.plan&&![records,journals,memos,places,s.stars,s.trips].some(a=>a.length))throw Error('暂无可备份的资料');
  if(paths.length>512)throw Error('素材超过 512 份，请分批保存或导出 ZIP');
  const android={version:1,records,memos,stars:s.stars.map(i=>birds[i]&&birds[i][1]).filter(Boolean),
   places:s.places,plan:s.plan,trips:s.trips};
  const manifest={kind,version:7,created,media,places,journals,observations,notes,folders,posts:[],android};
  if(new Blob([JSON.stringify(manifest)]).size>6*1024*1024)throw Error('备份目录超过 6 MiB，请改用本机 ZIP');
  return {manifest,paths};
 }
 function project(m,names){
  ensure(m.kind===kind&&Number.isInteger(m.version)&&m.version>=1&&m.version<=7&&Array.isArray(m.journals)&&Array.isArray(m.places));
  const out={format:1,books:m.journals,stars:[],trips:[],records:[],memos:[],places:[]};
  const skipped=[];
  if(m.android){
   ensure(m.android.version===1&&m.version===7);
   for(const k of ['records','memos','places','trips','plan'])out[k]=m.android[k];
   out.stars=m.android.stars.map(latin=>birds.findIndex(x=>x[1]===latin)).filter(i=>i>=0);
  }else{
   // Only project known mini-program fields. Archive strings are not HTML,
   // media locations or instructions to change the active account.
   const folders=new Map((m.folders||[]).map(f=>[f.id,f.name]));
   for(const n of m.notes||[]){
    if(n.deletedAt){skipped.push('回收站笔记');continue;}
    const v=n.location;
    out.memos.push({id:n.id,title:n.title,body:n.body,folder:folders.get(n.folderId)||'',
     date:n.updatedAt.slice(0,10),time:Date.parse(n.updatedAt),rev:n.revision,pin:!!n.pinned,
     link:n.observationId,tags:n.tags.join('、'),location:v?{name:v.name,point:Atlas.inverse([v.latitude,v.longitude])}:null});
   }
   let omitted=0;
   for(const r of m.observations||[]){
    const type=r.mediaKind||'photo',file=names[r.imagePath];
    const ok=file&&(type==='audio'?/\.(mp3|m4a|aac|wav|ogg|mp4)$/.test(file):
     type==='video'?/\.(mp4|mov)$/.test(file):type==='photo'&&/\.(jpg|png|webp)$/.test(file));
    if(!ok){omitted++;continue;}
    const media=type==='photo'?{photo:r.imagePath}:{clip:{type,src:r.imagePath}};
    out.records.push({id:r.id,name:r.birdName,note:r.notes,...media,wechatResult:r.analysis,
     date:r.observedDate||r.createdAt.slice(0,10),place:r.placeName||''});
   }
   if(omitted)skipped.push(omitted+' 条格式不支持的观察');
   const unsupported=new Set((m.media||[]).filter(e=>/^[.](gif|bmp|heic|heif)$/.test(e.extension)).map(e=>'bird-backup:'+e.id));
   if(unsupported.size){
    out.books=m.journals.filter(b=>!P.journalMedia(P.portableJournal(b)).some(a=>unsupported.has(a.src)));
    if(out.books.length!==m.journals.length)skipped.push((m.journals.length-out.books.length)+' 份包含不支持图片的手帐');
   }
   for(const v of m.places)out.places.push({name:v.name.slice(0,45),p:Atlas.inverse([v.latitude,v.longitude])});
   if(m.posts&&m.posts.length)skipped.push('小程序帖子草稿');
  }
  out.warning=Array.from(new Set(skipped)).join('、');
  return out;
 }
 return {pack,project};
})();
