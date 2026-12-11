// Focused geometry/content checks against final source projections.
import {createRequire} from 'node:module';
const {webkit}=createRequire(import.meta.url)(process.env.BIRD_PLAYWRIGHT_MODULE||'playwright');
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {settleProjection} from './projection-ready-04104.mjs';
const root=resolve(process.env.BIRD_VISUAL_106_ROOT),rows=[];
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(join(dir,d.name)):d.name.endsWith('.html')?[join(dir,d.name)]:[]);}
const browser=await webkit.launch({headless:true});
try{for(const file of files(root)){
 const html=readFileSync(file,'utf8'),size=html.match(/name="bird-projection-window" content="(\d+)x(\d+)"/),page=await browser.newPage({viewport:{width:+size[1],height:+size[2]}});await page.goto(pathToFileURL(file).href);await page.evaluate(settleProjection);
 const result=await page.evaluate(()=>{
  const problems=[],rect=n=>n.getBoundingClientRect(),shown=n=>n.getClientRects().length&&rect(n).width>0;
  for(const n of document.querySelectorAll('.tool-toggle'))if(shown(n)&&n.classList.contains('ui-close')!==(n.getAttribute('aria-expanded')==='true'))problems.push('attachment intent color');
  for(const n of document.querySelectorAll('.send-art')){const a=rect(n),b=rect(n.closest('button'));if(a.width!==20||a.height!==20||a.left<b.left||a.right>b.right||a.top<b.top||a.bottom>b.bottom)problems.push('send icon box');}
  for(const image of document.querySelectorAll('.storage-preview-image')){const a=rect(image),frame=rect(image.closest('.storage-preview'));if(image.naturalWidth&&Math.abs(a.height-a.width*image.naturalHeight/image.naturalWidth)>1)problems.push('storage photo ratio');if(frame.height>a.height+112)problems.push('storage preview retains excessive blank space');}
  const birds=[...document.querySelectorAll('.look-bird')];for(const a of birds)for(const b of birds)if(a!==b&&Math.abs(rect(a).top-rect(b).top)<1){const ai=a.querySelector('img'),bi=b.querySelector('img'),at=a.querySelector('text,span'),bt=b.querySelector('text,span');if(ai&&bi&&Math.abs(rect(ai).top-rect(bi).top)>1)problems.push('bird artwork alignment');if(at&&bt&&Math.abs(rect(at).top-rect(bt).top)>1)problems.push('bird label alignment');}
  for(const n of document.querySelectorAll('.preset-active .preset-check-art'))if(!n.naturalWidth||rect(n).width!==12||rect(n).height!==12)problems.push('selected preset artwork');
  for(const n of document.querySelectorAll('.selected-work>span,.work-choice>span:first-child,.inspector-link-copy')){n.textContent='Long_species_and_observation_reference_'.repeat(6)+'湖边的观察记录'.repeat(5);}
  for(const n of document.querySelectorAll('.selected-work,.work-choice,.inspector-link'))if(shown(n)&&n.scrollWidth>n.clientWidth+1)problems.push('long content exceeds action frame');
  return {problems:[...new Set(problems)],send:document.querySelectorAll('.send-art').length,birdCards:birds.length};
 });rows.push({file,...result});await page.close();}
}finally{await browser.close();}
const result={scope:'Source DOM geometry, actual fixture images and labelled long-text stress; no native-device claim.',cases:rows.length,failed:rows.filter(r=>r.problems.length),rows};writeFileSync(process.env.BIRD_VISUAL_106_RESULT,JSON.stringify(result,null,2));console.log(JSON.stringify({cases:result.cases,failed:result.failed.length}));if(result.failed.length)process.exitCode=1;
