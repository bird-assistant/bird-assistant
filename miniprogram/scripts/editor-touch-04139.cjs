// Run with KEEP_HTML=1 projections for editorSquarePan and editorSquareSelected.
// This traces the WXML event targets in a browser. It cannot drive the WeChat gesture bridge.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium,webkit}=require('playwright');
const root=path.resolve(process.argv[2]||'.test-output/windows-04135');
const files=fs.readdirSync(root,{recursive:true}).filter(p=>/editorSquare(Pan|Selected)-.*\.html$/.test(p));
async function check(page,ab){
 return page.evaluate(legacy=>{
  const q=s=>document.querySelector(s);
  if(legacy){
   // Emulate the previous button and its containing block against the identical layout.
   for(const old of document.querySelectorAll('.editor-overview,.editor-pan')){
    const button=document.createElement('button');
    for(const a of old.attributes)button.setAttribute(a.name,a.value);
    button.innerHTML=old.innerHTML;
    button.style.position='static';
    old.replaceWith(button);
   }
  }
  const rows=[],outside=[];
  const at=(label,element)=>{
   if(!element)throw Error(label);
   const b=element.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
   const actual=document.elementFromPoint(x,y);
   const action=actual?.closest('[data-wx-bindtap],[data-wx-catchtap]');
   rows.push({label,hit:element.contains(actual),handler:action?.dataset.wxBindtap||action?.dataset.wxCatchtap||'none'});
  };
  for(const name of ['undo','redo','save','openJournalMore','chooseTemplate'])at(name,q('[data-wx-bindtap="'+name+'"]'));
  if(q('.editor-pan'))at('panCancel',q('.editor-pan'));
  at('toggleOverview',q('.editor-overview'));
  const view=q('.canvas-viewport').getBoundingClientRect();
  for(const element of document.querySelectorAll('.canvas-viewport .journal-element')){
   const b=element.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
   if(x<view.left||x>=view.right||y<view.top||y>=view.bottom)continue;
   const hit=document.elementFromPoint(x,y)?.closest('[data-wx-catchtap],[data-wx-bindtap]');
   if(hit?.dataset.wxCatchtap==='select')outside.push('select');
   if(hit?.dataset.wxCatchtap==='toggleOverview')outside.push('zoom');
  }
  return {rows,outside};
 },ab);
}
(async()=>{
 if(!files.length)throw Error('Provide a KEEP_HTML=1 projection directory');
 const apple=process.env.BIRD_ENGINE==='webkit';
 const browser=await (apple?webkit:chromium).launch(apple?{executablePath:process.env.BIRD_WEBKIT||undefined}:{executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--disable-dev-shm-usage','--no-sandbox']});
 let count=0,failed=0,selected=0,blocked=0,panBlocked=0;
 try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  for(const file of files){
   const [,width,height]=file.match(/-(\d+)x(\d+)\.html$/);
   await page.setViewportSize({width:+width,height:+height});
   await page.goto(pathToFileURL(path.join(root,file)).href);
   await page.addStyleTag({content:'*{animation-duration:0s!important;transition-duration:0s!important}'});
   await page.evaluate(async()=>{await document.fonts.ready;for(const box of document.querySelectorAll('.canvas-scroll')){box.scrollLeft=+box.getAttribute('scroll-left');box.scrollTop=+box.getAttribute('scroll-top');}});
   const now=await check(page,false);
   const bad=now.rows.filter(a=>!a.hit||a.handler!==a.label);
   count+=now.rows.length;
   if(bad.length||now.outside.includes('zoom')||!now.outside.includes('select')){console.log(file,bad,now.outside);failed++;}
   selected+=now.outside.filter(v=>v==='select').length;
   const previous=await check(page,true);
   if(previous.rows.some(r=>r.label!=='panCancel'&&r.handler==='panCancel'))panBlocked++;
   if(previous.outside.includes('zoom')||previous.rows.some(r=>r.label!=='toggleOverview'&&r.handler==='toggleOverview'))blocked++;
  }
 }finally{await browser.close();}
 console.log({files:files.length,count,selected,failed,simulatedLegacyZoom:blocked,simulatedLegacyPan:panBlocked});
 if(failed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
