import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalizeStyleText} from './style-text.mjs';

const require=createRequire(import.meta.url);
const ts=require('typescript');
// Tokenizer/serializer from the already pinned clean-css 5.3.3. No optimizers run.
const tokenize=require('clean-css/lib/tokenizer/tokenize'),writer=require('clean-css/lib/writer/helpers');
function serialize(tokens){const context={output:[],indentWith:'',store(ctx,token){ctx.output.push(typeof token==='string'?token:token[1]);}};writer.all(context,tokens);return context.output.join('');}
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const journalStyleSource='journal/editor/base.wxss';
export const journalShelfStyle='pages/journal/index.wxss';
const dynamicClasses=['ui-dark','ui-light'];
const dynamicPrefixes=['paper-','cloud-bird-','deck-arrival-','art-','companion-'];
const unresolved='__unresolved_dynamic_class__';

export function classInventory(markups,{fonts=['serif','sans','hand','brush','running','cursive','fangsong','mono']}={}){
 const classes=new Set(dynamicClasses);
 for(const markup of markups)for(const m of markup.matchAll(/\b(?:class|hover-class|placeholder-class)\s*=\s*(["'])([\s\S]*?)\1/g)){
  // Including expression identifiers is a conservative superset, never a removal.
  for(const name of m[2].match(/[A-Za-z_][\w-]*/g)||[])classes.add(name);
  for(const expression of m[2].matchAll(/\{\{([\s\S]*?)\}\}/g)){
   const code=expression[1].trim(),prefix=m[2].slice(0,expression.index).match(/[A-Za-z_][\w-]*$/)?.[0]||'';
   if(code==='uiThemeClass')continue;
   if(code==='item.font'){for(const font of fonts)classes.add(font);continue;}
   if(dynamicPrefixes.some(p=>prefix.startsWith(p)))continue;
   const file=ts.createSourceFile('class.ts','const value=('+code+');',ts.ScriptTarget.Latest,true);
   const known=node=>{
    if(ts.isParenthesizedExpression(node))return known(node.expression);
    if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))return true;
    if(ts.isConditionalExpression(node))return known(node.whenTrue)&&known(node.whenFalse);
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken&&ts.isStringLiteral(node.left))return dynamicPrefixes.some(p=>node.left.text.split(/\s+/).at(-1).startsWith(p));
    return false;
   };
   const declaration=file.statements[0]?.declarationList?.declarations[0];
   // A future unknown computed binding keeps the full stylesheet, never guesses.
   if(file.parseDiagnostics.length||!declaration||!known(declaration.initializer))classes.add(unresolved);
  }
 }
 return classes;
}
function parse(source){
 const context={warnings:[],inputSourceMapTracker:{isTracking:()=>false}},tokens=tokenize(source,context);
 if(context.warnings.length)throw Error('Cannot split an ambiguous journal stylesheet: '+context.warnings.join('; '));
 return tokens;
}
/** Remove only selectors requiring a class absent from this page and its components.
 * Preserve imports, declarations, order, keyframes, unknown syntax and functional selectors.
 */
export function splitJournalStyle(source,classes){
 const removed=[],kept=[];
 const possible=selector=>{
  if(/\\|:(?:not|is|where|has)\(|\[/.test(selector))return true;
  if(classes.has(unresolved))return true;
  return [...selector.matchAll(/\.([A-Za-z_][\w-]*)/g)].every(([,name])=>classes.has(name)||dynamicPrefixes.some(p=>name.startsWith(p)));
 };
 function filter(tokens){return tokens.flatMap(token=>{
  if(token[0]==='rule'){
   const scopes=token[1].filter(s=>{const yes=possible(s[1]);(yes?kept:removed).push(s[1]);return yes;});
   return scopes.length?[[token[0],scopes,token[2]]]:[];
  }
  if(token[0]==='nested-block'&&!token[1].some(s=>/^@(?:-\w+-)?keyframes\b/.test(s[1]))){
   const children=filter(token[2]);return children.length?[[token[0],token[1],children]]:[];
  }
  return [token];
 });}
 const tokens=parse(source),roundtrip=serialize(tokens);
 // The caller also checks the normal compactor's exact-token invariant.
 return {source:serialize(filter(tokens))+'\n',roundtrip,removed,kept};
}
function reachableMarkups(project){
 const paths=new Set(),visit=path=>{
  if(paths.has(path))return;paths.add(path);
  const config=JSON.parse(readFileSync(resolve(project,'miniprogram',path+'.json'),'utf8'));
  for(const component of Object.values(config.usingComponents||{})){
   if(typeof component!=='string'||!component.startsWith('/')&&!component.startsWith('.'))throw Error('Unresolved shelf component');
   const target=component.startsWith('/')?component.slice(1):resolve('/'+dirname(path),component).slice(1);
   visit(target);
  }
 };
 visit('pages/journal/index');
 return [...paths].sort().map(path=>readFileSync(resolve(project,'miniprogram',path+'.wxml'),'utf8'));
}
export function buildJournalShelfStyle({project=root,check=false,equivalent}={}){
 const source=normalizeStyleText(readFileSync(resolve(project,'styles/authoring',journalStyleSource),'utf8'));
 const appearance=readFileSync(resolve(project,'miniprogram/services/journal-appearance.ts'),'utf8');
 const fonts=[...appearance.matchAll(/\{id:'([^']+)',name:/g)].map(m=>m[1]);
 if(!fonts.includes('serif')||!fonts.includes('sans'))throw Error('Journal font class catalogue could not be checked');
 const result=splitJournalStyle(source,classInventory(reachableMarkups(project),{fonts}));
 if(!equivalent||!equivalent(source,result.roundtrip))throw Error('Journal CSS parser changed source tokens');
 const target=resolve(project,'styles/authoring',journalShelfStyle);
 const stale=normalizeStyleText(readFileSync(target,'utf8'))!==result.source;
 if(!check&&stale)writeFileSync(target,result.source);
 return {removedSelectors:result.removed.length,retainedSelectors:result.kept.length,stale:check&&stale};
}
