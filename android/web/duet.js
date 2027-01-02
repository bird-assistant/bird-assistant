'use strict';
// Compare two observations by name. This does not identify an individual.
const Duet=(()=>{
 paths.trade='M3 8h17l-5-5M21 16H4l5 5';
 const P=PaperKit,day=r=>Rail.day(r.date)?r.date:'';
 function match(r,name,latin){
  return r.photo&&r.name===name&&(!latin||!r.latin||r.latin===latin);
 }
 function available(name,anchor){
  if(!name||name==='待辨认')return false;
  let photo=anchor?.photo;
  for(const r of records())if(match(r,name,anchor?.latin)){
   if(photo&&photo!==r.photo)return true;
   photo=r.photo;
  }
  return false;
 }
 function entry(name,anchor){
  if(!available(name,anchor))return '';
  return '<button class="duet-entry" data-act="duet:open">'+icon('compare',20)+
    '<span><b>两次相遇</b><small>滑动对照照片 · 合成一页手帐</small></span>'+icon('right',16)+'</button>';
 }
 function open(){
  if(!['journal','record'].includes(page)||FieldPages.active())return;
  const anchor=page==='record'?byId(current):null,name=anchor?anchor.name:exactSpecies;
  if(!available(name,anchor))return;
  const paths=new Set(),key=r=>(day(r)||'z')+(r.observedTime||'');
  const rows=records().filter(r=>match(r,name,anchor?.latin))
   .map(r=>({r,when:r===anchor?'':key(r)})).sort((a,b)=>a.when.localeCompare(b.when)).map(v=>v.r)
   .filter(r=>!paths.has(r.photo)&&paths.add(r.photo));
  const head=rows[0];
  const tail=rows.filter(day).reverse().find(r=>r!==head)||rows[1];
  const pair=day(head)&&day(tail)&&key(head)>key(tail)?[tail,head]:[head,tail];
  const f=FieldPages.push('两次相遇','duet');
  f.duet={rows,name,pair,side:false,percent:50};
  fill(f);
 }
 function label(r){return [day(r)||'日期未知',day(r)&&r.observedTime].filter(Boolean).join(' ');}
 function interval(a,b){
  if(!day(a)||!day(b))return '按记录对照';
  const days=Math.abs(Date.parse(day(a))-Date.parse(day(b)))/86400000;
  return days?'相隔 '+days+' 天':'同一天';
 }
 function fill(f){
  const s=f.duet,[a,b]=s.pair;
  f.body.innerHTML='<div class="duet-title"><h2>'+esc(s.name)+'</h2><span>'+interval(a,b)+'</span></div>'+
   '<div class="duet-main"><div class="duet-photos" style="--seam:'+s.percent+'%">'+
    [a,b].map((r,i)=>'<div class="duet-panel"><img draggable="false" alt="'+(i?'右':'左')+'图，'+esc(label(r))+'" src="'+esc(r.photo)+'"></div>').join('')+
    '<div class="duet-line"><b>'+icon('back',14)+icon('right',14)+'</b></div>'+
    '<input aria-label="拖动对照两张照片" type="range" min="0" max="100" value="'+s.percent+'"></div>'+
    '<div class="duet-dates">'+s.pair.map((r,i)=>'<button data-act="duet:choose,'+i+'"><span>'+(i?'乙':'甲')+' · '+esc(day(r)||'日期未知')+'</span><small>'+
    (s.rows.length>2?'更换照片':esc(day(r)&&r.observedTime||'查看原图'))+'</small></button>').join('')+'</div></div>'+
    '<section class="duet-tools"><div class="duet-controls">'+btn('duet:mode','','secondary','compare')+btn('duet:swap','交换','secondary','trade')+'</div>'+
    '<p class="duet-tip"></p><p>以本机鸟名配对，可能是不同个体。拍摄角度、光线和距离都会影响外观。</p>'+
    '<div class="duet-state" role="status"></div>'+btn('duet:preview','合成一页手帐','primary','journal')+'</section>';
  const frame=f.body.querySelector('.duet-photos'),slide=frame.querySelector('input');
  slide.oninput=()=>{
   const before=s.percent;s.percent=+slide.value;
   frame.style.setProperty('--seam',s.percent+'%');
   if(s.percent===50&&before!==50)Outing.hit();
  };
  const make=f.body.querySelector('[data-act="duet:preview"]');
  make.disabled=true;
  const images=[...frame.querySelectorAll('img')];
  const ready=()=>{
   if(!frame.isConnected)return;
   const failed=images.some(img=>img.complete&&!img.naturalWidth);
   make.disabled=!images.every(n=>n.complete&&n.naturalWidth);
   f.body.querySelector('.duet-state').textContent=failed?'照片未能打开，请更换照片或检查本机素材。':make.disabled?'正在读取两张照片…':'';
  };
  images.forEach(n=>{n.onload=n.onerror=ready;});
  ready();mode(f);
 }
 function mode(f){
  const s=f.duet,frame=f.body.querySelector('.duet-photos');
  frame.classList.toggle('beside',s.side);
  frame.querySelector('input').disabled=s.side;
  f.body.querySelector('[data-act="duet:mode"] span').textContent=s.side?'滑动对照':'并排查看';
  f.body.querySelector('.duet-tip').textContent=s.side?'按原图比例显示两张照片。':'左右拖动分界线，移到两端可看完整照片。';
 }
 function choose(f,index){
  const s=f.duet,r=s.pair[index];
  if(s.rows.length===2)return sheet(label(r),'本机观察原图','<img class="duet-whole" alt="观察照片" src="'+esc(r.photo)+'">');
  sheet('更换'+(index?'乙':'甲')+'图','同名观察中的照片，每个文件只列一次。',
   '<div class="duet-pick"></div>'+btn('duet:more','再看 20 张','secondary top'));
  s.pick={index,limit:0};
  more(f);
 }
 function more(f){
  const node=$('.duet-pick'),s=f.duet;
  if(!node||!s.pick)return;
  const {index,limit}=s.pick;
  node.insertAdjacentHTML('beforeend',s.rows.slice(limit,limit+20).map((r,j)=>
   '<button data-act="duet:take,'+(limit+j)+'" '+(s.pair.includes(r)?'disabled':'')+'><img alt="" loading="lazy" decoding="async" src="'+esc(tileSource(r.photo))+'">'+
   '<span>'+esc(label(r))+'</span><small>'+esc(s.pair.includes(r)?(s.pair[0]===r?'甲图':'乙图'):'选为'+(index?'乙':'甲')+'图')+'</small></button>').join(''));
  s.pick.limit+=20;
  node.nextElementSibling.hidden=s.rows.length<=s.pick.limit;
 }
 function compose(s,images,dates){
  const assets=s.pair.map((r,i)=>({src:r.photo,persisted:true,width:images[i].naturalWidth,height:images[i].naturalHeight,label:dates?day(r)||'日期未知':(i?'乙':'甲')}));
  const ratios=assets.map(a=>a.width/a.height);
  // Optimize total visible area using two uncropped, facing frames.
  const area=(r,w,h)=>Math.min(w,h*r)**2/r;
  const across=ratios.reduce((n,r)=>n+area(r,372,706)-area(r,756,363),0)>0;
  const title=Array.from(s.name).slice(0,18).join('');
  const d=P.makeJournal(assets,title,'3:4','minimal');
  const photos=d.elements.filter(e=>e.type==='photo'),heading=P.journalHeading(d);
  d.background='#f7f1dd';d.paper='plain';
  d.elements=[heading];
  function setText(e,text,x,y,w,size,max,color,align='left',isHeading=false){
   Object.assign(e,{x,y,w,color,font:'serif',fontSize:size,textAlign:align,titleSize:size,text:isHeading?'':text});
   delete e.maxLines;
   while(P.fullTextHeight(e,d)>max&&e.fontSize>19){e.fontSize-=2;e.titleSize=e.fontSize;}
   e.h=P.fullTextHeight(e,d);
   if(e.h>max||P.textLayout(e,d).overflow)throw Error('这行文字过长，请缩短鸟名。');
   if(!isHeading)d.elements.push(e);
  }
  const text=(...args)=>setText(P.element('text'),...args);
  setText(heading,title,64,99,770,61,91,'#14463b','left',true);
  text('羽 迹     /     两 次 相 遇',68,49,755,26,48,'#99633a');
  for(let i=0;i<2;i++){
   const photo=photos[i],w=Math.min(across?372:756,(across?706:363)*ratios[i]),h=w/ratios[i];
   const x=across?i?464:436-w:450-w/2;
   const y=across?543-h/2:!i?558-h:626;
   Object.assign(photo,{x,y,w,h,rotation:0,ratioLock:'current',borderWidth:0,cornerRadius:0,zoom:1});
   d.elements.push(photo);
   const cap=P.element('text',{photoId:photo.id});
   const words=(i?'02':'01')+(dates?'    /    '+assets[i].label:'');
   const column=across?372:Math.max(w,316);
   setText(cap,words,across?i?464:64:450-column/2,across?930:i?1004:573,column,28,46,'#865330',across&&i?'right':'left');
  }
  text('FIELD PAIR   /   01',66,1094,386,24,57,'#486c57');
  const mark=P.journalDecorations.find(e=>e.id==='swallow');
  d.elements.push(P.element('swallow',{x:681,y:1059,w:107,h:107*mark.height/mark.width,ornamentOriginalRatio:mark.height/mark.width,ornamentRatioLocked:true}));
  if(!P.validJournal(d))throw Error('图片比例不适合这页手帐，可选另外两张照片。');
  return d;
 }
 async function preview(f){
  const s=f.duet;
  const images=[...f.body.querySelectorAll('.duet-photos img')];
  if(images.some(n=>!n.naturalWidth))return;
  sheet('两次相遇 · 排版预览','默认只带入照片与鸟名。照片本身可能含有隐私。手帐会存到本机，原观察保留。','<div class="duet-proof"></div>'+
   '<label class="duet-showday"><input type="checkbox">印上两次日期</label>'+btn('duet:save','存为新手帐并编辑','primary','journal'));
  const host=$('.duet-proof'),save=$('[data-act="duet:save"]'),dates=$('.duet-showday input');
  let ticket=0;
  const draw=async()=>{
   const token=++ticket;save.disabled=true;s.proof=null;
   try{
    const book=compose(s,images,dates.checked);
    const canvas=document.createElement('canvas');canvas.width=630;canvas.height=840;
    canvas.getContext('2d').scale(.7,.7);
    await P.renderJournal(canvas,book);
    if(!host.isConnected||f!==FieldPages.current()||token!==ticket)return;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','两张照片的单页手帐预览');
    host.replaceChildren(canvas);s.proof=book;save.disabled=false;
   }catch(e){if(host.isConnected&&token===ticket)host.textContent=e.message||'预览未能生成，请重试。';}
  };
  dates.onchange=draw;draw();
 }
 function act(arg){
  const [op,v]=arg.split(',');
  if(op==='open')return open();
  const f=FieldPages.current(),s=f?.duet;if(!s)return;
  if(op==='mode'){s.side=!s.side;mode(f);Outing.hit();return;}
  if(op==='swap'){s.pair.reverse();s.percent=100-s.percent;fill(f);Outing.hit();return;}
  if(op==='choose')return choose(f,+v);
  if(op==='more')return more(f);
  if(op==='take'&&$('.duet-pick')&&s.pick&&s.rows[+v]&&!s.pair.includes(s.rows[+v])){
   s.pair[s.pick.index]=s.rows[+v];s.pick=null;closeSheet();fill(f);return;
  }
  if(op==='preview')return preview(f);
  if(op==='save'&&s.proof&&$('.duet-proof canvas')&&!$('[data-act="duet:save"]').disabled){
   if(s.pair.some(r=>byId(r.id)?.photo!==r.photo))return toast('照片记录已变化，请重新打开');
   const book=s.proof;
   if(Studio.adopt(book))closeSheet();
  }
 }
 return {act,entry};
})();
