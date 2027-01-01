'use strict';
// Keep feedback tied to the actual operation. Announce its label only once.
// No guessed percentages, polling or timers surviving a screen change.
function waitingTime(target){
 if(!target)return;
 const tag=document.createElement('span'),started=performance.now();
 tag.className='elapsed-time';tag.setAttribute('aria-hidden','true');target.appendChild(tag);
 function pulse(){
  if(!tag.isConnected)return;
  tag.textContent=' · '+Math.floor((performance.now()-started)/1000)+' 秒';
  setTimeout(pulse,1000);
 }
 setTimeout(pulse,1000);
}
const paths={
 discard:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 quill:'M3 21l12-12M6 18l1-7 7-7c2-2 5-2 7-1 1 3 0 6-2 8l-3 3h-4l1 2-2 1zM15 20h6',
 draftPages:'M3 7h13v14H3z M7 3h13v14 M6 11h7 M6 15h6',
 discard:'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
 grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
 palette:'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.6-3.2 2 2 0 0 1 1.6-3.2H18c5.5 0 4-11.6-6-11.6zM7.5 12h.1M10 8h.1m4.3-.4h.1m2.9 3h.1',
 video:'M3 5h12v14H3zM15 10l6-4v12l-6-4',
 mic:'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
 expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
 plane:'M3 4l18 8-18 8 3-8zM6 12h15',
 calendar:'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 14h1M12 14h1M16 14h1M8 17h1M12 17h1',
 compare:'M6 7V4a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-3M3 7h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM2 18l5-5 4 4 3-3 4 4M13 10.7h.2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17v.4',
 storage:'M4 4h16l2 10v6H2v-6zM2 14h20M16 17h2',
 flag:'M5 21V4m0 1c5-5 9 4 15-1v10c-6 5-10-4-15 1',
 smile:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 9v1M16 9v1M8 14q4.2 5 8 0',
 cross:'M6 6l12 12M18 6L6 18',
 copy:'M9 9h11v12H9zM5 15H3V3h11v2',
 group:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20q1-6 8-6t8 6M17 5q5 3 0 6M19 14q3 1 3 5',
 reply:'M10 5L3 12l7 7v-4c5 0 8 1 11 5 0-9-4-11-11-11z',
 refresh:'M21 3v6h-6 M20 9A8.5 8.5 0 1 0 20 16',
 home:'M3 10l9-7 9 7v11H3z M9 21v-7h6v7',
 journal:'M6 3h14v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 3v18 M11 8h6 M11 12h4',
 focus:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5 M8 12h8m-4-4v8',
 chat:'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4z M8 9h8 M8 13h5',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 8 0 0 1 16 0',
 camera:'M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 image:'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1 M3 17l5-5 4 4 4-6 5 6 M10 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
 right:'M9 5l7 7-7 7',back:'M15 5l-7 7 7 7',forward:'M4 12h16m-7-7 7 7-7 7',
 mark:'M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-5-7 5z',
 pushpin:'M15 3l6 6-2 2-2-1-4 5v3l-1 1-7-7 1-1h3l5-4-1-2z M9 15l-6 6',
 edit:'M4 16L16 4l4 4L8 20l-5 1z M13 7l4 4',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 share:'M4 12v9h16v-9M12 16V3m-5 5 5-5 5 5',
 check:'M4 13l5 5L20 6',plus:'M4 12h16M12 4v16',
 moon:'M19 16A9 9 0 0 1 8 4a9 9 0 1 0 11 12z',
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 list:'M3 6h2m3 0h13M3 12h2m3 0h13M3 18h2m3 0h13'
};
const $=s=>document.querySelector(s);
const root=$('#root'),nav=$('nav'),overlay=$('#overlay');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function icon(k,n=22,fill=false){
 return `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="${fill?'currentColor':'none'}"><path d="${paths[k]}"/></svg>`;
}
function btn(action,label,cls='primary',ico){
 return `<button class="${cls}" data-act="${esc(action)}">${ico?icon(ico,20):''}<span>${esc(label)}</span></button>`;
}
function circle(action,k,label,fill=false){
 return `<button aria-label="${label}" class="round" data-act="${esc(action)}">${icon(k,23,fill)}</button>`;
}
// Only list previews use reduced copies. Editors and exports always use the original.
function tileSource(src){
 return native.photoTiles&&/^local\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(src)?'tile/'+src.slice(6):src;
}
document.addEventListener('error',e=>{
 const el=e.target;
 if(el.tagName!=='IMG')return;
 const src=el.getAttribute('src')||'';
 if(/^tile\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(src))el.src='local/'+src.slice(5);
},true);
function row(action,title,small='',k='',photo='',saved=false){
 return `<button data-act="${esc(action)}" class="cell">${photo?`<img src="${esc(tileSource(photo))}" loading="lazy" decoding="async" alt="">`:k?icon(k):''}<div class="body">${esc(title)}${small?`<small>${esc(small)}</small>`:''}</div>${saved?'<span class="saved" aria-label="已收藏">'+icon('mark',18,true)+'</span>':''}${icon('right',16)}</button>`;
}
function bar(title,extra=''){return `<div class="bar">${circle('back','back','返回')}<h2>${esc(title)}</h2><span>${extra}</span></div>`;}
function section(title,extra=''){return `<div class="section"><h2>${esc(title)}</h2>${extra}</div>`;}
function empty(k,title,hint,action=''){return `<div class="empty panel">${icon(k,31)}<h3>${esc(title)}</h3><p>${esc(hint)}</p>${action}</div>`;}
function head(title='羽迹',actions){
 const buttons=actions||circle('guide','search','搜索鸟种')+circle('stars','mark','我的收藏');
 return '<header class="app-head'+(actions?' social-head':'')+'"><div class="brand"><img src="yuji.png" alt=""><span>'+esc(title)+'</span></div><div class="brand-tools">'+buttons+'</div></header>';
}
function choices(){return `<div class="pairs top">${btn('photo:camera','拍照识别','primary','camera')+btn('photo:album','相册选图','secondary','image')}</div>`;}
let timer;
function toast(s){
 clearTimeout(timer);$('#toast').textContent=s;timer=setTimeout(()=>$('#toast').textContent='',3000);
}
function sheet(title,desc,actions){
 IdentityPhoto.clear();
 Motion.clearExit();
 document.body.classList.add('hasSheet');
 overlay.innerHTML=`<div class="shade"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle"><h2 id="sheetTitle">${esc(title)}</h2><p>${esc(desc)}</p>${actions}${btn('close','取消','secondary top sheet-dismiss')}</div></div>`;
 Typing.schedule();
}
function closeSheet(animate=false){
 if(overlay.querySelector("#shelf-volumes"))Volumes.dismiss();
 if(overlay.querySelector('#batch-review'))Reading.abandonBatch();
 if(overlay.querySelector('.creek-calls'))Creek.stop();
 FieldAI.release();
 PhotoIntake.dismiss();
 BookMix.close();
 Film.close();
 IdentityPhoto.clear();
 if(overlay.querySelector('.sign-in'))SocialUI.cancelAuth();
 Transfer.cancel();CloudShelf.closed();
 if(document.getElementById('look'))Look.release();
 if(document.getElementById('plan'))Layout.release();
 if(document.getElementById('bookTitle')){Edition.release();Studio.cancelPicks();}
 if(animate===true)Motion.exit();
 document.body.classList.remove('hasSheet');overlay.innerHTML='';
}
function dateNow(){
 const d=new Date();
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
const palettes=[['#fffaf0','#133f36','#936137'],['#103e35','#fffcda','#f4cc7a'],['#f4f5fa','#253659','#546693']];
// Some early Android WebViews composite a transparent on-screen canvas even
// after successful drawing. Keep the document and exporter unchanged. Only
// these engines use a decoded image for the visible surface.
const legacyPaper=(()=>{
 const v=/Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent);
 return !!v&&Number(v[1])<80;
})();
// A WebView can display pointer-handler properties yet deliver only touch
// events. Route one stream into the same gesture state machines. A Touch
// stays bound to its original element, even after crossing the edge.
function capturePaper(node,event){
 if(!event.fromTouch)node.setPointerCapture(event.pointerId);
}
function paperTouches(node,read=false){
 if(!legacyPaper&&window.PointerEvent&&node.setPointerCapture)return;
 const phases={start:'down',move:'move',end:'up',cancel:'cancel'};
 let primary=null,origin;
 node.onlostpointercapture=null;
 for(const phase of Object.keys(phases)){
  const key='onpointer'+phases[phase],handle=node[key];
  node[key]=null;
  node.addEventListener('touch'+phase,event=>{
   if(event.cancelable)event.preventDefault();
   for(const touch of Array.from(event.changedTouches)){
    const id=touch.identifier,x=touch.clientX,y=touch.clientY;
    if(phase==='start'&&primary===null){
     primary=id;origin={x,y,top:window.scrollY,scrolling:false};
    }
    if(read&&id!==primary)continue;
    if(read&&origin){
     const dy=origin.y-y;
     if(phase==='move'&&Math.abs(dy)>9&&Math.abs(dy)>Math.abs(origin.x-x))origin.scrolling=true;
     if(origin.scrolling){
      window.scrollTo(0,origin.top+dy);
      continue;
     }
    }
    handle({fromTouch:true,button:0,pointerId:id,isPrimary:id===primary,
     target:touch.target||node,clientX:x,clientY:y});
   }
   if(!event.touches.length){primary=null;origin=null;}
  },{passive:false});
 }
}
function paperFace(id='',width=300,height=150){
 const attrs=(id?' id="'+id+'"':'')+' width="'+width+'" height="'+height+'"'+
  (id==='artboard'?' aria-label="手帐画布"':'');
 return legacyPaper?'<img draggable="false" alt=""'+attrs+'>':'<canvas'+attrs+'></canvas>';
}
// All readers use the same direction and distance. Only the pixels travel.
// Do not reattach a live face with its async painter, event handlers or element ID.
function glidePaper(selector,delta){
 const old=$(selector);
 if(!delta||!old||!old.animate||Motion.less())return render();
 const prior=old.parentNode.querySelector('.leaving-paper')||old;
 const sheet=document.createElement('canvas');
 sheet.width=prior.naturalWidth||prior.width;sheet.height=prior.naturalHeight||prior.height;
 try{sheet.getContext('2d').drawImage(prior,0,0);}catch{return render();}
 render();
 const next=$(selector);
 if(!next)return;
 const host=next.parentNode;
 host.classList.add('gliding-paper');
 sheet.className='leaving-paper';sheet.setAttribute('aria-hidden','true');host.appendChild(sheet);
 const start=performance.now(),dir=Math.sign(delta);
 function clear(){
  sheet.remove();sheet.width=1;host.classList.remove('gliding-paper');
 }
 function ready(now){
  if(!next.isConnected||Motion.less()||now-start>1800)return clear();
  if(!(selector==='.leaf-preview img'?next.complete&&next.naturalWidth:next.dataset.ready==='yes')){
   requestAnimationFrame(ready);return;
  }
  const travel=x=>'translate3d('+dir*x+'%,0,0)';
  const timing={duration:285,easing:'cubic-bezier(.21,.73,.24,1)'};
  Motion.playEffect(next,[{transform:travel(100)},{transform:travel(0)}],timing);
  const slide=Motion.playEffect(sheet,[{transform:travel(0)},{transform:travel(-100)}],timing);
  slide.onfinish=slide.oncancel=clear;
 }
 requestAnimationFrame(ready);
}
function paperBuffer(face){
 if(face.tagName==='CANVAS')return face;
 const buffer=document.createElement('canvas');
 buffer.width=Number(face.getAttribute('width'));
 buffer.height=Number(face.getAttribute('height'));
 return buffer;
}
function paperJpeg(face,quality){
 return face.tagName==='IMG'?face.src:face.toDataURL('image/jpeg',quality);
}
// Give WebView a chance to handle touches while it encodes a proof or AI thumbnail.
async function encodePaper(canvas,quality){
 if(!canvas.toBlob||!window.FileReader)return canvas.toDataURL('image/jpeg',quality);
 return new Promise((resolve,reject)=>{
  const fail=()=>reject(Error('图片编码失败，请稍后重试'));
  canvas.toBlob(blob=>{
   if(!blob)return fail();
   const reader=new FileReader();
   reader.onerror=reader.onabort=fail;
   reader.onload=()=>resolve(reader.result);
   reader.readAsDataURL(blob);
  },'image/jpeg',quality);
 });
}
async function showPaper(face,buffer,quality=.95){
 if(face===buffer)return;
 if(face.tagName==='CANVAS'){
  face.getContext('2d').drawImage(buffer,0,0);
  return;
 }

 // A layout proof is decoded offscreen, then swapped in after a revision check.
 // Skip a mounted face removed during decode, but allow a staged one to load.
 const staged=!face.isConnected,token=face.decodeToken=Symbol();
 const url=await encodePaper(buffer,quality);
 if(face.decodeToken!==token||!staged&&!face.isConnected)return;
 if(!url.startsWith('data:image/jpeg;base64,'))throw Error('无法生成页面预览');
 const image=new Image();
 await new Promise((resolve,reject)=>{
  image.onload=resolve;image.onerror=reject;image.src=url;
 });
 if(face.decodeToken===token&&(staged||face.isConnected))face.src=url;
}
function journal(r){
 const canvas=$('#journal'),buffer=paperBuffer(canvas),c=buffer.getContext('2d'),colors=palettes[r.theme||0];
 const token=canvas.renderToken=Symbol(),local=page==='record';
 const withDate=local||$('#includeDate')?.checked;
 const withPhoto=r.photo&&(local||$('#includePhoto')?.checked);
 delete canvas.dataset.ready;
 // Hide a previous preview on consent change, including on old WebViews.
 canvas.decodeToken=Symbol();canvas.style.opacity='0';
 let image=new Image();
 function draw(){
  if(token!==canvas.renderToken||canvas!==$('#journal'))return;
  c.fillStyle=colors[0];c.fillRect(0,0,1080,1440);
  function line(value,font,y,max,cl=1,x=75){
   c.fillStyle=colors[cl];c.font=font;
   const chars=Array.from(value);
   while(chars.length&&c.measureText(chars.join('')).width>max)chars.pop();
   c.fillText(chars.join('')+(chars.length<Array.from(value).length?'…':''),x,y);
  }
  line('羽 迹    /    观 鸟 手 帐','bold 32px sans-serif',100,630);
  if(withDate)line(r.date?r.date.replace(/-/g,' . '):'日期未知','32px Georgia,serif',100,295,2,765);
  if(image.naturalWidth){
   const w=image.naturalWidth,h=image.naturalHeight,f=Math.min(930/w,768/h);
   c.fillStyle=colors[1];c.globalAlpha=.055;c.fillRect(75,149,930,768);c.globalAlpha=1;
   c.drawImage(image,540-w*f/2,533-h*f/2,w*f,h*f);
  }else Postcard.picture(c,r.theme);
  line(r.name,'bold 76px serif',1042,850);
  line([r.latin||'野外观察',Outing.count(r)].filter(Boolean).join('   ·   '),'italic 39px Georgia,serif',1110,880,2);
  c.fillStyle=colors[2];c.fillRect(75,1160,930,2);
  const note=(local||$('#includeNote')?.checked)&&r.note?r.note.slice(0,200).replace(/\s+/g,' '):'';
  const where=$('#includePlace')&&$('#includePlace').checked?r.place:'';
  const words=Array.from(note||(r.sound?'一段鸟鸣，留在野外笔记里。':'草木之间，记下一次相遇。'));
  c.font='38px serif';
  let first='';
  while(words.length&&c.measureText(first+words[0]).width<=926)first+=words.shift();
  line(first,'38px serif',1232,930);line(words.join(''),'38px serif',1291,880);
  line(where||'Y U J I   ·   F I E L D   N O T E S','30px sans-serif',1374,875,2);
  showPaper(canvas,buffer,.94).then(()=>{
   if(token===canvas.renderToken&&canvas.isConnected){canvas.dataset.ready='yes';canvas.style.opacity='1';}
  }).catch(()=>toast('图片生成失败，请重试。'));
 }
 if(withPhoto){
  image.onload=draw;
  image.onerror=()=>{
   if(token!==canvas.renderToken||!canvas.isConnected)return;
   if(!local)$('#includePhoto').checked=false;
   draw();toast('照片未能读取，已显示插画。请检查原件。');
  };
  image.src=r.photo;
 }else draw();
}
