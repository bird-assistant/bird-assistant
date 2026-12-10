// Browser-only readiness for an actual-source projection. Requires a file origin
// so local image/font resources are subject to the same checks as their markup.
export async function settleProjection(){
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const used=[...new Set([...document.querySelectorAll('*')].filter(n=>n.getClientRects().length).map(n=>getComputedStyle(n).fontFamily))];
 const normalize=v=>v.trim().replace(/^['"]|['"]$/g,''),families=new Set(used.flatMap(v=>v.split(',').map(normalize)));
 const requested=[...document.fonts].filter(face=>families.has(normalize(face.family)));
 const results=await Promise.allSettled(requested.map(face=>face.load()));
 await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})));
 for(const animation of document.getAnimations())if(Number.isFinite(animation.effect?.getTiming().iterations))animation.finish();
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 window.scrollTo(0,0);if(typeof scrollNativeTargets==='function')scrollNativeTargets();
 return {defined:document.fonts.size,requested:requested.length,loaded:requested.filter(face=>face.status==='loaded').length,failed:requested.flatMap((face,i)=>results[i].status==='rejected'?[{family:face.family,error:String(results[i].reason)}]:[])};
}
