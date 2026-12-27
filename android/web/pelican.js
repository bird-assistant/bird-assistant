'use strict';
// One pose shared by the pointer, the release flight and the confirmation sheet.
// The open jaws straddle x=43, y=72 in viewBox coordinates.
const Pelican=(()=>{
 // The throat, inner commissure and both jaws share one hinge. The neck
 // stays behind this joint, outside the open beak at every angle.
 const art=`<svg class="catcher" aria-hidden="true" viewBox="0 0 210 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
   <linearGradient id="plume" x2=".86" y2=".58"><stop stop-color="#fffbe8"/><stop offset=".46" stop-color="#ffedcd"/><stop offset=".84" stop-color="#eab286"/><stop offset="1" stop-color="#b97350"/></linearGradient>
   <linearGradient id="saffron" x1=".54" y1=".05" x2=".4" y2=".9"><stop stop-color="#c86325"/><stop offset=".37" stop-color="#faaa36"/><stop offset=".74" stop-color="#ffc861"/><stop offset="1" stop-color="#d88530"/></linearGradient>
   <linearGradient id="coral" x2=".23" y2=".92"><stop stop-color="#ffdfa1"/><stop offset=".35" stop-color="#ffa666"/><stop offset="1" stop-color="#d9683c"/></linearGradient>
   <radialGradient id="gape" cx=".78" cy=".87" r=".72"><stop stop-color="#74251e"/><stop offset="1" stop-color="#db6738"/></radialGradient>
  </defs>
  <g transform="translate(0 7)"><g class="bird-body">
   <path fill="url(#plume)" d="M51 252C42 197 138 189 132 153L128 125Q157 98 175 122C198 185 79 202 120 252Z"/>
   <path fill="#ffedcb" d="M58 247Q57 216 118 190Q62 223 70 247M79 249Q70 223 142 184Q80 223 94 249"/>
   <path fill="#d39068" d="M101 248Q84 225 139 194Q95 226 112 248"/>
   <g class="pelican-head">
    <path fill="url(#plume)" d="M130 92Q138 78 159 84Q181 89 201 118L185 106Q201 121 208 144L193 126Q204 153 195 165Q195 153 188 140Q190 158 179 171L181 150Q170 176 125 192Q148 170 122 146Z"/>
    <path fill="#fff1d6" d="M129 94Q140 70 186 101Q170 94 160 94Q182 103 187 119Q174 107 157 107L168 124L149 115Q158 132 151 141Q146 130 138 128Z"/>
    <path fill="#e6a67a" d="M157 124Q174 144 151 166Q164 147 157 124M171 118Q188 143 165 164Q180 142 171 118"/>
    <path fill="#ee8651" d="M125 96Q151 81 160 104C164 117 149 118 137 115L134 129L126 122Z"/>
    <path fill="#ffbd77" d="M130 103Q146 82 157 102Q147 94 130 103"/>
    <path fill="#9c4325" d="M131 103Q147 87 156 109Q143 115 131 103"/>
    <circle cx="145" cy="103" r="7.65" fill="#55291d"/>
    <circle cx="145" cy="103" r="6.5" fill="#e79b34"/>
    <g class="pupil"><circle cx="145" cy="103" r="5.35" fill="#251e1c"/><circle cx="143" cy="101" r="1.63" fill="#fff8da"/></g>
    <g transform="translate(134 125)">
     <path class="sac" fill="url(#saffron)"/>
     <path class="throat" fill="url(#gape)"/>
     <g class="pouch">
      <path fill="#b65229" d="M-130 2Q-129 -6 -114 -5L4 -5Q6 7 -7 7L-119 0Q-127 -1 -130 2"/>
      <path fill="url(#coral)" d="M-130 2Q-129 -6 -114 -5L4 -5Q6 6 -7 5L-119 -1Q-127 -1 -130 2"/>
      <path fill="none" stroke="#ffdfa2" stroke-width="1.8" d="M-126 -2Q-121 -4 -111 -3L-8 1"/>
     </g>
     <g class="culmen">
      <path fill="url(#coral)" d="M-131 5Q-135 -7 -119 -9L-32 -13Q-14 -14 -3 -9Q9 5 -3 5Q-58 0 -118 -1Q-129 -2 -131 5"/>
      <path fill="#ffe0a0" d="M-130 -2Q-128 -7 -117 -8L-36 -12Q-24 -13 -15 -10L-111 -6Q-125 -6 -130 -2"/>
      <path fill="#c25934" d="M-125 -2L-35 -6L-11 -4Z"/>
      <path fill="none" stroke="#ffe3b9" stroke-width="1.4" d="M-122 -1Q-40 -1 -5 3"/>
     </g>
    </g>
   </g>
  </g></g>
 </svg>`;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const blend=t=>t*t*(3-2*t);
 function arm(host,s,x){
  const u=Math.min(1.15,s.room/835,s.clearance/168,s.w/169);
  const left=x-43*u,top=s.bottom-u*240;
  const node=host.querySelector('.catcher');
  node.style.cssText='width:'+210*u+'px;height:'+240*u+'px;left:'+left+'px;top:'+top+'px';
  const get=name=>node.querySelector('.'+name);
  s.bird={node,left,top,u,head:get('pelican-head'),eye:get('pupil'),upper:get('culmen'),lower:get('pouch'),sac:get('sac'),throat:get('throat')};
  s.mouth=top;

  host.classList.add('fishing');
  pose(s,0,0);
 }
 function pose(s,t,drift,closing=0){
  const b=s.bird;
  if(!b)return;
  const open=blend(clamp((t-.38)/.62))*(1-closing);
  // Gaze follows the book. The head settles as the cover aligns with the gap.
  const aim=Math.atan2(91*b.u-drift,Math.max(54,s.bottom-(s.pose?s.pose.centre:s.origin)))*180/Math.PI;
  const tilt=(1-t)*Math.max(-9,Math.min(9,5-aim*.5));
  const peek=blend(clamp(t/.62));
  b.node.style.transform='translateY('+(100*(1-peek))+'%)';
  b.head.setAttribute('transform','rotate('+tilt+' 134 125)');
  b.eye.setAttribute('transform','translate('+(-1)*Math.sin(aim*Math.PI/180)*1.45+' -1.15)');
  const angle=18+10*peek-7*closing;
  const upper=angle+43*open,lower=angle-23*open;
  b.upper.setAttribute('transform','rotate('+upper+')');
  b.lower.setAttribute('transform','rotate('+lower+')');
  const point=(degrees,d)=>{
   const a=degrees*Math.PI/180;
   return -d*Math.cos(a)+' '+(-d*Math.sin(a));
  };
  // The flexible pouch meets the neck even as the lower jaw moves.
  b.sac.setAttribute('d','M'+point(lower,121)+' Q-102 '+(-20+23*open)+' -75 '+(4+27*open)+
   ' Q-49 '+(27+33*open)+' -18 '+(45+12*open)+' Q16 29 4 -4Z');
  b.throat.setAttribute('d','M'+point(upper,84)+' Q'+point(upper,16)+' -22 -17 Q'+
   point(lower,20)+' '+point(lower,88)+' L0 0Z');
  b.throat.style.opacity=String(Math.min(1,open*8));
 }
 function copyBird(node){
  // Keep paint server references local when two birds coexist during a return.
  const copy=node.cloneNode(true),suffix='-'+Date.now();
  for(const paint of copy.querySelectorAll('defs [id]')){
   for(const shape of copy.querySelectorAll('[fill="url(#'+paint.id+')"]'))shape.setAttribute('fill','url(#'+paint.id+suffix+')');
   paint.id+=suffix;
  }
  return copy;
 }
 function retreat(host){
  const n=host.querySelector('.catcher');
  if(!n.animate||!host.matches('.fishing.down'))return;
  const copy=copyBird(n);
  copy.classList.add('retreat');
  n.parentNode.appendChild(copy);
  copy.animate([{transform:n.style.transform,opacity:1},{transform:'translateY(105%)',opacity:0}],{duration:190,fill:'both',easing:'ease-out'});
  setTimeout(()=>copy.remove(),210);
 }
 function park(b){
  const shade=overlay.querySelector('.shade');
  if(!shade)return;
  const n=copyBird(b.node);
  n.style.left=b.left+'px';n.style.top=b.top+'px';
  n.classList.add('perched');
  shade.classList.add('catch-review');
  shade.style.setProperty('--perch',b.u*172+'px');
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
  if(!n||Motion.less())return;
  document.body.appendChild(n);
  n.classList.add('gulp');
  setTimeout(()=>n.remove(),600);
 }
 return {art,arm,pose,retreat,park,dismiss,swallow};
})();
