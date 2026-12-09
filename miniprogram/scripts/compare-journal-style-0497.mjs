import {createRequire} from 'node:module';
import {readFileSync,readdirSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url),pw=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const before=(process.env.BIRD_COMPARE_BEFORE||'').split(',').map(p=>resolve(p)),after=(process.env.BIRD_COMPARE_AFTER||'').split(',').map(p=>resolve(p)),out=resolve(process.env.BIRD_COMPARE_OUT||'style-comparison');
const scope=new Set(['pages/journal/index','journal/editor/index']),hash=data=>createHash('sha256').update(data).digest('hex'),index=new Map();
const meta=text=>({route:text.match(/name="bird-source-route" content="([^"]+)"/)?.[1],width:Number(text.match(/name="bird-projection-window" content="(\d+)x/)?.[1]),height:Number(text.match(/name="bird-projection-window" content="\d+x(\d+)"/)?.[1]),visibleHeight:Number(text.match(/name="bird-visible-height" content="(\d+)"/)?.[1])});
for(const dir of before)if(existsSync(dir))for(const name of readdirSync(dir).filter(n=>n.endsWith('.html'))){const p=resolve(dir,name),text=readFileSync(p,'utf8');if(scope.has(meta(text).route))index.set(name,p);}
const pairs=[],requested=(process.env.BIRD_COMPARE_STATES||'').split(',').filter(Boolean),control=process.env.BIRD_COMPARE_CONTROL==='1';
for(const dir of after)for(const name of readdirSync(dir).filter(n=>n.endsWith('.html'))){const old=index.get(name);if(!old||requested.length&&!requested.some(s=>name.startsWith(s+'-')))continue;const next=control?old:resolve(dir,name),a=readFileSync(old,'utf8'),b=readFileSync(next,'utf8'),m=meta(a),n=meta(b);if(!scope.has(n.route))continue;if(JSON.stringify(m)!==JSON.stringify(n))throw Error('Different source window/route: '+name);pairs.push({name,old,next,...m,beforeHTMLSHA256:hash(a),afterHTMLSHA256:hash(b)});}
if(!pairs.length)throw Error('No matching journal source cases');mkdirSync(out,{recursive:true});
const results=[];
for(const engine of (process.env.BIRD_COMPARE_ENGINES||'chromium,webkit').split(',')){
 const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.BIRD_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--allow-file-access-from-files']}:{} )}),context=await browser.newContext({deviceScaleFactor:1});await context.route(/^https?:/,route=>route.abort());let cursor=0;
 const settle=async(page,file,pair)=>{
  await page.setViewportSize({width:pair.width,height:pair.height});await page.goto(pathToFileURL(file).href);await page.evaluate(()=>document.fonts.ready);
  await page.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'});
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));if(typeof window.fit==='function')window.fit();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 };
 const snapshot=page=>page.evaluate(()=>{
  const properties=['display','position','boxSizing','width','height','minWidth','minHeight','maxWidth','maxHeight','margin','padding','borderWidth','borderStyle','borderColor','borderRadius','gap','gridTemplateColumns','gridTemplateRows','alignItems','alignContent','justifyContent','flexDirection','flexGrow','flexShrink','overflowX','overflowY','fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','color','backgroundColor','backgroundImage','backgroundPosition','backgroundSize','boxShadow','textShadow','opacity','transform','transformOrigin','filter','zIndex','visibility','objectFit','textAlign','whiteSpace','wordBreak','textDecorationLine','textDecorationColor','textDecorationThickness','content'];
  const style=(n,pseudo)=>{const s=getComputedStyle(n,pseudo);return Object.fromEntries(properties.map(p=>[p,s[p]]));};
  return [...document.body.querySelectorAll('*')].filter(n=>!['STYLE','SCRIPT'].includes(n.tagName)).map((n,index)=>{const r=n.getBoundingClientRect();return {index,tag:n.tagName,classes:n.getAttribute('class')||'',rect:[r.x,r.y,r.width,r.height].map(v=>Math.round(v*10000)/10000),text:[...n.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent.replace(/\s+/g,' ').trim()).join(''),style:style(n),before:style(n,'::before'),after:style(n,'::after')};});
 });
 async function worker(){while(cursor<pairs.length){const pair=pairs[cursor++],old=await context.newPage(),next=await context.newPage();try{
  await Promise.all([settle(old,pair.old,pair),settle(next,pair.next,pair)]);
  for(const position of ['start','end']){
   if(position==='end')for(const page of [old,next])await page.evaluate(()=>{for(const n of document.querySelectorAll('*')){const s=getComputedStyle(n);if(/auto|scroll/.test(s.overflowY)&&n.scrollHeight>n.clientHeight)n.scrollTop=n.scrollHeight;}});
   const dom=await Promise.all([snapshot(old),snapshot(next)]),domText=dom.map(v=>JSON.stringify(v)),domExact=domText[0]===domText[1];
   const shots=await Promise.all([old,next].map(p=>p.screenshot({clip:{x:0,y:0,width:pair.width,height:Math.min(pair.height,pair.visibleHeight||pair.height)}}))),equal=shots[0].equals(shots[1]);
   const row={...pair,engine,engineVersion:browser.version(),position,beforePNG:hash(shots[0]),afterPNG:hash(shots[1]),pngBytesExact:equal,geometryAndComputedStyleExact:domExact,beforeDOMSHA256:hash(domText[0]),afterDOMSHA256:hash(domText[1])};results.push(row);
   if(!domExact){const stem=engine+'-'+position+'-'+pair.name.slice(0,-5);writeFileSync(resolve(out,stem+'-dom-before.json'),domText[0]);writeFileSync(resolve(out,stem+'-dom-after.json'),domText[1]);row.domDifferenceFiles=[stem+'-dom-before.json',stem+'-dom-after.json'];}
   if(!equal){const stem=engine+'-'+position+'-'+pair.name.slice(0,-5);writeFileSync(resolve(out,stem+'-before.png'),shots[0]);writeFileSync(resolve(out,stem+'-after.png'),shots[1]);row.differenceFiles=[stem+'-before.png',stem+'-after.png'];}
  }
 }catch(e){results.push({...pair,engine,error:String(e)});}finally{await old.close();await next.close();}}}
 try{await Promise.all(Array.from({length:Number(process.env.BIRD_COMPARE_WORKERS)||3},worker));}finally{await context.close();await browser.close();}
}
const report={basis:'Matching controlled source cases, same engine/fonts/window, animations suppressed, start/end scroll. Exact PNG bytes imply exact source pixels; mismatches retain images and geometry/computed-style evidence for separate triage. Not native rendering or motion acceptance.',controlSameHTML:control,cases:pairs.length,comparisons:results.length,pngExact:results.filter(r=>r.pngBytesExact).length,mismatches:results.filter(r=>r.pngBytesExact===false).length,domExact:results.filter(r=>r.geometryAndComputedStyleExact).length,domMismatches:results.filter(r=>r.geometryAndComputedStyleExact===false).length,errors:results.filter(r=>r.error).length,results};writeFileSync(resolve(out,'comparison.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({cases:report.cases,comparisons:report.comparisons,pngExact:report.pngExact,mismatches:report.mismatches,domExact:report.domExact,domMismatches:report.domMismatches,errors:report.errors}));if(report.errors)process.exitCode=1;
