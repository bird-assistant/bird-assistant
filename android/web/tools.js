'use strict';
// Shared geometry, spoken labels and 480 ms hold hints (Motion).
const EditorUI=(()=>{
 Object.assign(paths,{
  accept:'M4 12l5 5L20 6', dismiss:'M6 6l12 12M6 18L18 6',
  rewind:'M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
  turnRight:'M20 3v5h-5M20 8A8 8 0 1 0 20 16M10 10h4v4h-4z',
  centrePhoto:'M5 5h14v14H5zM12 2v5m0 10v5M2 12h5m10 0h5M11 11h2v2h-2z',
  pinCurrent:'M11 19H3V5h17v5m-7 5h8v6h-8zm2 0v-2a2 2 0 1 1 4 0v2',
  pinOriginal:'M2 5h18v5M2 5v14h8M3 16l5-6 3 3M14 8h.1M13 15h8v6h-8zm2 0v-2a2 2 0 1 1 4 0v2',
  deform:'M4 15V5h10M4 10 9 5m11 4v10H10m5 0 5-5M4 20 20 4M4 16v4h4M16 4h4v4',
  keepPhoto:'M3 3h18v18H3zM3 7h18M3 17h18M5 15l4-4 4 4 2-2 3 2',
  cropPhoto:'M6 2v16h16M2 6h16v16M9 15l6-6',
  noRim:'M5 5h14v14H5zM2 22 22 2',
  repeatClip:'M16 2l4 4-4 4M20 6H8a5 5 0 0 0-5 5m5 11-4-4 4-4M4 18h12a5 5 0 0 0 5-5',
  muteClip:'M4 9h3l5-4v14l-5-4H4zM16 10l5 5m-5 0 5-5',
  playClip:'M7 4l13 8-13 8z', minusClip:'M6 12h12', plusClip:'M6 12h12M12 6v12',
  fountain:'M4 20l2-10L16 5l3 3-5 10-10 2zm0 0 6-6m0 0a1.6 1.6 0 1 0 2-2 1.6 1.6 0 0 0-2 2M15 4l2-2 5 5-2 2',
  markerPen:'M3 20h10M5 16l3-6 8-8 6 6-8 8-6 3zm3-6 6 6M4 18l2-2',
  rubber:'M9 20l-6-6L15 2l7 7L11 20zM8 9l7 7M9 20h12',
  wholeInk:'M3 17Q5 6 7 14t4 0M12 11l-2-2 7-7 5 5-7 7zM14 9l3 3M3 21h18'
 });
 const hint=t=>' aria-label="'+esc(t)+'" data-hint="'+esc(t)+'"';
 const command=(attrs,glyph,t,short='')=>'<button type="button" '+attrs+hint(t)+'>'+icon(glyph,21)+(short?'<span>'+esc(short)+'</span>':'')+'</button>';
 const header=(title,id)=>'<div class="tool-heading">'+command('data-act="close"','dismiss','取消')+'<h2 id="sheetTitle">'+esc(title)+'</h2>'+command('id="'+id+'"','accept','应用'+title)+'</div>';
 function lock(r,on){
  return command('data-act="sd:lock.'+r.id+'" aria-pressed="'+on+'"',({free:'deform',current:'pinCurrent',original:'pinOriginal'})[r.id],r.name,({free:'自由',current:'当前',original:'原图'})[r.id]);
 }
 return {hint,command,header,lock};
})();
