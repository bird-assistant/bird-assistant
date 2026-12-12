import CleanCSS from 'clean-css';
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildJournalShelfStyle} from './journal-style-split.mjs';
import {normalizeStyleText} from './style-text.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
// No selector/value/cascade optimization, imports, rebasing or remote fetching.
export const styleOptions={inline:false,rebase:false,compatibility:{properties:{zeroUnits:false,colors:false}},level:{1:{all:false,removeWhitespace:true,specialComments:'all',selectorsSortingMethod:false,roundingPrecision:false,variableValueOptimizers:[]},2:false}};
/** Exact non-whitespace tokens/string contents/order, ignoring optional final semicolons. */
export function styleTokens(source){
 let output='',quote='',comment=false;
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(comment){if(source.slice(i,i+2)==='*/'){comment=false;i++;}continue;}
  if(quote){output+=c;if(c==='\\'&&i+1<source.length){output+=source[++i];continue;}if(c===quote)quote='';continue;}
  if(source.slice(i,i+2)==='/*'){comment=true;i++;continue;}
  if(c==='"'||c==="'"){quote=c;output+=c;continue;}
  if(/\s/.test(c))continue;
  if(c==='}'&&output.endsWith(';'))output=output.slice(0,-1);
  output+=c;
 }
 if(quote||comment)throw Error('Unterminated stylesheet literal.');return output;
}
// WXSS accepts quoted imports after rules; CSS serializers can discard or rewrite them.
// Keep each directive at its exact cascade position behind an opaque preserved comment.
function preserveImports(source){
 if(source.includes('BIRD_WXSS_IMPORT_'))throw Error('Reserved stylesheet marker.');
 const imports=[];let output='',start=0,quote='',comment=false;
 for(let i=0;i<source.length;i++){
  if(comment){if(source.slice(i,i+2)==='*/'){comment=false;i++;}continue;}
  if(quote){if(source[i]==='\\'){i++;continue;}if(source[i]===quote)quote='';continue;}
  if(source.slice(i,i+2)==='/*'){comment=true;i++;continue;}
  if(source[i]==='"'||source[i]==="'"){quote=source[i];continue;}
  if(source.slice(i,i+7)==='@import'){
   const match=/^@import\s+(?:"[^"\r\n]+"|'[^'\r\n]+')\s*;/.exec(source.slice(i));
   if(!match)throw Error('Only reviewed quoted WXSS imports may be compacted.');
   const marker='/*!BIRD_WXSS_IMPORT_'+imports.length+'*/';imports.push({marker,value:match[0]});
   output+=source.slice(start,i)+marker;i+=match[0].length-1;start=i+1;
  }
 }
 return {source:output+source.slice(start),imports};
}
export function compactStyle(source){
 source=normalizeStyleText(source);
 const protectedSource=preserveImports(source),result=new CleanCSS(styleOptions).minify(protectedSource.source);
 if(result.errors.length||result.warnings.length)throw Error('Stylesheet could not be compacted without warnings.');
 let output=result.styles;for(const {marker,value}of protectedSource.imports){if(output.split(marker).length!==2)throw Error('WXSS import was not preserved.');output=output.replace(marker,value);}
 if(styleTokens(source)!==styleTokens(output))throw Error('Compaction changed stylesheet tokens.');
 return output+'\n';
}
export function buildStyles({check=false,project=root}={}){
 const shelf=buildJournalShelfStyle({project,check,equivalent:(a,b)=>styleTokens(a)===styleTokens(b)});
 const paths=JSON.parse(readFileSync(resolve(project,'styles/manifest.json'),'utf8'));
 if(!Array.isArray(paths)||new Set(paths).size!==paths.length||paths.some(p=>typeof p!=='string'||!p.endsWith('.wxss')||p.includes('..')||p.startsWith('/')))throw Error('Invalid style manifest.');
 let authoringBytes=0,runtimeBytes=0;const stale=shelf.stale?['authoring:'+ 'pages/journal/index.wxss']:[];
 for(const path of paths){
  const source=normalizeStyleText(readFileSync(resolve(project,'styles/authoring',path),'utf8')),output=compactStyle(source),target=resolve(project,'miniprogram',path);
  authoringBytes+=Buffer.byteLength(source);runtimeBytes+=Buffer.byteLength(output);
  if(check){if(normalizeStyleText(readFileSync(target,'utf8'))!==output)stale.push(path);}
  else writeFileSync(target,output);
 }
 return {files:paths.length,authoringBytes,runtimeBytes,savedBytes:authoringBytes-runtimeBytes,stale,journalShelf:shelf};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);if(args.some(a=>a!=='--check'))throw Error('Usage: node scripts/compact-styles.mjs [--check]');
 const result=buildStyles({check:args.includes('--check')});process.stdout.write(JSON.stringify(result)+'\n');if(result.stale.length)process.exitCode=1;
}
