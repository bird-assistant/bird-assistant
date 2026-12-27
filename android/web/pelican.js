'use strict';
// One pose shared by the pointer, the release flight and the confirmation sheet.
// The open jaws straddle x=136, y=42. The neck flexes about the base of the
// skull. Keep everything in this viewBox until converting to viewport pixels.
const Pelican=(()=>{
 const art=`<svg class="catcher" aria-hidden="true" viewBox="0 0 206 202" xmlns="http://www.w3.org/2000/svg">
  <g class="bird-body">
   <path fill="#f9f2d9" d="M4 209Q26 162 81 177C113 160 67 139 60 113Q53 83 86 86C76 114 147 136 113 209Z"/>
   <path fill="#b7c3a3" d="M78 116C111 138 117 175 84 191L53 206H116C140 151 106 130 91 111Z"/>
   <path fill="#e1ddbe" d="M3 206Q42 153 93 180Q78 198 55 201L65 190L35 208Z"/>
   <path fill="#fff8e4" d="M9 204Q41 161 89 179Q56 182 36 204L49 187Q29 194 25 205Z"/>
   <g class="pelican-head">
    <path fill="#fffae7" d="M61 115C44 100 51 90 36 89Q43 87 49 90L34 78Q44 83 53 82Q43 79 42 72Q55 79 67 76C83 71 97 80 93 100L87 115Q82 124 83 133Z"/>
    <path fill="#e6dbb8" d="M57 91Q42 100 34 96Q39 102 53 99L47 107L57 101Z"/>
    <path fill="#c68342" d="M77 96Q78 90 87 89L94 86L91 106Z"/>
    <g transform="translate(84 99)">
     <g class="pouch">
      <path fill="#d49034" d="M-4 1Q-2 51 47 36C79 26 78 11 108 2L108 -2Z"/>
      <path fill="#f3b849" d="M-2 2C4 44 64 40 87 11L106 2Z"/>
      <path fill="#ac5825" d="M-4 0L108 -2Q82 6 -3 6Z"/>
      <path fill="none" stroke="#ffda72" stroke-width="2.5" d="M-3 3Q38 6 106 0"/>
     </g>
     <g class="culmen">
      <path fill="#f29a40" d="M-4 1L8 -10C35 -12 112 -9 112 1Q110 6 107 2Q97 -1 -4 2Z"/>
      <path fill="#ffcf73" d="M9 -10Q86 -14 110 -2Q68 -8 10 -6Z"/>
      <path fill="#b96023" d="M1 2Q99 -3 109 2L6 4Z"/>
     </g>
    </g>
    <circle cx="71" cy="88" r="7.1" fill="#e9ce8f"/>
    <circle cx="71" cy="88" r="5.85" fill="#fff8da"/>
    <g class="pupil"><circle cx="71" cy="88" r="4.65" fill="#102f29"/><circle cx="72.5" cy="86.6" r="1.45" fill="white"/></g>
   </g>
  </g>
 </svg>`;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const blend=t=>t*t*(3-2*t);
 function arm(host,s,x,gallery){
  const u=Math.min(1,s.room/675,s.clearance/141,s.w/155);
  const left=x-136*u,top=s.bottom-u*202;
  const node=host.querySelector('.catcher');
  node.style.cssText='width:'+206*u+'px;height:'+202*u+'px;left:'+(left-gallery.left)+'px;top:'+(top-gallery.top)+'px';
  const get=name=>node.querySelector('.'+name);
  s.bird={node,left,top,u,head:get('pelican-head'),eye:get('pupil'),upper:get('culmen'),lower:get('pouch')};
  s.mouth=top;
  s.width=82*u;
  host.classList.add('fishing');
  pose(s,0,0);
 }
 function pose(s,t,drift,closing=0){
  const b=s.bird;
  if(!b)return;
  const open=blend(clamp((t-.38)/.62))*(1-closing);
  // Gaze follows the book. The head settles as the cover aligns with the gap.
  const aim=Math.atan2(52*b.u+drift,Math.max(54,s.bottom-(s.pose?s.pose.centre:s.origin)))*180/Math.PI;
  const tilt=(1-t)*Math.max(-10,Math.min(12,aim*.52-4));
  const peek=blend(clamp(t/.62));
  b.node.style.transform='translateY('+(100*(1-peek))+'%)';
  b.head.setAttribute('transform','rotate('+tilt+' 84 99)');
  b.eye.setAttribute('transform','translate('+Math.sin(aim*Math.PI/180)*1.45+' -1.15)');
  const angle=-14-20*peek+16*closing;
  b.upper.setAttribute('transform','rotate('+(angle-42*open)+')');
  b.lower.setAttribute('transform','rotate('+(angle+12*open)+')');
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
  n.style.left=b.left+'px';n.style.top=b.top+'px';
  n.classList.add('perched');
  shade.classList.add('catch-review');
  shade.style.setProperty('--sky',b.top+'px');
  shade.style.setProperty('--ceiling',root.querySelector('header').getBoundingClientRect().bottom+'px');
  const panel=shade.querySelector('.sheet');
  const actions=document.createElement('div');
  actions.className='catch-actions';
  actions.appendChild(panel.querySelector('[data-act="close"]'));
  const remove=panel.querySelector('.remove-book');
  remove.querySelector('span').textContent='移入';
  remove.setAttribute('aria-label','移入原稿回收站');
  actions.appendChild(remove);panel.appendChild(actions);
  shade.appendChild(n);
 }
 function swallow(n){
  if(!n||Motion.less())return;
  document.body.appendChild(n);
  n.classList.add('gulp');
  setTimeout(()=>n.remove(),600);
 }
 return {art,arm,pose,retreat,park,swallow};
})();
