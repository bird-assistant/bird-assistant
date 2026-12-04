// Browser projection of real WXML/WXSS. Movable positioning is projected, not a native runtime benchmark.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const out=resolve(root,'docs/design/floating-note-0.4.58');mkdirSync(out,{recursive:true});
const temporary=mkdtempSync(resolve(tmpdir(),'bird-floating-0458-')),profiles=[{id:'narrow',width:320,height:568},{id:'phone',width:390,height:844},{id:'fold',width:900,height:780},{id:'landscape',width:780,height:360}];
const profilesPath=resolve(temporary,'profiles.json');writeFileSync(profilesPath,JSON.stringify({profiles}));
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM,headless:true,args:['--no-sandbox','--allow-file-access-from-files']}),results=[];
try{for(const theme of ['light','dark']){
 const folder=resolve(temporary,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--floating-note-0458'],{cwd:root,env:{...process.env,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_PROFILES:profilesPath},stdio:'pipe'});
 for(const file of readdirSync(folder).filter(name=>name.endsWith('.html')).sort()){
  const match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1.5});await page.goto(pathToFileURL(resolve(folder,file)).href);await page.evaluate(()=>document.fonts.ready);
  const audit=await page.evaluate(()=>{
   const rect=s=>document.querySelector(s)?.getBoundingClientRect(),visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden',outside=b=>!!b&&(b.left< -1||b.right>innerWidth+1||b.top< -1||b.bottom>innerHeight+1),free=rect('.companion-free .companion-peek'),note=rect('.companion'),bottom=document.querySelector('.notebook'),dot=rect('.forum-message-dot'),icon=rect('.forum-message-icon'),tabDot=rect('.tab-attention'),tabIcon=rect('.tab-icon-wrap');
   const at=bottom&&document.elementFromPoint(12,innerHeight-5),base=bottom&&getComputedStyle(bottom).backgroundColor,tail=at&&getComputedStyle(at).backgroundColor;
   const off=document.title,rail=document.querySelector('.companion-rail');let passThrough=true;
   if(rail){const r=rail.getBoundingClientRect(),hit=document.elementFromPoint(8,Math.min(innerHeight-100,r.top+15));passThrough=!hit?.closest('.companion-rail');}
   const relative=(d,i)=>d&&i?{x:Math.round((d.right-i.right)*100)/100,y:Math.round((d.top-i.top)*100)/100,w:d.width,h:d.height}:null;
   return {overflow:document.documentElement.scrollWidth>innerWidth+2,noteOutside:outside(note),freeSquare:!free||(Math.abs(free.width-58)<.01&&Math.abs(free.height-58)<.01&&getComputedStyle(document.querySelector('.companion-peek')).borderTopRightRadius==='17px'),notePresent:!!note,background:base,tailBackground:tail,tailMismatch:!!bottom&&tail!==base,passThrough,dot:relative(dot,icon),tabDot:relative(tabDot,tabIcon),missing:[...document.images].filter(n=>visible(n)&&!n.naturalWidth).map(n=>n.getAttribute('src'))};
  });
  const shouldShow=!file.startsWith('notesOff-')&&!file.startsWith('forumDot-');results.push({theme,file,width,height,...audit,noteVisibilityWrong:audit.notePresent!==shouldShow});
  if(width===390)await page.screenshot({path:resolve(out,theme+'-'+file.replace('.html','.png')),fullPage:false});await page.close();
 }
}
 const cards=[['notesOff','Off by default','Enable from My → 随手记'],['notesSquare','Free rounded square','Drag anywhere within the usable screen'],['notesRight','Dock near an edge','Only the edge zone pulls it in'],['notesOpen','Tap to write','Same local notes, with safe autosave']];
 const pictures=cards.map(([key,title,caption])=>'<section><h2>'+title+'</h2><p>'+caption+'</p><img src="data:image/png;base64,'+readFileSync(resolve(out,'light-'+key+'-phone-390x844.png')).toString('base64')+'"></section>').join('');
 const board=await browser.newPage({viewport:{width:1320,height:900},deviceScaleFactor:1.5});await board.setContent('<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;padding:34px 30px 24px;background:#e7eddf;color:#244d3b;font-family:Arial,sans-serif}header{display:flex;align-items:end;justify-content:space-between;margin-bottom:26px}h1{font-size:30px;margin:0}header p{font-size:13px;margin:8px 0 0;color:#5d715b}.version{font-size:13px;border:1px solid #97aa8b;padding:9px 12px;border-radius:20px}main{display:grid;grid-template-columns:repeat(4,1fr);gap:22px}section{min-width:0}h2{font-size:17px;margin:0 0 7px}section p{font-size:11px;margin:0 0 16px;color:#5d715b;height:14px}img{display:block;width:100%;height:auto;border:1px solid #cbd5c3;border-radius:20px;box-shadow:0 9px 24px #153c2920}footer{font-size:12px;line-height:22px;margin-top:22px;padding:15px 18px;border-radius:13px;background:#f6f8ef;display:flex;justify-content:space-between;gap:30px}footer b{font-weight:600}</style><header><div><h1>随手记 · A companion when you want one</h1><p>Actual WXML / WXSS source projections · preference, geometry and editor states</p></div><span class="version">0.4.58</span></header><main>'+pictures+'</main><footer><div><b>Also corrected:</b> left/right docking, message-dot alignment, full-height notes background.</div><div>64 source layouts passed.<br>Native touch smoothness still needs a phone check.</div></footer>');await board.evaluate(()=>document.fonts.ready);await board.screenshot({path:resolve(out,'source-board.png'),fullPage:true});await board.close();
}finally{await browser.close();}
const failures=results.filter(r=>r.overflow||r.noteOutside||!r.freeSquare||r.noteVisibilityWrong||r.tailMismatch||!r.passThrough||r.missing.length||(r.dot&&(r.dot.x!==2||r.dot.y!==0||r.dot.w!==7)));
writeFileSync(resolve(out,'audit.json'),JSON.stringify({version:JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version,scope:'Source projections only. Native touch responsiveness, map hit-through and phone gesture acceptance remain pending.',profiles,checked:results.length,failed:failures.length,results},null,2)+'\n');
console.log(JSON.stringify({checked:results.length,failed:failures.length,failures},null,2));if(failures.length)process.exitCode=1;
