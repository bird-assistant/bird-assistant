// Actual-source projections only; this does not establish native rendering or model quality.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {delivery078Kinds} from './delivery-0478-fixtures.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),{chromium}=require(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
const packed=process.env.BIRD_CHROMIUM_MODULE?(await import(pathToFileURL(process.env.BIRD_CHROMIUM_MODULE).href)).default:null;
const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||(packed?await packed.executablePath():undefined),headless:true,args:[...(packed?.args||['--no-sandbox']),'--allow-file-access-from-files']});
const out=resolve(root,process.env.BIRD_DELIVERY_OUT||'docs/design/delivery-0.4.78/browser'),temp=mkdtempSync(resolve(tmpdir(),'bird-0478-review-')),profilesFile=process.env.BIRD_DELIVERY_PROFILES||'scripts/delivery-0465-profiles.json',profiles=JSON.parse(readFileSync(resolve(root,profilesFile),'utf8')).profiles,states=process.env.BIRD_DELIVERY_STATES?.split(',')||[...delivery078Kinds,'journalReader','receivedReader','editorFonts'],results=[];
mkdirSync(out,{recursive:true});
try{
 for(const theme of ['light','dark']){
  const folder=resolve(temp,theme);execFileSync(process.execPath,[resolve(root,'scripts/review-phone-layouts.mjs'),'--delivery-0478'],{cwd:root,env:{...process.env,BIRD_LAYOUT_OUT:folder,BIRD_LAYOUT_THEME:theme,BIRD_LAYOUT_CAPSULE:'1',BIRD_LAYOUT_PROFILES:profilesFile,BIRD_LAYOUT_STATES:states.join(',')},stdio:'pipe'});
  const context=await browser.newContext({deviceScaleFactor:2}),files=readdirSync(folder).filter(f=>f.endsWith('.html'));let cursor=0;
  async function worker(){
   while(cursor<files.length){const file=files[cursor++],match=file.match(/-(\d+)x(\d+)\.html$/),width=Number(match[1]),height=Number(match[2]),profile=profiles.find(p=>file.includes('-'+p.id+'-')),kind=file.slice(0,file.indexOf('-'+profile.id+'-')),page=await context.newPage();
    try{
     await page.setViewportSize({width,height});await page.goto(pathToFileURL(resolve(folder,file)).href);await page.evaluate(()=>document.fonts.ready);
     const audit=await page.evaluate(({kind,profile})=>{
      const errors=[],rect=n=>n.getBoundingClientRect(),within=(a,b)=>a.left>=b.left-.7&&a.right<=b.right+.7&&a.top>=b.top-.7&&a.bottom<=b.bottom+.7;
      const sheet=document.querySelector('.ai-sheet'),component=document.querySelector('.projection-assistant'),scroll=sheet?.querySelector('.sheet-scroll');
      const missing=[...document.querySelectorAll('img')].filter(n=>n.getAttribute('src')&&!n.complete||n.complete&&n.getAttribute('src')&&n.naturalWidth===0).map(n=>n.getAttribute('src'));
      if(missing.length)errors.push('missing source images');
      if(kind.startsWith('assist')){
       if(!sheet)errors.push('assistant sheet missing');else if(!within(rect(sheet),{left:0,right:innerWidth,top:0,bottom:innerHeight}))errors.push('assistant outside viewport');
       if(kind!=='assistWriting'&&!component)errors.push('page adjustment mode missing');
       if(kind==='assistWriting'&&component)errors.push('writing mode replaced');
       if(kind==='assistKeyboard'&&sheet&&rect(sheet).bottom>innerHeight-Math.min(260,innerHeight*.38)+.7)errors.push('sheet overlaps controlled keyboard footprint');
       if(!scroll||rect(scroll).height<40)errors.push('result scroll too small');
       if(component&&scroll){const previous=scroll.scrollTop;for(const n of component.querySelectorAll('button,textarea')){const before=rect(n);if(!before.width||!before.height)continue;n.scrollIntoView({block:'nearest',inline:'nearest'});if(!within(rect(n),rect(scroll)))errors.push('control cannot be fully revealed: '+(n.getAttribute('data-action')||n.tagName));if(n.tagName==='BUTTON'&&(rect(n).height<43.5||rect(n).width<35))errors.push('small assistant control');if(rect(n).left<rect(component).left-.7||rect(n).right>rect(component).right+.7)errors.push('assistant horizontal overflow');}scroll.scrollTop=previous;}
       const apply=component?.querySelector('.assistant-apply');if(['assistTextReview','assistFontError','assistLong'].includes(kind)&&apply&&!apply.disabled)errors.push('unreviewed or failed font can apply');
       if(kind==='assistNoChange'&&apply)errors.push('empty proposal apply visible');
       if(kind==='assistBusy'&&!component?.querySelector('[data-action="generate"]')?.disabled)errors.push('duplicate generation enabled');
       if(['assistError','assistStale','assistFontError','assistOlderService','assistLong'].includes(kind)&&!component?.querySelector('.assistant-error'))errors.push('recovery notice absent');
       if(kind==='assistTextReview'&&component?.querySelectorAll('.assistant-warning').length<3)errors.push('factual review hints missing');
       for(const card of component?.querySelectorAll('.reader-media-card')||[]){const title=card.querySelector('.reader-media-title');if(title&&!within(rect(title),rect(card)))errors.push('static media label clipped');}
       if(component?.querySelector('.reader-media-card[aria-role="button"],.reader-photo-clip[aria-role="button"]'))errors.push('static preview announces playback');
       for(const stage of component?.querySelectorAll('.assistant-preview-stage')||[]){const p=stage.querySelector('.reader-page');if(p&&(rect(p).width>rect(stage).width+.7||rect(p).height>rect(stage).height+.7))errors.push('preview clipped');}
      }
      // Source text color checks use the actual background stack, including translucent cards.
      const rgba=s=>{const a=s.match(/[\d.]+/g);return a?a.slice(0,3).map(Number).concat(a.length>3?Number(a[3]):1):[0,0,0,0];},over=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3])).concat(1),lum=a=>a.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0),contrast=[];
      for(const n of component?.querySelectorAll('button,.assistant-copy,.assistant-label,.assistant-value,.assistant-error,.assistant-warning')||[]){if(n.disabled||!rect(n).height)continue;let bg=[255,255,255,1],chain=[];for(let p=n;p;p=p.parentElement)chain.unshift(p);for(const p of chain)bg=over(rgba(getComputedStyle(p).backgroundColor),bg);const fg=over(rgba(getComputedStyle(n).color),bg),ratio=(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);if(ratio<3)contrast.push({text:n.textContent.slice(0,70),ratio});}
      if(contrast.length)errors.push('assistant contrast below 3:1');
      return {errors:[...new Set(errors)],missing,contrast,body:scroll?{height:rect(scroll).height,scrollHeight:scroll.scrollHeight}:null,profile:profile.id};
     },{kind,profile});
     if(kind==='assistPressed'){const style=await page.locator('.assistant-apply').first().evaluate(n=>{n.classList.add(n.getAttribute('hover-class'));const s=getComputedStyle(n);return {radius:parseFloat(s.borderRadius),opacity:Number(s.opacity)};});if(style.radius<10||style.opacity>=1)audit.errors.push('pressed state missing');}
     if(width===390||width===320||height===360){await page.screenshot({path:resolve(out,`${theme}-${kind}-${width}.png`)});if(kind.startsWith('assist')&&kind!=='assistWriting'){const target=page.locator(kind==='assistPressed'?'.assistant-apply':kind==='assistKeyboard'?'.assistant-instructions':kind==='assistBusy'?'[data-action="cancel"]':kind==='assistAfter'||kind==='assistBefore'?'.assistant-preview':kind==='assistTextReview'?'.assistant-review':kind==='assistReview'||kind==='assistMedia'||kind==='assistPage'||kind==='assistLong'||kind==='assistPressed'?'.assistant-change':'.assistant-error').first();if(await target.count()){await target.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(out,`${theme}-${kind}-${width}-detail.png`)});}}}
     results.push({theme,kind,width,height,...audit});
    }finally{await page.close();}
   }
  }
  await Promise.all([worker(),worker(),worker()]);await context.close();console.log(JSON.stringify({theme,checked:results.length}));
 }
}finally{await browser.close();rmSync(temp,{recursive:true,force:true});}
const failures=results.filter(r=>r.errors.length),report={version:'0.4.78',engine:'Chromium actual-source projection; native/hosted/model acceptance is separate',profiles,states,checked:results.length,failed:failures.length,results};
writeFileSync(resolve(out,'audit.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({checked:report.checked,failed:report.failed,failures},null,2));if(failures.length)process.exitCode=1;
