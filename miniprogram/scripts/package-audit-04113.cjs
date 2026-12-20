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
  // Start at declared entry points. A directory name is not evidence that a
  // module is live. Resolve custom components only where their tag is present.
  const unusedTags=[],missing=[],roots=new Set(),physical=new Set(list(run));
  const resolve=(from,ref)=>ref[0]==='/'?ref.slice(1):path.posix.join(path.posix.dirname(from),ref);
  function entry(name){
    if(roots.has(name))return;
    roots.add(name);
    if(!known.has(name+'.js'))missing.push(name+'.js');
    if(!physical.has(name+'.json'))return;
    const manifest=JSON.parse(fs.readFileSync(path.join(run,name+'.json'),'utf8'));
    const template=fs.readFileSync(path.join(run,name+'.wxml'),'utf8');
    for(const [tag,ref] of Object.entries(manifest.usingComponents||{})){
      if(!new RegExp('<'+tag+'(?:[\\s/>])').test(template)){unusedTags.push(name+'#'+tag);continue;}
      entry(resolve(name,ref));
    }
  }
  cfg.pages.forEach(entry);
  for(const pkg of cfg.subpackages)for(const page of pkg.pages)entry(pkg.root+'/'+page);
  if(cfg.tabBar?.custom)entry('custom-tab-bar/index');
  roots.add('app');
  const visit=(key,owner)=>{
    if(!known.has(key)){missing.push(key);return;}
    if(!owners.has(key))owners.set(key,new Set());
    const visited=owners.get(key);
    if(visited.has(owner))return;
    visited.add(owner);
    if(!edges.has(key)){
      const body=fs.readFileSync(path.join(out,key),'utf8');
      const references=[...body.matchAll(/\brequire(\.async)?\(\s*['"](\.[^'"]*)['"]\s*\)/g)].map(([,lazy,rel])=>{
        const target=resolve(key,rel).replace(/\.js$/,'');
        return {name:known.has(target+'.js')?target+'.js':target+'/index.js',lazy};
      });
      edges.set(key,references);
    }
    for(const {name,lazy} of edges.get(key))visit(name,lazy?nameOf(name):owner);
  };
  for(const key of roots)visit(key+'.js',nameOf(key));
  const unreachable=scripts.filter(k=>!owners.has(k));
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
  return {unreachable,unusedTags,missing,rawBytes:totals,rawMainAbove1_5MiB:totals.main>1.5*1024*1024,
    mediaBytes:media.reduce((n,v)=>n+v.bytes,0),largestMedia:media[0],
    above200KiB:media.filter(x=>x.bytes>200*1024),single,shared,unreferenced};
}
if(require.main===module)console.log(JSON.stringify(audit(),null,2));
module.exports={audit};
