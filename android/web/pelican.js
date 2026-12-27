'use strict';
// Twelve painted poses. Keep a single decoded image and move between whole
// frames, so dragging backwards never blends two eyes or two bills together.
const Pelican=(()=>{
 const art='<div class="catcher" aria-hidden="true"><i class="plumage"></i></div>';
 const clamp=x=>Math.max(0,Math.min(1,x));
 const blend=t=>t*t*(3-2*t);
 const closingFrames=[6,8,5,4,9,10];
 function show(n,frame){
  if(n.dataset.frame===String(frame))return;
  n.dataset.frame=frame;
  n.firstChild.style.backgroundPosition=(frame%4*100/3)+'% '+Math.floor(frame/4)*50+'%';
 }
 function arm(host,s,x){
  // Pose 6 has its opening between x=100 and 200 in a 352 x 348 cell.
  // Put that opening on the cover's axis even in the split landscape layout.
  const u=Math.min(.88,s.room/1130,s.clearance/206,s.w/240);
  const left=x-146*u,top=s.bottom-u*348;
  const node=host.querySelector('.catcher');
  node.style.cssText='width:'+352*u+'px;height:'+348*u+'px;left:'+left+'px;top:'+top+'px';
  // The lower bill runs from (100,106) to (204,170). Keep paper
  // behind the rim without letting the lower corner exit the pouch.
  // Clip the outer lane in screen space, independent of the 3-D tilt.
  const lane=s.card.parentNode.getBoundingClientRect();
  const lip=px=>(top-lane.top+141*u+.62*(px-x))+'px';
  const mask='polygon(0 -100vh,100% -100vh,100% '+lip(lane.right)+',0 '+lip(lane.left)+')';
  s.bird={node,u,mask};
  s.mouth=top;
  host.classList.add('fishing');
 }
 function pose(s,t,closing=0){
  const b=s.bird;
  if(!b)return;
  const peek=blend(clamp(t/.62));
  b.node.style.transform='translateY('+(100*(1-peek))+'%)';
  const frame=closing>0?closingFrames[Math.round(clamp(closing)*5)]:
   Math.round(clamp((t-.32)/.63)*6);
  show(b.node,frame);
 }
 function retreat(host){
  const n=host.querySelector('.catcher');
  if(!n.animate||!host.matches('.fishing.down'))return;
  const copy=n.cloneNode(true);
  copy.classList.add('retreat');
  n.parentNode.appendChild(copy);
  copy.animate([{transform:n.style.transform,opacity:1},{transform:'translateY(105%)',opacity:0}],{duration:190,fill:'both',easing:'ease-out'});
  setTimeout(()=>copy.remove(),210);
 }
 function park(b){
  const shade=overlay.querySelector('.shade');
  if(!shade)return;
  const n=b.node.cloneNode(true);
  show(n,10);
  n.classList.add('perched');
  shade.classList.add('catch-review');
  shade.style.setProperty('--perch',b.u*221+'px');
  const panel=shade.querySelector('.sheet');
  const actions=document.createElement('div');
  actions.className='catch-actions';
  actions.appendChild(panel.querySelector('[data-act="close"]'));
  const remove=panel.querySelector('.remove-book');
  remove.querySelector('span').textContent='移入回收站';
  remove.setAttribute('aria-label','移入原稿回收站');
  actions.appendChild(remove);panel.appendChild(actions);
  shade.appendChild(n);return n;
 }
 function dismiss(n){
  if(!n||n.classList.contains('gulp')||Motion.less())return;
  document.body.appendChild(n);n.classList.add('retreat');
  setTimeout(()=>n.remove(),260);
 }
 function swallow(n){
  if(!n||Motion.less())return 0;
  document.body.appendChild(n);
  n.classList.add('gulp');
  const duration=600;
  setTimeout(()=>n.remove(),duration);
  return duration;
 }
 return {art,arm,pose,retreat,park,dismiss,swallow};
})();
