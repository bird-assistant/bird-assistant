'use strict';
// Keep the original carousel projection and gesture thresholds. Move the whole book as one surface.
// This adapter owns the Android pointer stream and a bounded window of real covers.
const Deck=(()=>{
 const P=PaperKit, books=()=>data.books||[], reduce=()=>Motion.less();
 const b=(key,title,css,icon)=>btn('sd:'+key,title,css,icon);
 const count=d=>d.pages?d.pages.length:1;
 let focus='',active=null,examples=null,exampleIndex=0,exampleMode=false;
 Object.assign(paths,{
  bin:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  tune:'M3 7h6m4 0h8M3 17h10m4 0h4M9 5h4v4H9zM13 15h4v4h-4z'
 });
 // Keep the departure backdrop through sheet replacements, saves and Android's chooser.
 let waitForReturn;
 function depart(share){
  const body=document.body;
  body.classList.add('deck-away');
  body.classList.toggle('deck-cloud',share);
  clearTimeout(waitForReturn);
  function resume(){
   if(page==='journal'&&(overlay.firstChild||document.hidden||busy||$('.catcher.gulp'))){
    waitForReturn=setTimeout(resume,90);
    return;
   }
   const host=$('#folio');
   body.classList.remove('deck-away','deck-cloud');
   if(host&&!reduce()){
    host.classList.add('deck-return');
    setTimeout(()=>host.classList.remove('deck-return'),390);
   }
  }
  waitForReturn=setTimeout(resume,60);
 }
 // Only two narrow page edges are exposed. Use the inner paper colour/stock
 // without decoding two more full-resolution photo sets per card.
 function leaves(d){
  return (d.pages||[]).filter(p=>p.id!==d.coverPageId).slice(0,2).map((p,i)=>{
   const stock=p.backgroundImage&&p.backgroundImage.src||'';
   const art=/^[/]journal[/]assets[/]papers[/]([a-z0-9-]+[.]jpg)$/.exec(stock);
   const color=/^#[a-f0-9]{6}$/i.test(p.background)?p.background:'#f6edd8';
   return '<i aria-hidden="true" class="inner-page page-'+i+'" style="background-color:'+color+(art?';background-image:url(art-'+art[1]+')':'')+'"></i>';
  }).join('');
 }
 function samples(){
  if(!examples)examples=[
   ['水上绮色','鸳鸯','mandarin-water',675,0],
   ['枝头的蓝','普通翠鸟','common-kingfisher',800,1],
   ['一池秋光','荷塘','honghu-lotus',800,2]
  ].map(([title,label,src,height,preset])=>{
   const d=P.makeJournal([{src:src+'.jpg',label,width:1200,height,persisted:true}],title);
   P.composePage(d,{},true);
   d.paper='plain';
   d.backgroundImage=P.newJournalBackground('/journal/assets/papers/'+P.journalPresets[preset].variants[d.ratio].file,d.width,d.height,true);
   return d;
  });
  return examples;
 }
 function select(id){focus=id;exampleMode=false;}
 function html(){
  const n=books().length,demo=!n||exampleMode;
  return '<section id="folio" aria-label="我的手帐"><div class="folio-head"><div class="between"><h1>我的手帐<small>'+n+' 册</small></h1>'+
   '<div class="folio-links">'+(n||Originals.bin().length?circle('sd:library','tune','查找与筛选手帐'):'')+b('new','新建','kit-new','plus')+'</div></div>'+
   '<div class="folio-links sublinks">'+(n?(demo?b('mine','返回我的手帐','','back'):b('resumeBook','继续上次编辑','','edit')):'<span>把一次相遇，留在纸上</span>')+
   btn('bk:shelf','鸟友手帐','','inbook')+b('records','观察记录','','journal')+'</div></div>'+
   '<div class="folio-gallery"><div id="carousel" role="group" aria-label="'+(demo?'示例构图':'手帐封面')+'"></div>'+
   '<div class="folio-detail"><div id="pager"></div><div id="folio-title" aria-live="polite"></div><div id="folio-actions"></div>'+
   '<div class="folio-tip"><small>'+(demo?'左右滑动预览示例':'长按封面 · 上滑分享 / 下滑回收')+'</small>'+
   (!demo?b('samples','示例构图',''):b('new','用自己的照片',''))+'</div></div>'+
   '<svg class="drop-bin" viewBox="0 0 42 46" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path class="bin-lid" d="M3 10h36M15 9V5q0-2 2-2h8q2 0 2 2v4"/><path d="M6 15h30l-2 24q0 3-3 3H11q-3 0-3-3ZM16 22v13m10-13v13"/></svg>'+Pelican.art+'<div id="flight" aria-live="polite"></div></div>'+
   '<div class="fog" aria-hidden="true"><img src="cloud-scroll-left.png" alt=""><img src="cloud-scroll-right.png" alt=""><img src="sharing-whisper.png" alt=""></div></section>';
 }
 function mount(){
  if(active){active.dispose();P.clearImages();}
  active=null;
  const host=$('#folio');if(!host)return;
  const demo=!books().length||exampleMode,items=demo?samples():books(),lane=$('#carousel');
  const dots=$('#pager'),prompt=$('#flight'),fog=host.querySelector('.fog');
  const nodes=new Map();
  let index=demo?exampleIndex:Math.max(0,items.findIndex(d=>d.id===focus));
  let state,hold,flight,motion,layout,locked=false,disposed=false,rendering=false;
  const valid=()=>!disposed&&host.isConnected;
  function arrange(){
   const w=lane.clientWidth,h=lane.clientHeight;
   layout=P.journalDeckLayout(w,h);
   for(const [i,card] of nodes){
    const d=items[i],width=layout.deckPaperWidth,height=width*d.height/d.width;
    card.dataset.base='width:'+width+'px;height:'+height+'px;left:'+((w-width)/2)+'px;top:'+((h-height)/2)+'px;';
   }
   pose(0);
  }
  function pose(delta){
   for(const [i,card] of nodes){
    const slot=i-index,dist=Math.abs(slot+delta/layout.deckPitch);
    card.style.cssText=card.dataset.base+P.journalDeckPose(slot,delta,layout.deckPitch);
    // Older WebViews can leave a grey layer instead of painting a decoded
    // image on a rotated plane. Project both edges onto a flat side card.
    // Leave the active cover and the upward/downward gestures untouched.
    if(legacyPaper&&dist>0&&dist<=1.65){
     const g=P.journalDeckGeometry(slot,delta,layout.deckPitch);
     const edge=x=>(g.x+x*Math.cos(g.angle))/(1-(g.z-x*Math.sin(g.angle))/g.perspective);
     const left=edge(-g.width/2),right=edge(g.width/2);
     card.style.transform='translateX('+(left+right)/2+'px) scale('+
      Math.max(.025,(right-left)/g.width)+','+1/(1-g.z/g.perspective)+')';
    }
    if(slot>0&&count(items[index])>1)card.style.left=parseFloat(card.style.left)+Math.min(2,count(items[index])-1)*9*Math.min(1,dist)+'px';
    card.style.visibility=dist>1.65?'hidden':'';
    card.lastChild.style.opacity=Math.min(1,dist)*.26;
   }
   const slots=P.journalDeckDots(index,items.length,delta,layout.deckPitch).filter(t=>t.available&&(delta||t.visible));
   if(!delta)dots.innerHTML=slots.map(t=>'<button aria-label="手帐 '+(t.index+1)+'" aria-current="'+(t.index===index)+'" data-act="sd:at.'+t.index+'"><i></i></button>').join('');
   for(const child of dots.children){
    const t=slots.find(t=>t.index===Number(child.dataset.act.split('.')[1]));
    if(t){child.style.cssText=t.style;child.firstChild.style.cssText=t.dotStyle;}
    else child.style.opacity=0;
   }
  }
  async function paint(){
   if(rendering)return;
   rendering=true;
   while(valid()){
    const next=Array.from(nodes).filter(([,card])=>!card.dataset.ready).sort(([i],[j])=>Math.abs(i-index)-Math.abs(j-index))[0];
    if(!next)break;
    const [i,card]=next,face=card.firstChild,c=paperBuffer(face);
    try{
     const d=P.journalCoverPage(items[i]),size=P.journalThumbnailSize(d.width,d.height,devicePixelRatio);
     c.width=size.width;c.height=size.height;
     c.getContext('2d').scale(c.width/d.width,c.height/d.height);
     await P.renderJournal(c,d);
     if(valid()&&nodes.get(i)===card)await showPaper(face,c);
     if(legacyPaper&&face.src&&nodes.get(i)===card){
      // Use the same decoded thumbnail as the backdrop of this layer. No
      // additional canvas, disk file or network fetch for neighbouring cards.
      face.style.backgroundImage='url("'+face.src+'")';
      face.style.backgroundSize='100% 100%';
     }
     card.dataset.ready='yes';
    }catch(err){card.dataset.ready='failed';card.querySelector('span').textContent='封面加载失败，点按重试';}
   }
   rendering=false;
  }
  function project(){
   if(demo)exampleIndex=index;else focus=items[index].id;
   for(const [i,card] of nodes)if(Math.abs(i-index)>2){card.remove();nodes.delete(i);}
   for(let i=Math.max(0,index-2);i<=Math.min(items.length-1,index+2);i++){
    if(!nodes.has(i)){
     const card=document.createElement('div');
     card.className='leaf-card';card.dataset.index=i;
     card.innerHTML=paperFace()+leaves(items[i])+'<span>正在绘制封面…</span><div class="foil"></div>';
     lane.appendChild(card);nodes.set(i,card);
    }
    nodes.get(i).classList.toggle('front',i===index);
   }
   const d=items[index];
   $('#folio-title').innerHTML='<b>'+esc(d.title)+'</b><small>'+(demo?'示例构图 · 不会自动保存':(index+1)+' / '+items.length+'　·　'+count(d)+' 页　·　'+esc(d.ratio))+'</small>';
   $('#folio-actions').innerHTML=demo?b('copySample','以此为底稿','primary','edit'):
    b('read.'+index,'阅读','primary')+b('revise.'+index,'编辑','secondary')+b('offer','分享','secondary','share')+
    circle('sd:discard','bin','移入原稿回收站');
   arrange();paint();
  }
  function step(i,from=0){
   if(locked||state||i<0||i>=items.length)return;
   const to=(index-i)*layout.deckPitch;
   if(Math.abs(index-i)>1||reduce()||from===to){index=i;project();return;}
   const start=performance.now();
   locked=true;
   function frame(now){
    if(!valid())return;
    const f=Math.min(1,Math.max(0,(now-start)/265));
    if(f<1){pose(to+(from-to)*Math.pow(1-f,3));motion=requestAnimationFrame(frame);}
    else{locked=false;index=i;project();}
   }
   motion=requestAnimationFrame(frame);
  }
  function reset(){
   const used=!!(state||locked);
   clearTimeout(hold);clearTimeout(flight);cancelAnimationFrame(motion);
   const paper=nodes.get(index);
   if(paper&&paper._flight){paper._flight.cancel();delete paper._flight;}
   state=null;locked=false;
   if(valid()){
    if(host.classList.contains('lift')&&!host.classList.contains('flying')&&!reduce()){
     Pelican.retreat(host);
     const paper=nodes.get(index);
     paper.classList.add('settling');setTimeout(()=>paper.classList.remove('settling'),228);
    }
    host.classList.remove('lift','flying','down','bin-ready','fishing');
    fog.style.opacity=0;prompt.textContent='';
    host.classList.remove('quiet-flight');
    arrange();
   }
   return used;
  }
  function arm(){
   if(!state||!valid()||overlay.firstChild||document.hidden||busy)return reset();
   const card=nodes.get(index),r=card.getBoundingClientRect(),box=host.getBoundingClientRect();
   const top=Math.max(box.top,root.querySelector('header').getBoundingClientRect().bottom,0);
   const bottom=Math.min(box.bottom,nav.getBoundingClientRect().top,innerHeight);
   const room=bottom-top,side=host.querySelector('.folio-head').getBoundingClientRect().right<=r.left;
   if(room<130||!r.width||!r.height)return reset();
   // Match shelf.ts. Let the cloud cover the shelf controls, never the resting cover.
   const heading=host.querySelector('.folio-head'),tiny=room<520;
   const cloud=P.paperCloudBounds(top,heading.firstChild.getBoundingClientRect().bottom,
    heading.lastChild.getBoundingClientRect().bottom,r.top,tiny);
   const mist=side?Math.min(122,room*.35):Math.max(48,Math.min(room*.32,cloud.height));
   const core=top+.61*mist;
   Object.assign(state,{armed:true,card,top,bottom,room,side,mist,w:r.width,h:r.height,
    origin:r.top+r.height*.6,core,viewport:innerHeight,quiet:reduce(),offset:Math.min(2,count(items[index])-1)});
   const gallery=lane.parentNode.getBoundingClientRect(),x=r.left+r.width/2;
   const width=Math.min(42,Math.max(28,room*.09),r.width*.49);
   const mouth=bottom-width*1.1-(side?8:Math.min(87,room*.135));
   Object.assign(state,{width,mouth,clearance:Math.min(x,innerWidth-x,x-box.left,box.right-x)-5});
   const bin=host.querySelector('.drop-bin');
   bin.style.cssText='width:'+width+'px;top:'+(mouth-gallery.top)+'px;left:'+(x-gallery.left-width/2)+'px';
   if(!state.quiet)Pelican.arm(host,state,x,gallery);
   // Keep the fanned lower corner just clear of the tip until the finger lets go.
   state.rest=state.mouth-Math.max(5,r.height*(.021+.008*state.offset));
   fog.style.height=mist+'px';fog.style.top=top-box.top+'px';
   host.classList.remove('deck-return');host.classList.toggle('quiet-flight',state.quiet);
   host.classList.add('lift');
   lift(0,0);
  }
  // Keep the same transform order, 60% pivot, resistance, roll and 880 px
  // perspective used by the mini-program. Only the target is Android-specific.
  function transform(style,drift){
   const value=style.split(';')[0].slice('transform:'.length);
   return 'translateX('+drift+'px) '+value;
  }
  function release(s,down){
   if(s.quiet)return;
   const u=s.bird?s.bird.u:1;
   const goal=down?P.paperDeletePose(1,0,s.mouth+42*u-s.origin,s.w,s.h,true):
    P.paperSharePose(1,s.origin,s.w,s.h,s.top,s.core,true).style;
   const end=transform(goal,0),start=performance.now();
   if(!down)fog.style.opacity='1';
   // Seek a single transform animation with the same clock as the beak.
   // Large landscape covers need additional clearance inside the bill.
   const fit=down?Math.min(1,40*u/(Math.max(s.w,s.h)*.055)):1;
   const target=end+' scale('+fit+')';
   const frames=[{transform:s.card.style.transform+' scale(1)'}];
   if(down){
    // Cross the bill tip only after the widest trailing sheet fits between the jaws.
    const above=P.paperDeletePose(1,0,s.mouth-10*u-s.origin,s.w,s.h,true);
    frames.push({offset:.56,transform:transform(above,0)+' scale('+fit+')'});
   }
   frames.push({transform:target});
   const anim=s.card.animate&&s.card.animate(frames,{duration:1000,fill:'both'});
   if(anim){anim.pause();anim.currentTime=0;s.card._flight=anim;}
   function frame(now){
    if(!valid()||!locked)return;
    const t=Math.max(0,Math.min(1,(now-start)/(down?525:405)));
    const f=Math.min(1,t/(down ? .70 : 1));
    const q=down?f:1-(1-f)*(1-f);
    if(anim)anim.currentTime=q*1000;
    else s.card.style.transform=target;
    if(down)Pelican.pose(s,1,0,Math.min(1,Math.max(0,(t-.67)/.30)));
    s.card.style.opacity=String(Math.min(1,Math.max(0,down?(.78-t)/.13:(1-t)/.42)));
    if(t<1)motion=requestAnimationFrame(frame);
   }
   motion=requestAnimationFrame(frame);
  }
  function lift(dx,dy){
   const s=state,drag=P.paperDrag(dx,dy,s.viewport);
   if(drag.cancel){reset();return;}
   const down=drag.down;
   s.intent=drag.action;
   host.classList.toggle('down',down);
   host.classList.toggle('bin-ready',drag.action==='delete');
   const distance=Math.max(100,Math.abs(s.core-36-s.origin));
   const t=down?drag.progress:drag.up?Math.min(.96,-dy/distance):0;
   const share=P.paperSharePose(t ? .13+.87*t : 0,s.origin,s.w,s.h,s.top,s.core);
   const style=down?P.paperDeletePose(t,0,s.rest-s.origin,s.w,s.h):share.style;
   const drift=Math.max(-10,Math.min(10,dx*.26))*(1-t);
   s.card.style.transform=s.quiet?'none':transform(style,drift);
   s.pose={centre:s.origin+(s.rest-s.origin)*t};
   Pelican.pose(s,down?t:0,drift);
   fog.style.opacity=drag.up?String(Math.max(share.fog*Math.min(1,-dy/24),Math.min(.35,-dy/120))):'0';
   const label=down?(drag.action?'松手，确认移入回收站':'下滑回收 · 松开取消'):(drag.action?'松手，选择分享方式':'上滑分享 · 下滑回收');
   if(prompt.textContent!==label)prompt.textContent=label;
  }
  lane.oncontextmenu=ev=>ev.preventDefault();
  lane.onpointerdown=ev=>{
   if(state)return reset();
   if(locked||!ev.isPrimary||ev.button!==0||busy||overlay.firstChild)return;
   const card=ev.target.closest('.leaf-card');
   state={id:ev.pointerId,x:ev.clientX,y:ev.clientY,at:card?Number(card.dataset.index):-1,scroll:scrollY,delta:0};
   nodes.get(index).classList.remove('settling');
   capturePaper(lane,ev);
   if(!demo&&state.at===index)hold=setTimeout(arm,P.PAPER_HOLD_MS);
  };
  lane.onpointermove=ev=>{
   if(!state||ev.pointerId!==state.id)return;
   const dx=ev.clientX-state.x,dy=ev.clientY-state.y;
   if(state.armed)return lift(dx,dy);
   if(!state.axis){
    if(Math.hypot(dx,dy)<=P.PAPER_HOLD_SLOP)return;
    clearTimeout(hold);state.axis=Math.abs(dx)>Math.abs(dy)*1.25?'x':'y';
   }
   if(state.axis==='y'){window.scrollTo(0,state.scroll-dy);return;}
   const edge=dx>0?index===0:index===items.length-1,pitch=layout.deckPitch;
   state.delta=Math.max(-pitch,Math.min(pitch,dx*(edge ? .22 : .85)));
   pose(state.delta);
  };
  lane.onpointerup=ev=>{
   if(!state||ev.pointerId!==state.id)return;
   clearTimeout(hold);
   const s=state,dx=ev.clientX-s.x,dy=ev.clientY-s.y;
   if(s.armed){
    const action=P.paperDrag(dx,dy,s.viewport).action;
    if(!action||action==='delete'&&s.intent!=='delete'||action==='share'&&s.intent==='delete')return reset();
    if(action==='share'&&s.intent!==action)lift(dx,dy);
    host.classList.add('flying');locked=true;state=null;release(s,action!=='share');
    flight=setTimeout(()=>{
     if(!valid())return;
     const ok=!overlay.firstChild&&!document.hidden&&!busy;
     if(ok)depart(action==='share');
     reset();
     if(ok)act(action==='share'?'sd:offer':'sd:discard');
     if(ok&&s.bird&&action==='delete')Pelican.park(s.bird);
    },s.quiet?0:action==='delete'?565:440);
    return;
   }
   state=null;
   if(!s.axis&&Math.hypot(dx,dy)<=P.PAPER_HOLD_SLOP){
    if(s.at!==index)return step(s.at);
    const card=nodes.get(index);
    if(card.dataset.ready==='failed'){delete card.dataset.ready;paint();return;}
    return act(demo?'sd:copySample':'sd:read.'+index);
   }
   const i=index+(dx<0?1:-1);
   if(s.axis!=='y'&&Math.abs(dx)>=Math.max(54,lane.clientWidth*.16)&&Math.abs(dx)>Math.abs(dy)*1.3&&i>=0&&i<items.length)step(i,s.delta);
   else step(index,s.delta);
  };
  lane.onpointercancel=reset;
  lane.onlostpointercapture=()=>{if(state)reset();};
  paperTouches(lane);
  active={reset,step,current:()=>items[index],dispose(){reset();disposed=true;}};
  project();
 }
 window.addEventListener('resize',()=>{if(active)active.reset();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)active.reset();});
 return {html,mount,select,library:Originals.library,cancel:()=>active&&active.reset(),current:()=>active&&active.current(),
  step:i=>active&&active.step(i),demo:enabled=>{exampleMode=enabled;render();}};
})();
