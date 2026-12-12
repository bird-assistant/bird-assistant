// Run after npm run verify. This inspects tsc output and shipped files. Only
// WeChat DevTools can give the compiled upload and Code Quality verdicts.
const fs=require('node:fs'),path=require('node:path');
function audit(root=path.join(__dirname,'..')){
  const run=path.join(root,'miniprogram'),out=path.join(root,'.test-build');
  const cfg=JSON.parse(fs.readFileSync(path.join(run,'app.json'),'utf8'));
  const sub=new Set(cfg.subpackages.map(p=>p.root)),owners=new Map(),edges=new Map();
  const list=base=>fs.readdirSync(base,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
    .map(e=>path.relative(base,path.join(e.parentPath,e.name)).split(path.sep).join('/')).sort();
  const scripts=list(out).filter(k=>k.endsWith('.js')),known=new Set(scripts);
  const nameOf=k=>sub.has(k.split('/')[0])?k.split('/')[0]:'main';
  const visit=(key,owner)=>{
    if(!known.has(key))return;
    if(!owners.has(key))owners.set(key,new Set());
    const visited=owners.get(key);
    if(visited.has(owner))return;
    visited.add(owner);
    if(!edges.has(key)){
      const body=fs.readFileSync(path.join(out,key),'utf8');
      const references=[...body.matchAll(/\brequire\(\s*['"](\.[^'"]*)['"]\s*\)/g)].map(([,rel])=>{
        const target=path.posix.join(path.posix.dirname(key),rel).replace(/\.js$/,'');
        return known.has(target+'.js')?target+'.js':target+'/index.js';
      });
      edges.set(key,references);
    }
    for(const ref of edges.get(key))visit(ref,owner);
  };
  // App, pages, components, workers and package-local modules are consumers.
  // A type-only import has no emitted require. Async package entry points own
  // their own dependencies, just like a page loaded by navigation.
  for(const key of scripts)if(!key.startsWith('services/'))visit(key,nameOf(key));
  const single=[],shared=[],unreferenced=[];
  for(const key of scripts.filter(k=>k.startsWith('services/'))){
    const uses=Array.from(owners.get(key)||[]).sort();
    if(!uses.length)unreferenced.push(key);
    else if(!uses.includes('main'))(uses.length>1?shared:single).push({key,uses});
  }
  const totals={},media=[];
  for(const key of list(run)){
    const bytes=fs.statSync(path.join(run,key)).size,pkg=nameOf(key);
    totals[pkg]=(totals[pkg]||0)+bytes;
    if(/\.(png|jpe?g|gif|webp|bmp|svg|mp3|aac|wav|m4a|ogg|flac)$/i.test(key))media.push({key,bytes});
  }
  media.sort((a,b)=>b.bytes-a.bytes);
  return {rawBytes:totals,rawMainAbove1_5MiB:totals.main>1.5*1024*1024,
    mediaBytes:media.reduce((n,v)=>n+v.bytes,0),largestMedia:media[0],
    above200KiB:media.filter(x=>x.bytes>200*1024),single,shared,unreferenced};
}
if(require.main===module)console.log(JSON.stringify(audit(),null,2));
module.exports={audit};
