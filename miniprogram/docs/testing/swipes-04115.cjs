const {chromium}=require('playwright');
const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url');
const dirs=process.argv.slice(2);
const results=[];
async function run(dir){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu']});
 try{
 const page=await browser.newPage({hasTouch:true});
 const events=await page.context().newCDPSession(page);
 const views=JSON.parse(fs.readFileSync(path.join(dir,'source-routes.json'))).filter(r=>/^(journalShare|journalShareGesture)-/.test(r.filename));
 async function swipe(x,y,dy){
   for(let i=0;i<=8;i++){
    await events.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y:y+dy*i/8,id:1}]});
    await page.waitForTimeout(14);
   }
   await page.waitForTimeout(65);
   await events.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForTimeout(135);
 }
 for(const v of views){
  await page.setViewportSize({width:v.width,height:v.height});
  await page.goto(pathToFileURL(path.resolve(dir,v.filename)).href);
  await page.evaluate(async()=>{await document.fonts.ready;for(const a of document.getAnimations())try{a.finish()}catch{}});
  await page.waitForTimeout(40);
  const state=async edge=>page.evaluate(edge=>{
   const el=[...document.querySelectorAll('wx-scroll-view.sheet-scroll')].filter(a=>a.clientHeight>0).at(-1);
   if(!el)return null;
   if(edge!==null)el.scrollTop=edge?el.scrollHeight:0;
   const {x,y,width,height}=el.getBoundingClientRect();
   const bg=[window.scrollY,...[...document.querySelectorAll('wx-scroll-view')].filter(q=>q!==el&&!el.contains(q)).map(q=>q.scrollTop)];
   return {x:x+width/2,y,h:height,max:el.scrollHeight-el.clientHeight,at:el.scrollTop,bg};
  },edge);
  const start=await state(0);
  if(!start||start.max<4){results.push({view:v.filename,theme:v.theme,scrollable:false});continue;}
  const {x,y,h}=start;
  await swipe(x,y+h*.84,-h*.68);const first=await state(null);
  const bottom=await state(1);
  await swipe(x,y+h*.84,-h*.68);const end=await state(null);
  await swipe(x,y+h*.16,h*.68);const back=await state(null);
  const fixed=[first,bottom,end,back].every(a=>JSON.stringify(a.bg)===JSON.stringify(start.bg));
  results.push({view:v.filename,theme:v.theme,scrollable:true,forward:first.at>0,heldAtEnd:Math.abs(end.at-end.max)<2,reverse:back.at<end.at,fixed,start,first,end,back});
 }
 }finally{await browser.close()}
}
(async()=>{await Promise.all(dirs.map(run));const picked=results.filter(r=>r.scrollable),failed=picked.filter(r=>!r.forward||!r.heldAtEnd||!r.reverse||!r.fixed);
console.log(results.length,picked.length,failed.length,failed.map(x=>[x.view,x.theme,x.forward,x.fixed,x.reverse]));
fs.writeFileSync(path.join(dirs[0],'swipes.json'),JSON.stringify(results,null,2));if(!picked.length||picked.length!==results.length||failed.length)process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1});
