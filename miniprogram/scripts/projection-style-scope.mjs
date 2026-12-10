// Browser-only equivalent of the page/custom-component isolation used by the
// source projection. Do not depend on @scope: some WebKit builds parse it while
// leaving its declarations inactive.
function selectors(text) {
 const out=[];let start=0,depth=0,quote='';
 for(let i=0;i<text.length;i++){
  const c=text[i];if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='('||c==='[')depth++;else if(c===')'||c===']')depth--;
  else if(c===','&&!depth){out.push(text.slice(start,i));start=i+1;}
 }
 out.push(text.slice(start));return out;
}
function targetSelector(selector,root){
 let text=selector.trim();if(!text)return text;
 const excluded=root?`${root} .component-host,${root} .component-host *`:'.component-host,.component-host *';
 text=root?(text.includes(':host')?text.replaceAll(':host',root):`${root} ${text}`):text;
 // Put the boundary on the selected element, before any pseudo-element.
 let quote='',depth=0,at=text.length;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='('||c==='[')depth++;else if(c===')'||c===']')depth--;
  else if(c===':'&&text[i+1]===':'&&!depth){at=i;break;}
 }
 return text.slice(0,at)+`:not(${excluded})`+text.slice(at);
}
export function projectionStyles(css,root=''){
 // Comments cannot contain rules. Strings, functional selectors, nested at-rules
 // and keyframes are preserved; only ordinary selectors receive boundaries.
 const source=css.replace(/\/\*[\s\S]*?\*\//g,'');let out='',start=0;
 for(let i=0;i<source.length;i++){
  let c=source[i];if(c==='"'||c==="'"){const q=c;while(++i<source.length){if(source[i]==='\\')i++;else if(source[i]===q)break;}continue;}
  if(c===';'){out+=source.slice(start,i+1);start=i+1;continue;}
  if(c!=='{')continue;
  const header=source.slice(start,i).trim(),bodyStart=i+1;let depth=1;
  while(++i<source.length&&depth){c=source[i];if(c==='"'||c==="'"){const q=c;while(++i<source.length){if(source[i]==='\\')i++;else if(source[i]===q)break;}}else if(c==='{')depth++;else if(c==='}')depth--;}
  if(depth)throw Error('Unbalanced source projection CSS');
  // The scan stops one character after the matching closing brace.
  const body=source.slice(bodyStart,i-1);
  if(/^@(media|supports|layer|container)\b/.test(header))out+=header+'{'+projectionStyles(body,root)+'}';
  else if(header.startsWith('@'))out+=header+'{'+body+'}';
  else out+=selectors(header).map(s=>targetSelector(s,root)).join(',')+'{'+body+'}';
  start=i;i--;
 }
 return out+source.slice(start);
}

// Every visual run verifies that page styles apply and do not leak through an
// isolated component boundary. A screenshot must never silently omit its CSS.
export async function assertProjectionStyleIsolation(page){
 const css=projectionStyles('.scope-probe{color:rgb(11,22,33)} .scope-probe::before{content:"page"}')+
  projectionStyles('.scope-probe{color:rgb(44,55,66)}','.projection-outer')+
  projectionStyles('.scope-probe{color:rgb(77,88,99)}','.projection-inner');
 await page.setContent('<style>'+css+'</style><div id="probe-page" class="scope-probe"></div><div class="component-host projection-outer"><div id="probe-outer" class="scope-probe"></div><div class="component-host projection-inner"><div id="probe-inner" class="scope-probe"></div></div></div>');
 const actual=await page.evaluate(()=>['probe-page','probe-outer','probe-inner'].map(id=>getComputedStyle(document.getElementById(id)).color));
 const expected=['rgb(11, 22, 33)','rgb(44, 55, 66)','rgb(77, 88, 99)'];
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Projection style isolation failed: '+JSON.stringify(actual));
}
