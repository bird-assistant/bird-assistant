// Optional browser fixture review after npm run verify. Playwright lives outside the app.
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'), path=require('node:path'), {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'), out=path.join(root,'.test-output','map-04132');
const {SheetSnap}=require('../.test-build/travel/services/sheet-snap.js');
const states=['Home','PreviewCollapsed','Records','Collapsed'];
const profiles=[
 [280,422],[320,490],[320,568],[344,778],[360,780,16],[375,812,34,44],[390,844,34,47],
 [412,915,18,30],[428,926,34],[520,500],[710,375],[744,966,20],[1100,730]
].map(([width,height,safeBottom=0,statusBarHeight=24])=>({id:'w'+width+'h'+height,width,height,safeBottom,statusBarHeight}));
function project(theme){
 const config=path.join(out,'profiles.json');
 fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(config,JSON.stringify({profiles}));
 const env={...process.env,BIRD_LAYOUT_MAP_COLORS:'1',BIRD_LAYOUT_IMAGE_DEFAULTS:'1',BIRD_LAYOUT_THEME:theme,
  BIRD_LAYOUT_PROFILES:config,BIRD_LAYOUT_STATES:states.map(k=>'mapB'+k).join(','),
  BIRD_LAYOUT_FONT_DIR:path.join(out,'fonts'),BIRD_LAYOUT_OUT:path.join(out,theme)};
 execFileSync(process.execPath,['scripts/review-phone-layouts.mjs','--delivery-0498','--followup'],{cwd:root,env});
}
function measure({kind,offsets}){
 const el=s=>document.querySelector(s),box=s=>el(s)?.getBoundingClientRect();
 const sheet=el('.map-dock,.record-sheet'),tab=box('.tab-shell'),orb=box('.orb'),failures=[];
 const hit=(a,b)=>a&&b&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)&&Math.min(a.right,b.right)>Math.max(a.left,b.left);
 const header=()=>box('.summary-heading,.sheet-title,.compact-records').top-sheet.getBoundingClientRect().top;
 const grip=()=>el('.sheet-grab-mark')?box('.sheet-grab-mark').top-sheet.getBoundingClientRect().top:null;
 const titleOffset=header(),gripOffset=grip(),bottomGap=tab.top-sheet.getBoundingClientRect().bottom;
 if(Math.abs(bottomGap)>.1||document.documentElement.scrollWidth>innerWidth)failures.push('bounds');
 const clearance=el('.sheet-count')?orb.top-box('.sheet-count').bottom:null;
 if(kind==='Collapsed'&&!(clearance>0))failures.push('count');
 if(kind.endsWith('Collapsed')){
  // Stress only the text. Use the generated WXML structure, classes and runtime CSS.
  if(el('.summary-heading')){
   el('.summary-heading').textContent='棕头鸦雀 Sinosuthora webbiana';
   el('.record-count').textContent='12345';
  }
  if(el('.compact-label'))el('.compact-label').textContent=innerWidth<400?'鸟讯 · 12345':'本区域鸟讯 · 12345';
  if(el('.sheet-count'))el('.sheet-count').textContent='更新中 · 暂示上次结果';
  const title=box('.summary-heading,.sheet-title,.compact-records'),count=box('.sheet-count,.record-count'),trip=box('.trip-entry,.compact-trip');
  if(hit(title,trip)||hit(count,trip)||hit(title,orb)||hit(count,orb)||hit(trip,orb))failures.push('scan/trip');
  if(hit(sheet.getBoundingClientRect(),box('.map-actions')))failures.push('controls');
  if((count&&count.right>sheet.getBoundingClientRect().right)||title.left<sheet.getBoundingClientRect().left||document.documentElement.scrollWidth>innerWidth)failures.push('long label');
  for(const dy of offsets){
   sheet.style.transform='translateY('+dy+'px)';
   if(Math.abs(sheet.getBoundingClientRect().bottom-tab.top-dy)>.1||Math.abs(gripOffset-grip())>.1||Math.abs(titleOffset-header())>.1)failures.push('drag');
  }
 }
 return {kind,titleOffset,gripOffset,bottomGap,clearance,failures};
}
async function main(){
 const snap=new SheetSnap(),touch=y=>({touches:[{clientX:100,clientY:y}]});
 snap.begin(touch(130));
 const offsets=[snap.move(touch(70)),snap.move(touch(204)),0],rows=[];
 const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined});
 try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  for(const theme of ['light','dark']){
   project(theme);
   for(const {width,height,id} of profiles){
    await page.setViewportSize({width,height});
    let previous;
    for(const kind of states){
     const source=path.join(out,theme,'mapB'+kind+'-'+id+'-'+width+'x'+height+'.html');
     await page.goto(pathToFileURL(source).href);
     await page.evaluate(()=>document.fonts.ready);
     const row=await page.evaluate(measure,{kind,offsets});
     if(kind.endsWith('Collapsed')&&(row.gripOffset!==previous.gripOffset||Math.abs(row.titleOffset-previous.titleOffset)>.5))row.failures.push('header shift');
     rows.push({...row,id,theme});
     previous=row;
    }
   }
  }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(rows,null,2));
 const failures=rows.filter(r=>r.failures.length);
 console.log({states:rows.length,dragChecks:rows.filter(r=>r.kind.endsWith('Collapsed')).length,failures});
 if(failures.length)process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1;});
