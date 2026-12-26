'use strict';
// Local display preferences never enter a post, message, export or account update.
const Look=(()=>{
 const faces='whiteeye snowtit kingfisher sparrow swallow owlet egret robin magpie bluetail mandarin barnowl greattit duckling crane hoopoe'.split(' ');
 const names='绣眼 长尾山雀 翠鸟 麻雀 家燕 小角鸮 白鹭 知更鸟 蓝鹊 蓝尾鸲 鸳鸯 仓鸮 大山雀 小鸭 丹顶鹤 戴胜'.split(' ');
 const frames=['','whiteeye','egret','robin','kingfisher','swallow','finch'];
 const coversList=['','common-kingfisher','mandarin-water','honghu-lotus','summer-palace','trip-dusk'];
 const paper=['','wetland-mist','fern-specimen','ginkgo-vellum','coastal-tide','blossom-paper','mountain-mist','midnight-botanical','pine-frost'];
 const palettes=['','lake','clay','iris'];
 const choices={
  cover:['跟随首页','翠鸟','鸳鸯','荷塘','颐和园','暮色'],
  face:names,frame:['无框','绣眼','白鹭','知更鸟','翠鸟','飞燕','金翅雀'],
  tag:['无标签','林间漫步','湿地常客','观鸟摄影','听声辨鸟','城市观鸟'],
  badge:['不展示','观察鸟种','观察次数'],tone:['松绿','湖蓝','陶土','紫藤'],
  spacing:['舒展','紧凑'],paper:['纯色','晨雾','蕨叶','银杏','潮汐','春樱','远山','夜林','松雪']
 };
 choices.chat=choices.paper;
 const tabs=['个人档案','全局外观','聊天背景'];
 const defaults={cover:0,face:2,frame:0,tag:0,badge:1,tone:0,spacing:0,paper:0,chat:0};
 const local=r=>r&&/^local\/[a-f0-9-]{36}\.jpg$/.test(r.photo);
 const ref=r=>'obs-'+r.id;
 function prefs(){
  const p=Object.assign({},defaults),saved=data.look||{};
  for(const key of Object.keys(p)){
   const v=saved[key];
   if(Number.isInteger(v)&&v>=0&&v<choices[key].length)p[key]=v;
   else if((key==='face'||key==='cover')&&typeof v==='string'&&photo(v))p[key]=v;
  }
  return p;
 }
 function photo(v){
  if(typeof v!=='string')return '';
  const r=records().find(r=>ref(r)===v&&local(r));
  return r?r.photo:'';
 }
 const texture=i=>i?'url("art-'+paper[i]+'-portrait.jpg")':'none';
 function paint(node,p){
  node.dataset.tone=palettes[p.tone];
  node.classList.toggle('close-set',p.spacing===1);
  node.classList.toggle('with-paper',!!p.paper);
  node.classList.toggle('night-paper',paper[p.paper]==='midnight-botanical');
  node.classList.toggle('with-chat',!!p.chat);
  node.style.setProperty('--stationery',texture(p.paper));
  node.style.setProperty('--chat-paper',texture(p.chat));
 }
 function apply(){paint(document.body,prefs());}
 function portrait(p,frame=p.frame){
  const custom=photo(p.face);
  return Portraits.face({avatar:'bird-'+faces[p.face],frame:frames[frame]},'',false,true,custom);
 }
 function header(p=prefs(),preview=false){
  const name=data.nick||'观鸟人',src=photo(p.cover)||((coversList[p.cover]||covers[data.cover][0])+'.jpg');
  const n=p.badge===1?lifeList().length:records().length;
  const marks=[p.tag?choices.tag[p.tag]:'',p.badge&&n?n+(p.badge===1?' 种鸟':' 次观察'):''].filter(Boolean);
  return '<section class="look-card"><img class="scenery" src="'+src+'" alt="">'+
   (preview?'':'<button class="dress" data-act="look:open">'+icon('palette',18)+' 装扮</button>')+
   '<div class="calling">'+portrait(p)+'<div><strong>'+esc(name)+'</strong><small>本机档案'+
   (marks.length?' · '+marks.join(' · '):'')+'</small></div>'+(preview?'':circle('nickname','edit','修改昵称'))+'</div></section>';
 }
 let draft,tab,photos,fromChat;
 function sample(){
  if(tab===0)return header(draft,true);
  if(tab===2)return '<div class="chat-sample"><span class="bubble">听见翠鸟的叫声了吗？</span><div class="self"><span class="bubble">在芦苇旁边！</span></div></div>';
  return '<div class="paper-sample"><div>'+icon('journal')+'<b>我的手帐</b><span>新建</span></div><div>'+icon('calendar')+'<b>观察日历</b>'+icon('right',17)+'</div></div>';
 }
 function group(key,title,style='',extra=false){
  let items=choices[key].map((name,i)=>[i,name]);
  if(extra)items=photos.map((r,i)=>[ref(r),r.name||'照片 '+(i+1)]);
  if(!items.length)return '';
  return '<fieldset><legend>'+title+'</legend><div class="look-options '+style+'">'+items.map(([v,name],i)=>{
   const action='look:'+key+','+(extra?'p':'')+i;
   let art='',label=name;
   if(extra||key==='cover')art='<img alt="" loading="lazy" src="'+(extra?photos[i].photo:(coversList[i]||covers[data.cover][0])+'.jpg')+'">';
   if(key==='cover'&&!extra&&!i)art='<i class="match-home">'+icon('home',24)+'</i>';
   if(key==='paper'||key==='chat')art=i?'<img alt="" loading="lazy" src="art-'+paper[i]+'-portrait.jpg">':'<i class="plain-paper"></i>';
   if(key==='tone')art='<i class="tint" data-tone="'+palettes[i]+'"></i>';
   if(key==='face'||key==='frame'){
    art=key==='face'?portrait({face:v,frame:0}):portrait(draft,i);
    if(key==='face')label='';
   }
   return '<button data-act="'+action+'" aria-label="'+esc(name)+'" aria-pressed="'+(draft[key]===v)+'">'+art+
     (label?'<span class="caption">'+esc(label)+'</span>':'')+'<i class="tick">'+icon('check',13)+'</i></button>';
  }).join('')+'</div></fieldset>';
 }
 function options(){
  if(tab===0)return group('cover','档案封面','prints')+group('cover','最近的观察 · 设为封面','prints extra',true)+
   group('face','头像','medallions')+group('face','最近的观察 · 设为头像','medallions extra',true)+group('frame','头像框','borders')+
   group('tag','兴趣标签','tags')+group('badge','观察徽章','tags')+
   '<small>徽章按本机记录统计，有记录时显示。鸟友号的公开头像在账号页单独设置。</small>';
  if(tab===1)return group('tone','主题色','inks')+group('spacing','列表间距','gaps')+
   group('paper','背景纸纹','prints')+'<small>地图、相机和手帐画布保留原来的画面。</small>';
  return group('chat','聊天壁纸','prints')+'<small>适用于本机全部私信和群聊，只有你能看到。</small>';
 }
 function refresh(rebuild){
  const node=$('#look');
  paint(node,draft);
  node.querySelector('.look-preview').innerHTML=sample();
  const controls=node.querySelector('.look-controls');
  if(rebuild){
   controls.innerHTML=options()+btn('look:reset','恢复本页默认设置','restore');
   controls.scrollTop=0;
  }
  node.querySelectorAll('[data-act^="look:"]').forEach(el=>{
   if(!el.hasAttribute('aria-pressed'))return;
   const [key,i]=el.dataset.act.slice(5).split(',');
   el.setAttribute('aria-pressed',key==='tab'?tab===+i:draft[key]===(i[0]==='p'?ref(photos[+i.slice(1)]):+i));
  });
 }
 function open(chat){
  fromChat=chat;tab=chat?2:0;draft=prefs();
  photos=records().filter(local).slice(0,12);
  if(document.activeElement)document.activeElement.blur();
  document.body.classList.add('hasSheet');
  overlay.innerHTML='<div class="shade"><section class="sheet" id="look" role="dialog" aria-modal="true" aria-labelledby="look-title">'+
   '<div class="look-head">'+btn('close','取消','')+'<h2 id="look-title">'+(chat?'聊天背景':'外观与装扮')+'</h2>'+btn('look:apply','保存','')+'</div>'+
   '<div class="look-tabs" '+(chat?'hidden':'')+'>'+tabs.map((t,i)=>'<button aria-pressed="false" data-act="look:tab,'+i+'">'+t+'</button>').join('')+
   '</div><div class="look-preview"></div><div class="look-controls"></div></section></div>';
  refresh(true);
  $('#look [data-act="close"]').focus({preventScroll:true});
  Typing.schedule();
 }
 function act(arg){
  const [key,i]=arg.split(',');
  if(arg==='open'||arg==='chat')return open(key==='chat');
  if(!draft||!$('#look'))return;
  if(key==='apply'){
   if(!patch({look:draft}))return;
   const stream=fromChat&&$('.stream');
   const tail=stream&&stream.scrollHeight-stream.clientHeight-stream.scrollTop<16;
   const first=stream&&Array.from(stream.querySelectorAll('.message-line')).find(
     line=>line.getBoundingClientRect().bottom>stream.getBoundingClientRect().top);
   const top=first&&first.getBoundingClientRect().top;
   closeSheet();apply();
   if(stream){
    if(tail)stream.scrollTop=stream.scrollHeight;
    else if(first)stream.scrollTop+=first.getBoundingClientRect().top-top;
    return;
   }
   if(page==='user')render(window.scrollY);
   return toast('已保存到本机');
  }
  if(key==='tab'){tab=+i;return refresh(true);}
  if(key==='reset'){
   for(const k of [['cover','face','frame','badge','tag'],['tone','paper','spacing'],['chat']][tab])draft[k]=defaults[k];
   return refresh(true);
  }
  if(!choices[key])return;
  draft[key]=i[0]==='p'?ref(photos[+i.slice(1)]):+i;
  if(key==='face')$('#look').querySelectorAll('.borders button').forEach((b,j)=>{b.querySelector('.plumage').outerHTML=portrait(draft,j);});
  refresh(false);
 }
 return {apply,header,act,release:()=>{draft=photos=null;}};
})();
