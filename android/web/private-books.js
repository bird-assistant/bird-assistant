'use strict';
// Private backups use a separate pairing permission. Restoration always forks.
const PrivateBooks=(()=>{
 const P=PaperKit,local=()=>data.books||[],places=()=>data.places||[],owner=()=>SocialUI.memberId();
 const b=(op,title,style='secondary',glyph)=>btn('vault:'+op,title,style,glyph);
 let tab='local',remote=[],versions=[],points=null,more=false,serial=0,notice='',job=null;
 function reset(){serial++;tab='local';remote=[];versions=[];points=job=null;notice='';more=false;}
 function merge(a,list){
  const out=a.slice();
  for(const item of list){
   if(!item||typeof item.name!=='string'||!item.name.trim()||item.name.length>45||!Array.isArray(item.p))continue;
   const [lat,lon]=item.p;
   if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
   if(!out.some(x=>Math.abs(x.p[0]-lat)<.00001&&Math.abs(x.p[1]-lon)<.00001))out.push({name:item.name,p:[lat,lon]});
  }
  return out;
 }
 function pack(d,linked){
  const {paths,manifest:m}=Reading.pack(d,''),doc=m.document;
  for(const a of P.journalMedia(doc))a.src=a.src.replace(/^bird-readonly:/,'bird-backup:');
  return {paths,owner:owner(),expectedRevision:linked?linked.revision:0,...(linked?{document:linked.document}:{}),
   manifest:{kind:'bird-assistant-local-backup',version:5,created:m.created,places:[],journals:[doc],media:m.media}};
 }
 function unpack({manifest:m,links}){
  if(m.kind!=='bird-assistant-local-backup'||m.journals.length!==1||!P.validJournal(m.journals[0]))throw Error();
  const d=P.portableJournal(m.journals[0]);
  if(!Number.isInteger(d.width)||!Number.isInteger(d.height)||d.width*d.height>12000000)throw Error();
  for(const a of P.journalMedia(d)){
   if(!/^bird-backup:media-[0-9]{1,3}$/.test(a.src))throw Error();
   const file=links[a.src.slice(12)];
   if(!/^local\/[0-9a-f-]{36}\.(jpg|png|webp|mp4|mov|mp3|m4a|aac|wav|ogg)$/.test(file))throw Error();
   a.src=file;
  }
  for(const p of P.journalPages(d))for(const e of p.elements)if(e.media&&!e.src.endsWith('.'+e.media.format))throw Error();
  d.id=P.uid();d.createdAt=d.updatedAt=new Date().toISOString();
  if(!P.validJournal(d))throw Error();
  return d;
 }
 const link=d=>{
  const l=(data.syncLinks||{})[d.id];
  return l&&l.owner===owner()?l:null;
 };
 function result(type,v,task){
  const j=job;job=null;
  if(type==='bookRestored'){
   try{
    if(task!=='syncDown'||!j||!owner()||v.owner!==owner()||j.owner!==owner())return;
    const d=unpack(v);
    if(patch({books:[d,...local()]})){
     Deck.select(d.id);tab='local';render();toast('已恢复为新手帐，原册不变');
    }
   }catch{toast('素材或版式暂不兼容，未修改本机手帐。');}
   finally{Studio.release(Object.values(v.links||{}));}
   return;
  }
  if(task!=='syncUp'||!j||j.owner!==owner()||v.state!=='ready')return;
  const syncLinks={};
  for(const d of local())if((data.syncLinks||{})[d.id])syncLinks[d.id]=data.syncLinks[d.id];
  syncLinks[j.id]={owner:owner(),document:v.document,revision:v.revision};
  if(patch({syncLinks})){remote=[];render();toast('私人原稿已保存 · 第 '+v.revision+' 版');}
 }
 function card(d,i){
  const page=P.journalPageDocument(d,d.coverPageId);
  const art=(page.elements.find(e=>e.type==='photo')||page.backgroundImage||{}).src,l=link(d);
  return '<div class="received-row"><button data-act="vault:offer,'+i+'"><span class="received-cover">'+
   (art?'<img alt="" src="'+esc(art)+'">':icon('leaf',26))+'</span><span class="read-info"><b>'+esc(d.title||'未命名')+
   '</b><small>'+P.journalPages(d).length+' 页 · '+(l?'上次保存至第 '+l.revision+' 版':'本机手帐')+'</small></span></button>'+
   b('offer,'+i,l?'新版本':'备份','vault-copy')+'</div>';
 }
 const info='请在小程序设置中选择「连接安卓并允许私人同步」，再输入连接码。';
 function body(){
  if(tab==='local')return local().length?local().map(card).join(''):empty('journal','还没有本机手帐','收到的只读手帐不能作为原稿备份。',btn('journal','进入手帐','primary'));
  if(notice)return empty('lock',notice,notice==='读取中…'?'':info,notice==='读取中…'?'':b('refresh','重新读取','secondary'));
  if(tab==='cloud')return remote.length?'<div class="box">'+remote.map((m,i)=>row('vault:history,'+i,m.title,'第 '+m.revision+' 版 · '+m.pages+' 页 · '+m.created.slice(0,10),'journal')).join('')+'</div>'+(more?b('more','更多原稿','secondary top'):''):empty('lock','还没有私人原稿','从本机手帐中选择一册上传。',b('local','选择手帐'));
  if(!points)return '';
  const n=places().length,k=points.places.length;
  return '<div class="vault-summary"><div><small>本机</small><strong>'+n+' 处</strong></div><div><small>云端 · 第 '+points.revision+' 版</small><strong>'+k+' 处</strong></div></div>'+
    '<div class="pairs top">'+b('send','备份到云端','primary')+b('merge','合并到本机')+'</div>'+
    section('云端地点')+(k?'<div class="box">'+points.places.map(p=>'<div class="usage-row">'+esc(p.name)+'<small>'+p.latitude.toFixed(4)+'° · '+p.longitude.toFixed(4)+'°</small></div>').join('')+'</div>':'<p>还没有备份地点。</p>')+
    '<p>仅用于羽迹安卓端，独立于微信云开发收藏地点。不会自动上传定位或行程。</p>';
 }
 function screen(){
  return bar('私人同步',circle('vault:refresh','refresh','刷新'))+'<div class="received-scene"></div>'+
   '<div class="received-tabs">'+['本机手帐','云端原稿','收藏地点'].map((n,i)=>{const s=['local','cloud','points'][i];return b(s,n,s===tab?'current':'');}).join('')+
   '</div>'+(tab==='local'?'<small>仅自己可见 · 按册保存，恢复时新建副本</small>':'')+body();
 }
 async function load(moreItems=false){
  const id=++serial,active=()=>id===serial&&page==='vault';
  if(!moreItems){notice='读取中…';remote=[];points=null;render();}
  try{
   const res=await SocialUI.call(tab==='points'?'places':'originals',{offset:remote.length});
   if(!active())return;
   if(tab==='points')points=res;
   else{remote=remote.concat(res.items);more=res.more;}
   notice='';render();
  }catch(code){if(active()){notice=SocialUI.errorText(code);render();}}
 }
 function act(arg){
  const [op,k]=arg.split(','),i=Number(k),d=local()[i];
  if(op==='open'){reset();go('vault');return;}
  if(op==='local'||op==='refresh'&&tab==='local'){serial++;tab='local';return render();}
  if(op==='enable'){closeSheet();online=true;native.permission(true);return SocialUI.act('account');}
  if(!online||!owner())return sheet('连接私人同步',info,b(online?'pair':'enable',online?'输入连接码':'允许本次联网','primary'));
  if(['points','cloud','refresh'].includes(op)){if(op!=='refresh')tab=op;return load();}
  if(op==='more')return SocialUI.once('vaultMore',()=>load(true));
  if(op==='offer'&&d){
   const l=link(d);
   return sheet('保存「'+d.title+'」','仅供自己的账号读取。保存当前可编辑页面与原始素材，可能含位置。撤销记录不上传。'+(l?'如云端已有更新，本次将停止。':''),
    b('upload,'+i,l?'保存为第 '+(l.revision+1)+' 版':'确认上传','primary')+(l?b('new,'+i,'另存为独立原稿','secondary top'):''));
  }
  if((op==='upload'||op==='new')&&d){
   try{job={owner:owner(),id:d.id};Reading.transfer('syncUp',pack(d,op==='upload'&&link(d)));}
   catch(e){job=null;toast(e.message);}return;
  }
  if(op==='history'&&remote[i]){
   const id=++serial,m=remote[i];
   return SocialUI.once('vaultVersions',async()=>{
    const r=await SocialUI.call('versions',{document:m.document});
    if(page!=='vault'||serial!==id)return;
    versions=r.items;
    sheet(m.title,'选择要恢复的版本。将创建独立副本。',versions.map((v,n)=>row('vault:restore,'+n,'第 '+v.revision+' 版 · '+v.pages+' 页',v.created.slice(0,10)+' · '+(v.bytes/1048576).toFixed(2)+' MB','inbook')).join(''));
   });
  }
  if(op==='restore'&&versions[i])return sheet('恢复第 '+versions[i].revision+' 版？','新建可编辑手帐，保留当前内容。只恢复当前版面，原设备的撤销记录不带入。',b('down,'+i,'恢复为新手帐','primary'));
  if(op==='down'&&versions[i]){job={owner:owner()};return Reading.transfer('syncDown',{id:versions[i].id,owner:owner()});}
  if(!points)return;
  const combined=merge(places(),points.places.map(p=>({name:p.name,p:[p.latitude,p.longitude]})));
  if(op==='merge'){
   const n=combined.length-places().length;
   if(combined.length>150)return toast('合并后超过 150 处，请先整理本机地点。');
   if(!n)return toast('没有需要补回的地点。');
   return sheet('补回 '+n+' 处地点？','按坐标去重，保留本机名称。',b('confirm','合并到本机','primary'));
  }
  if(op==='confirm'&&combined.length<=150&&patch({places:combined})){closeSheet();render();toast('已合并收藏地点');}
  if(op==='send')return sheet('替换云端收藏地点？','将上传本机 '+places().length+' 处地点名称和精确坐标，替换云端 '+points.places.length+' 处。仅自己可见。',b('put','确认替换','primary'));
  if(op==='put')return SocialUI.once('placeSave',async()=>{
   const id=++serial;
   const res=await SocialUI.call('savePlaces',{revision:points.revision,places:places().map(p=>({name:p.name,latitude:p.p[0],longitude:p.p[1]}))});
   if(page==='vault'&&serial===id){points=res;closeSheet();render();toast('已保存收藏地点');}
  });
 }
 return {act,merge,screen,pack,unpack,result,reset};
})();
