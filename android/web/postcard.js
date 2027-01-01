'use strict';
// The reverse exists only on this device. Sharing paints a separate, opt-in
// front using the export controls. Neither surface reads location metadata.
const Postcard=(()=>{
 const scenes=[
  ['#a2d3ca','#fbe3ad','#fff1bd','#659182','#377267','#22564f','#6e9f91','#173e35','#fff7d9'],
  ['#193858','#df955a','#f9d67e','#765d61','#364659','#182f3a','#364f57','#152331','#ffcf81'],
  ['#152244','#6c89a7','#fbf8d6','#3d5f75','#233e5d','#13294b','#345370','#0f1f3c','#e2e5f9']
 ];
 function picture(c,index,r){
  const [top,sky,sun,far,near,edge,lake,ink,gleam]=scenes[index]||scenes[0];
  c.save();c.translate(75,149);c.beginPath();c.rect(0,0,930,768);c.clip();
  const grad=c.createLinearGradient(0,0,0,506);
  grad.addColorStop(0,top);grad.addColorStop(1,sky);
  c.fillStyle=grad;c.fillRect(0,0,930,768);
  function path(color,d){c.fillStyle=color;c.fill(new Path2D(d));}
  function dot(color,x,y,radius){c.fillStyle=color;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();}
  if(index===2)for(let i=0;i<49;i++)dot(gleam,(i*847+61)%930,(i*i*357+79)%304,i%3?1.3:2.5);
  dot(sun,645,254,97);
  path(far,'M0 335Q78 291 135 313C265 365 265 263 380 290Q507 347 584 311Q689 263 760 321L930 282V522H0Z');
  path(near,'M0 321Q56 330 127 380C212 447 338 313 518 389Q610 432 758 340Q850 276 930 291V554H0Z');
  path(edge,'M0 355Q294 421 373 446Q490 480 741 401Q902 338 930 361V562H0Z');
  c.fillStyle=lake;c.fillRect(0,489,930,279);
  for(let i=0;i<53;i++){
   const x=(97*i+333)%980,y=491+(i*i*71+39*i)%283;
   c.globalAlpha=.14+(i%8)*.013;c.fillStyle=gleam;c.fillRect(x,y,15+(i*33)%106,2+i%3);
  }
  for(let i=0;i<25;i++){
   c.globalAlpha=.84-i*.022;c.fillStyle=gleam;
   const width=32+((23*i+89)%97)*(1-i/31);
   c.fillRect(645-width/2+34*Math.sin(i*1.91),491+i*9,width,3+i%3);
  }
  c.globalAlpha=1;
  function swallow(x,y,scale,angle){
   c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
   path(ink,'M-125 -41Q-53 -47 -9 -6L7 -13Q17 -15 23 -10L36 -10L23 -4Q76 -54 137 -56Q89 -41 68 -11Q34 -4 10 16L-2 18L-43 43L-21 16L-65 28L-24 2Q-48 -18 -77 -19Q-103 -39 -125 -41Z');
   c.restore();
  }
  swallow(345,213,.84,-.15);swallow(195,296,.42,.23);swallow(452,292,.26,.02);
  path(ink,'M0 616Q89 646 201 734L413 768H0Z M546 768Q774 733 930 621V768Z');
  function reed(x,y,sz,dir){
   c.save();c.translate(x,y);c.scale(sz*dir,sz);
   path(ink,'M-3 0Q3 -138 39 -220Q12 -132 4 0Z M4 -48Q20 -138 97 -141Q25 -120 4 -48 M-1 -77Q6 -164 -47 -194Q-10 -159 -1 -77');
   c.translate(39,-218);c.rotate(.36);
   path(ink,'M0 8C-16 -4 -11 -76 0 -83C10 -83 13 -12 0 8');
   c.restore();
  }
  for(let i=0;i<10;i++){
   reed(i*26-7,775,1.28-i*.085+(i%3)*.17,i%3?1:-1);
   reed(935-i*19,771,1.03-i*.07+(i%2)*.19,i%4?-1:1);
  }
  c.restore();
 }
 function frame(r){
  return '<div class="log-paper">'+paperFace('journal',1080,1440)+
   '<button data-act="postcard:turn" aria-label="翻面，查看本机相遇记录" aria-pressed="false" class="log-turn">'+
    '<span class="log-back" hidden></span><span class="log-corner">'+icon('trade',17)+'<span>翻面</span></span></button>'+
    '<button class="log-before" data-act="postcard:prior" hidden></button></div>';
 }
 function summary(r){
  const known=r.name&&r.name!=='待辨认';
  const dated=Rail.day(r.date),days=new Set(),months=new Array(12).fill(0);
  let today=0,sightings=0;
  for(const v of records()){
   if(dated&&v.date===r.date)today++;
   if(!known||v.name!==r.name)continue;
   sightings++;
   if(!Rail.day(v.date)||days.has(v.date))continue;
   days.add(v.date);months[+v.date.slice(5,7)-1]++;
  }
  const ordered=Array.from(days).sort(),i=ordered.indexOf(r.date);
  const prev=i>0?ordered[i-1]:'',gap=prev?(Date.parse(r.date)-Date.parse(prev))/86400000:0;
  return {known,dated,today,sightings,months,first:ordered[0],days:ordered.length,index:i,prev,gap};
 }
 function reverse(r,s){
  const peak=Math.max(1,...s.months);
  const words=s.known&&s.dated?s.index===0?'本机最早记录日':'距上一次 '+s.gap+' 天':
   s.dated?'同日共有 '+s.today+' 条记录':'这次相遇没有日期';
  const detail=s.known?s.days+' 个观察日　/　'+s.sightings+' 条同名记录':'可在编辑记录时补上鸟名';
  const chart=s.days?'<span class="log-seasons" role="img" aria-label="历年按月天数，'+s.months.map((d,i)=>(i+1)+' 月 '+d+' 天').join('，')+'">'+
   s.months.map((d,i)=>'<span class="'+(s.dated&&+r.date.slice(5,7)===i+1?'active':'')+'"><i style="height:'+(d?10+90*d/peak:3)+'%"></i>'+ (i+1)+'</span>').join('')+'</span>':'';
  const legend=s.days?'历年同名观察天数 · 月份':'留在本机的相遇';
  return '<span class="log-sub">羽迹　 /　 相遇簿　　'+esc(s.dated?r.date:'日期未记')+'</span>'+
    '<strong>'+esc(r.name||'待辨认')+'</strong><span class="log-stamp">'+esc(words)+'</span>'+
    '<span class="log-copy">'+esc(detail)+'</span>'+chart+'<span class="log-sub">'+legend+'</span>'+
    '<span class="log-memo">'+esc(r.note||(s.prev?'上次记录于 '+s.prev:'完整记录在卡片下方'))+'</span>';
 }
 function turn(action){
  if(page!=='record')return;
  const button=$('.log-turn'),r=byId(current);if(!button||!r)return;
  const back=button.querySelector('.log-back'),front=$('#journal'),visible=back.hidden;
  const prior=$('.log-before');
  if(action==='prior'){
   if(back.hidden||prior.hidden)return;
   const date=summary(r).prev;
   if(!date)return;
   const target=records().find(v=>v.name===r.name&&v.date===date);
   if(!target)return toast('上一次记录已更改');
   historyStack.push(['record',window.scrollY,chosen,'',r.id]);
   current=target.id;render();Outing.hit();return;
  }
  if(visible){
   const info=summary(r);
   back.innerHTML=reverse(r,info);
   prior.hidden=!info.prev;
   if(info.prev)prior.textContent='上次 · '+info.prev+'  ›';
  }else prior.hidden=true;
  front.style.visibility=visible?'hidden':'visible';back.hidden=!visible;
  button.setAttribute('aria-pressed',String(visible));
  button.setAttribute('aria-label',visible?'翻回正面，查看相遇卡':'翻面，查看本机相遇记录');
  button.querySelector('.log-corner span').textContent=visible?'正面':'翻面';
  if(action==='return'){prior.focus({preventScroll:true});return;}
  const host=button.parentNode;
  if(!Motion.less()&&host.animate){
   host.flip?.cancel();
   const angle=visible?51:-51;
   host.flip=Motion.playEffect(host,[{transform:'perspective(900px) rotateY('+angle+'deg) scale(.94)',opacity:.55},
    {transform:'perspective(900px) rotateY(0) scale(1)',opacity:1}],{duration:290,easing:'cubic-bezier(.22,.78,.22,1)'});
  }
  Outing.hit();
 }
 return {frame,picture,turn,summary};
})();
