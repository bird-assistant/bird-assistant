// Actual font bytes and compiled renderer, with a controlled partially loaded bridge state.
const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto');
const {chromium,webkit}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const W=path.resolve(__dirname,'..'),out=path.resolve(process.env.BIRD_CORE_OUT||'core-font-review');if(!process.env.BIRD_CORE_BEFORE)throw Error('Set BIRD_CORE_BEFORE to the retained previous journal-render.ts source.');fs.mkdirSync(out,{recursive:true});
function sha(x){return crypto.createHash('sha256').update(x).digest('hex');}
(async()=>{const reports=[];
for(const variant of [process.env.BIRD_CORE_VARIANT||'candidate']){
 const root=W;
 const fontRoot=path.resolve(process.env.BIRD_CORE_FONT_ASSETS||path.join(root,'miniprogram/typography-brush/assets')),manifest=JSON.parse(fs.readFileSync(path.join(fontRoot,'manifest.json'))),parts=manifest.parts.map(p=>({...p,base64:zlib.brotliDecompressSync(fs.readFileSync(path.join(fontRoot,p.asset))).toString('base64')}));
 const current=fs.readFileSync(path.join(root,'.test-build/services/journal-render.js'),'utf8'),old=fs.readFileSync(path.resolve(process.env.BIRD_CORE_BEFORE),'utf8');
 // Compile the retained exact previous source independently; no previous runtime mutation.
 const ts=require(path.join(root,'node_modules/typescript'));const previous=ts.transpile(old,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
 const graph={},edges={};function visit(file){const key=path.relative(path.join(root,'.test-build'),file).replaceAll('\\','/');if(graph[key])return key;graph[key]=fs.readFileSync(file,'utf8');edges[key]={};for(const m of graph[key].matchAll(/require\(["']([^"']+)["']\)/g)){if(!m[1].startsWith('.'))throw Error('external import');edges[key][m[1]]=visit(path.resolve(path.dirname(file),m[1]+(m[1].endsWith('.js')?'':'.js')));}return key;}const entry=visit(path.join(root,'.test-build/services/journal-render.js'));
 for(const engine of ['chromium','webkit']){
  const browser=await ({chromium,webkit})[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.BIRD_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']}:{} )});
  try{const page=await browser.newPage({viewport:{width:1000,height:570}});await page.setContent('<meta charset="utf-8"><style>body{margin:0;padding:24px;background:#f5f3e9;color:#244738;font-family:Arial,sans-serif}h1{font-size:20px;margin:0 0 8px}p{font-size:12px;margin:0 0 18px}section{background:#fffdf6;border:1px solid #d8e1d0;border-radius:14px;margin:12px 0;padding:12px}h2{font-size:12px;margin:0 0 6px}canvas{width:900px;height:95px;display:block}</style><h1>0.4.98 · Mixed-font regression</h1><p>Actual packaged glyphs + compiled Canvas renderer. Controlled partial registration; browser adapter, not WeChat native acceptance.</p>');
   const r=await page.evaluate(async({parts,graph,edges,entry,previous,variant})=>{
    window.wx={getStorageSync:()=>''};const catalog={},cache={};let ready=false;
    function load(key){if(cache[key])return cache[key].exports;const module={exports:{}};cache[key]=module;const req=name=>name==='./journal-fonts'?{prepareJournalFonts:async()=>ready,journalFontReady:()=>ready}:load(edges[key][name]);new Function('exports','require','module',graph[key])(module.exports,req,module);return module.exports;}
    const current=load(entry),old={};new Function('exports','require',previous)(old,name=>name==='./journal-fonts'?{prepareJournalFonts:async()=>ready}:load(edges[entry][name]));
    const d={id:'font-0498',version:1,title:'字体回归',width:900,height:95,background:'#fffdf6',paper:'plain',elements:[{id:'text',type:'text',x:0,y:0,w:900,h:90,font:'brush',fontSize:36,titleSize:36,color:'#285b49',rotation:0,text:'黑天鹅把每一次发现，留在纸上。',title:'',opacity:1}],strokes:[]};
    for(const part of parts.slice(0,3)){const face=await new FontFace(part.family,'url(data:font/ttf;base64,'+part.base64+')').load();document.fonts.add(face);}
    const rows=[];async function paint(name,renderer){const section=document.createElement('section'),title=document.createElement('h2'),canvas=document.createElement('canvas');title.textContent=name;canvas.width=900;canvas.height=95;section.append(title,canvas);document.body.append(section);const calls=[],ctx=canvas.getContext('2d'),fill=ctx.fillText.bind(ctx);ctx.fillText=(text,x,y,...rest)=>{calls.push({text,font:ctx.font});fill(text,x,y,...rest);};const result=await renderer(canvas,d,{allowFontFallback:true});rows.push({name,ready:result.fontsReady,calls,png:canvas.toDataURL()});}
    await paint('0.4.97 · Partial font stack (retained source)',old.renderJournal);await paint('0.4.98 · Uniform loading fallback',current.renderJournal);
    for(const part of parts.slice(3)){const face=await new FontFace(part.family,'url(data:font/ttf;base64,'+part.base64+')').load();document.fonts.add(face);}ready=true;await paint('0.4.98 · Complete selected font',current.renderJournal);
    return {variant,rows};
   },{parts,graph,edges,entry,previous,variant});
   const hashes=r.rows.map(x=>sha(Buffer.from(x.png.split(',')[1],'base64')));if(hashes[0]===hashes[1]||hashes[1]===hashes[2])throw Error('Negative control or loaded-font rendering did not differ');if(r.rows[1].calls.some(x=>x.font.includes('Yuji')))throw Error('Partial custom stack reached the fallback');if(!r.rows[2].calls.every(x=>/YujiBrushS\d+/.test(x.font)))throw Error('Warm selected font did not use explicit shards');
   await page.screenshot({path:path.join(out,variant+'-'+engine+'.png'),fullPage:true});reports.push({variant,engine,currentSha256:sha(current),beforeSha256:sha(old),hashes,rows:r.rows.map(({png,...rest})=>rest)});
  }finally{await browser.close();}
 }
}
fs.writeFileSync(path.join(out,'audit.json'),JSON.stringify({scope:'Actual glyph bytes and current/previous compiled Canvas code, controlled partial readiness. Browser renderers, not native or a full remote font download test.',reports},null,2));console.log(JSON.stringify({cases:reports.length,negativeControlDifferent:true,uniformFallback:true,explicitWarmShards:true}));})();
