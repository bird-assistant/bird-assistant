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
 function depart(share,flight){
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
   if(host)Pelican.dismiss(flight.perched);
   body.classList.remove('deck-away','deck-cloud','deck-lit');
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
  // Reuse at most two recently seen covers on a reverse swipe. Retain
  // no document or image across saves, account changes or a new mount.
  const nodes=new Map(),recent=new Map();
  function detach(i,card){
   card.remove();nodes.delete(i);
   if(card.dataset.ready!=='yes')return;
   recent.set(i,card);
   if(recent.size>2)recent.delete(recent.keys().next().value);
  }
  let index=demo?exampleIndex:Math.max(0,items.findIndex(d=>d.id===focus));
  let state,hold,flight,motion,layout,locked=false,disposed=false,rendering=false;
  const valid=()=>!disposed&&host.isConnected;
  function arrange(){
   // Reserve the actual navigation and action heights. A larger heading or
   // a wrapped label must not put the last action behind the bottom bar.
   if(!host.classList.contains('lift')){
    lane.style.height='';
    const tip=host.querySelector('.folio-tip');
    if(tip&&tip.offsetHeight&&innerHeight>=innerWidth&&innerWidth<700){
     const overflow=Math.ceil(tip.getBoundingClientRect().bottom+window.scrollY+nav.offsetHeight+9-innerHeight);
     if(overflow>0)lane.style.height=Math.max(140,lane.clientHeight-overflow)+'px';
    }
   }
   const w=lane.clientWidth,h=lane.clientHeight;
   layout=P.journalDeckLayout(w,h);
   for(const [i,card] of nodes){
    const d=items[i],width=layout.deckPaperWidth,height=width*d.height/d.width;
    card.dataset.base='width:'+width+'px;height:'+height+'px;left:'+((w-width)/2)+'px;top:'+((h-height)/2)+'px;';
   }
   pose(0);
  }
  // On early WebViews a rotated texture can disappear after it leaves
  // the centre slot. Compute the same camera projection in two dimensions.
  // The near and far edges shrink independently, including mid-swipe.
  function edgeView(card,slot,delta){
   const g=P.journalDeckGeometry(slot,delta,layout.deckPitch);
   if(!g.distance||Math.abs(g.distance)>1.65)return;
   const half=g.width/2,cos=Math.cos(g.angle),sin=Math.sin(g.angle);
   const edge=x=>g.perspective/(g.perspective-g.z+x*sin);
   const l=edge(-half),r=edge(half),lo=(g.x-half*cos)*l,hi=(g.x+half*cos)*r;
   const high=Math.max(l,r),dl=50*(1-l/high),dr=50*(1-r/high);
   const end=(a,b)=>a+'% '+b+'%';
   const points=[end(0,dl+4),end(1,dl+2),end(5,dl+.4),end(10,dl),end(90,dr),
    end(95,dr+.4),end(99,dr+2),end(100,dr+4),end(100,96-dr),end(99,98-dr),
    end(95,99.6-dr),end(90,100-dr),end(10,100-dl),end(5,99.6-dl),end(1,98-dl),end(0,96-dl)];
   card.style.transform='translateX('+((lo+hi)/2)+'px) scale('+((hi-lo)/g.width)+','+high+')';
   card.style.webkitClipPath='polygon('+points.join(',')+')';
  }
  function pose(delta){
   for(const [i,card] of nodes){
    const slot=i-index,distance=slot+delta/layout.deckPitch,dist=Math.abs(distance);
    card.style.cssText=card.dataset.base+P.journalDeckPose(slot,delta,layout.deckPitch);
    if(legacyPaper)edgeView(card,slot,delta);
    // The side gap follows the book immediately to its left throughout
    // the swipe. Switching the focus index must never move a settled edge.
    if(distance>0&&i>0){
     const pages=Math.min(2,count(items[i-1])-1);
     const gap=Math.min(pages*layout.deckPaperWidth*.033,
      Math.max(0,(layout.deckLaneWidth-layout.deckPaperWidth*1.1)/2-18));
     if(gap)card.style.left=parseFloat(card.style.left)+gap*Math.min(1,distance)+'px';
    }
    // Let the outgoing page disappear behind the stack before it turns edge-on.
    const fade=Math.max(0,Math.min(1,(1.47-dist)/.34));
    if(fade<1)card.style.opacity=String(.9*fade*fade*(3-2*fade));
    card.style.visibility=fade===0?'hidden':'';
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
     card.dataset.ready='yes';
     // A newly focused cover wins over offscreen warm-up work.
     if(valid()&&nodes.get(i)===card&&i===index)await new Promise(ok=>requestAnimationFrame(ok));
    }catch(err){card.dataset.ready='failed';card.querySelector('span').textContent='封面加载失败，点按重试';}
   }
   rendering=false;
  }
  function project(){
   if(demo)exampleIndex=index;else focus=items[index].id;
   for(const [i,card] of nodes)if(Math.abs(i-index)>2)detach(i,card);
   for(let i=Math.max(0,index-2);i<=Math.min(items.length-1,index+2);i++){
    if(recent.has(i)){
     const saved=recent.get(i);recent.delete(i);lane.appendChild(saved);nodes.set(i,saved);
    }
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
   if(!document.body.classList.contains('deck-away'))document.body.classList.remove('deck-lit');
   state=null;locked=false;
   if(valid()){
    if(host.classList.contains('lift')&&!host.classList.contains('flying')&&!reduce()){
     Pelican.retreat(host);
     const paper=nodes.get(index);
     lane.parentNode.classList.add('receding');paper.classList.add('settling');
     setTimeout(()=>{paper.classList.remove('settling');lane.parentNode.classList.remove('receding');},328);
    }
    host.classList.remove('lift','flying','down','bin-ready','fishing');
    lane.style.webkitClipPath='';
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
   const core=.61*(top+mist);
   Object.assign(state,{armed:true,card,top:0,bottom:innerHeight,room:innerHeight,side,mist:mist+top,w:r.width,h:r.height,
    origin:r.top+r.height*.5,core,viewport:innerHeight,quiet:reduce()});
   const gallery=lane.parentNode.getBoundingClientRect(),x=r.left+r.width/2;
   const width=Math.min(42,Math.max(28,room*.09),r.width*.49);
   const mouth=bottom-width*1.1-(side?8:Math.min(87,room*.135));
   Object.assign(state,{width,mouth,clearance:Math.min(x,innerWidth-x,x-box.left,box.right-x)-5});
   const bin=host.querySelector('.drop-bin');
   bin.style.cssText='width:'+width+'px;top:'+(mouth-gallery.top)+'px;left:'+(x-gallery.left-width/2)+'px';
   if(!state.quiet)Pelican.arm(host,state,x);
   // Keep the fanned lower corner just clear of the tip until the finger lets go.
   state.rest=state.mouth-(state.bird?30*state.bird.u:5);
   fog.style.height=state.mist+'px';
   document.body.classList.add('deck-lit');
   host.classList.remove('deck-return');host.classList.toggle('quiet-flight',state.quiet);
   host.classList.add('lift');
   lift(0,0);
  }
  // Project around the same centre as the resting shelf. The far edge
  // reaches 70% of the near edge on the last frame under the finger.
  function projectPaper(s,t,down,end=0){
   const u=s.bird?s.bird.u:1;
   const pitch=down?-28*t-7*end:16*t+23*t*t+4*end;
   const roll=down?0:-3*t*t;
   const lens=s.h*(down?3.15:2.2-.42*t);
   const finish=down?Math.min(.38,74*u/s.w,104*u/s.h):.16;
   const goal=s.core+Math.max(26,.29*s.h);
   // Contract just above the raised bill. Then travel straight through
   // the clear channel between the tips and disappear behind the pouch.
   const into=Math.min(1,end/.4);
   const fit=down?into*into*(3-2*into):end;
   const scale=(1-fit)*(1-(down ? .53 : .395)*t)+fit*finish;

   const rad=Math.PI/180,half=s.h/2;
   const anchor=half*Math.cos(pitch*rad)/(1-half*Math.sin(pitch*rad)/lens);
   // Anchor the lower edge during the catch so shrinking the journal
   // never pulls its bottom back up. The upper edge can only move down.
   const start=s.origin+half;
   const bottom=start+(s.rest-start)*t+(s.mouth+206*u-s.rest)*end*end;
   const centre=down?bottom-scale*anchor:s.origin+(goal-s.origin)*t+(.14*s.mist-goal)*end;
   // The near edge is widest. Keep its midpoint on the original axis.
   const x=scale*anchor*Math.sin(roll*rad);
   const translate='translate('+x+'px,'+(centre-s.origin)+'px)';
   s.pose={t};
   s.card.style.transform=translate+' scale('+scale+') perspective('+lens+'px) rotate('+roll+'deg) rotateX('+pitch+'deg)';
  }
  function release(s,down){
   if(s.quiet)return;
   const from=s.pose,start=performance.now();
   if(down)lane.style.webkitClipPath=s.bird.mask;
   else fog.style.opacity='1';
   function frame(now){
    if(!valid()||!locked)return;
    const t=Math.max(0,Math.min(1,(now-start)/(down?585:405)));
    // A short throw keeps pitching away after lift-off. The descending
    // book stays big until release and only folds into the open bill then.
    const f=Math.min(1,t/(down ? .78 : 1));
    const q=down?f:1-(1-f)*(1-f);
    const sweep=from.t+(1-from.t)*q;
    const end=down?q:q*q;
    projectPaper(s,sweep,down,end);
    if(down)Pelican.pose(s,1,(t-.768)/.224);
    s.card.style.opacity=String(Math.min(1,Math.max(0,down?(.775-t)/.058:(1-t)/.37)));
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
   const distance=Math.max(92,Math.min(245,s.viewport*.235,s.origin*.7));
   // Reuse PaperKit's commit thresholds. Ignore grip tremor and remove
   // the dead zone continuously, without a jump at the first active pixel.
   const travel=Math.abs(dy),slop=12;
   const limit=down&&drag.progress?travel/drag.progress:distance;
   const t=travel<=slop?0:Math.min(1,(travel-slop)/(limit-slop));
   if(!s.quiet)projectPaper(s,t,down);
   Pelican.pose(s,down?t:0);
   fog.style.opacity=drag.up?String(Math.min(1,Math.max(0,-dy-slop)/44)):'0';
   const label=down?(drag.action?'松手，确认移入回收站':'下滑回收 · 松开取消'):(drag.action?'松手，选择分享方式':'上滑分享 · 下滑回收');
   if(prompt.textContent!==label)prompt.textContent=label;
  }
  lane.oncontextmenu=ev=>ev.preventDefault();
  lane.onpointerdown=ev=>{
   if(state)return reset();
   if(document.body.classList.contains('deck-away'))return;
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
     if(ok)depart(action==='share',s);
     reset();
     if(ok)act(action==='share'?'sd:offer':'sd:discard');
     if(ok&&s.bird&&action==='delete')s.perched=Pelican.park(s.bird);
    },s.quiet?0:action==='delete'?615:440);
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
  active={reset,step,current:()=>items[index],dispose(){reset();disposed=true;recent.clear();}};
  project();
 }
 window.addEventListener('resize',()=>{if(active)active.reset();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)active.reset();});
 return {example:()=>samples()[0],html,mount,select,library:Originals.library,cancel:()=>active&&active.reset(),current:()=>active&&active.current(),
  step:i=>active&&active.step(i),demo:enabled=>{exampleMode=enabled;render();}};
})();
