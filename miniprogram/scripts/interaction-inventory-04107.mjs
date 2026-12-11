// Source inventory is a review queue, never an assertion of behavioral coverage.
import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,dirname,relative,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertWxmlSyntax} from './wxml-syntax.mjs';
import ts from 'typescript';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),appRoot=resolve(root,'miniprogram');
const out=resolve(process.env.BIRD_INTERACTION_INVENTORY||resolve(root,'docs/testing/interaction-inventory-0.4.107.json.gz'));
const app=JSON.parse(readFileSync(resolve(appRoot,'app.json'),'utf8'));
const routes=[...app.pages,...app.subpackages.flatMap(p=>p.pages.map(v=>p.root+'/'+v))];
const walk=p=>readdirSync(p,{withFileTypes:true}).flatMap(d=>d.isDirectory()?walk(resolve(p,d.name)):[resolve(p,d.name)]);
const templates=walk(appRoot).filter(p=>p.endsWith('.wxml'));
const native=new Set(['button','input','textarea','slider','switch','checkbox','checkbox-group','radio','radio-group','picker','picker-view','scroll-view','swiper','movable-view','camera','video','audio','map','canvas','navigator','editor']);
const passiveEvent=/^(load|error|initdone|ready|progress|loaded|rendered|complete|metadata|frame)$/;
const userEvent=/^(tap|longtap|longpress|touchstart|touchmove|touchend|touchcancel|input|change|changing|confirm|focus|blur|keyboardheightchange|scroll|scrolltolower|scrolltoupper|transition|animationfinish|regionchange|markertap|callouttap|controltap|poitap|play|pause|ended|timeupdate|seekcomplete|fullscreenchange|linechange|refresherpulling|refresherrefresh|refresherrestore|refresherabort|statuschange|scale)$/;
function family(path,conditions){
 if(/field\/(media-studio|post-clip)\/|post-clip-player|journal\/(media-player|storage)\//.test(path))return '01-media';
 if(/journal\/|pages\/journal\//.test(path))return '03-journal';
 if(/field\/(social|hub)\/|pages\/community\//.test(path)){
  if(path.includes('/hub/')&&conditions.some(c=>/species|library|external|growth|badges/.test(c)))return '05-discovery';
  return '04-community';
 }
 if(/pages\/identify\/|encounter\/review\//.test(path))return '06-recognition';
 if(/field\/(picker|trip|nearby|compare)\/|travel\/|pages\/home\/|field-map|bird-finder|finder-insight|map-inspector|guide-card/.test(path))return '05-discovery';
 if(/repair|backup|portable|maintenance|cloud-vault|pages\/profile\/|field\/(help|studio)\/|personal\//.test(path))return '07-account-storage';
 return '02-shared-notes';
}
function methods(path){
 const file=resolve(appRoot,path+'.ts');if(!existsSync(file))return {declared:[],spreads:[]};
 const ast=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true),names=[],spreads=[];
 const object=obj=>{for(const p of obj.properties){if(ts.isSpreadAssignment(p)){spreads.push(p.expression.getText(ast));continue;}const name=p.name?.getText(ast).replace(/^['"]|['"]$/g,'');if(name==='methods'&&ts.isPropertyAssignment(p)&&ts.isObjectLiteralExpression(p.initializer))object(p.initializer);else if(ts.isMethodDeclaration(p)||(ts.isPropertyAssignment(p)&&(ts.isArrowFunction(p.initializer)||ts.isFunctionExpression(p.initializer))))names.push(name);}};
 const visit=n=>{if(ts.isCallExpression(n)&&['Page','Component'].includes(n.expression.getText(ast))&&n.arguments[0]&&ts.isObjectLiteralExpression(n.arguments[0]))object(n.arguments[0]);ts.forEachChild(n,visit);};visit(ast);return {declared:names,spreads};
}
const records=[],files=[],edges=new Map();
for(const file of templates){
 const path=relative(appRoot,file).replace(/\\/g,'/').replace(/\.wxml$/,''),source=readFileSync(file,'utf8');assertWxmlSyntax(source,path);
 const config=existsSync(resolve(appRoot,path+'.json'))?JSON.parse(readFileSync(resolve(appRoot,path+'.json'),'utf8')):{},controller=methods(path),children=[];
 for(const [tag,value]of Object.entries({...app.usingComponents,...config.usingComponents}))if(typeof value==='string'&&!value.startsWith('plugin:')&&new RegExp('<'+tag+'(?:\\s|/|>)').test(source))children.push({tag,path:posix.normalize(value.startsWith('/')?value.slice(1):posix.join(posix.dirname(path),value))});
 edges.set(path,children.map(v=>v.path));const stack=[];let count=0,inWxs=false;
 for(const match of source.matchAll(/<!--[\s\S]*?-->|<\/?[\w-]+\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)){
  const token=match[0];if(token.startsWith('<!--'))continue;
  if(inWxs){if(token.startsWith('</wxs'))inWxs=false;continue;}
  if(token.startsWith('</')){stack.pop();continue;}
  const tag=/^<([\w-]+)/.exec(token)[1],attrs={};
  for(const m of token.slice(tag.length+1).replace(/\/?\s*>$/,'').matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g))attrs[m[1]]=m[2]??m[3]??'';
  const condition=attrs['wx:if']||attrs['wx:elif']||('wx:else'in attrs?'else branch':''),conditions=[...stack.flatMap(x=>x.condition?[x.condition]:[]),...(condition?[condition]:[])];
  const events=Object.entries(attrs).flatMap(([key,handler])=>{const m=/^(?:capture-)?(?:bind|catch):?(.+)$/.exec(key);return m?[{attribute:key,event:m[1],handler,declared:controller.declared.includes(handler),inherited:!controller.declared.includes(handler)&&controller.spreads.length>0,userTriggered:userEvent.test(m[1])||!passiveEvent.test(m[1])}]:[];});
  const interactive=native.has(tag)||events.some(v=>v.userTriggered)||attrs['aria-role']==='button';
  if(interactive||events.length){
   const line=source.slice(0,match.index).split('\n').length;
   records.push({id:path+':'+line+':'+(++count),path,line,tag,area:family(path,conditions),interactive,conditions,repeat:attrs['wx:for']||stack.findLast(x=>x.repeat)?.repeat||null,events,dataset:Object.fromEntries(Object.entries(attrs).filter(([k])=>k.startsWith('data-'))),label:attrs['aria-label']||attrs.placeholder||source.slice(match.index+token.length).split('<')[0].trim().slice(0,100),className:attrs.class||'',disabled:attrs.disabled||null,platformAction:attrs['open-type']||null,nativeProperties:Object.fromEntries(Object.entries(attrs).filter(([k])=>['direction','scroll-x','scroll-y','min','max','scale','controls','autoplay','disable-scroll','touch-action'].includes(k))),status:'inventoried; execution not certified'});
  }
  if(tag==='include'||tag==='import'){const value=attrs.src;if(value)children.push({tag,path:posix.normalize(posix.join(posix.dirname(path),value)).replace(/\.wxml$/,'')});}
  if(tag==='wxs'&&!token.endsWith('/>'))inWxs=true;
  else if(!token.endsWith('/>'))stack.push({tag,condition,repeat:attrs['wx:for']});
 }
 files.push({path,sourceSHA256:createHash('sha256').update(source).digest('hex'),component:config.component===true,controller,children,controls:count});edges.set(path,children.map(v=>v.path));
}
const tabRoutes=new Set(app.tabBar?.custom?app.tabBar.list.map(v=>v.pagePath):[]);for(const route of tabRoutes)edges.set(route,[...(edges.get(route)||[]),'custom-tab-bar/index']);
const owners=new Map();for(const route of routes){const seen=new Set();function visit(path){if(seen.has(path))return;seen.add(path);const set=owners.get(path)||new Set();set.add(route);owners.set(path,set);for(const child of edges.get(path)||[])visit(child);}visit(route);}
for(const record of records)record.hostRoutes=[...(owners.get(record.path)||[])];
const summary={registeredRoutes:routes.length,templates:files.length,interactiveControls:records.filter(r=>r.interactive).length,asyncOnlyNodes:records.filter(r=>!r.interactive).length,eventBindings:records.reduce((n,r)=>n+r.events.length,0),areas:Object.fromEntries([...new Set(records.map(r=>r.area))].sort().map(area=>[area,{controls:records.filter(r=>r.area===area&&r.interactive).length,files:new Set(records.filter(r=>r.area===area).map(r=>r.path)).size}]))};
mkdirSync(dirname(out),{recursive:true});const serialized=JSON.stringify({scope:'Source inventory of native controls, bindings, conditional branches and component ownership. A listed binding or test name is not evidence of execution; each area needs action traces, fault/stress cases, media decoding and measured performance.',summary,routes:routes.map(path=>({path,template:existsSync(resolve(appRoot,path+'.wxml'))})),files,controls:records},null,2)+'\n';writeFileSync(out,out.endsWith('.gz')?gzipSync(serialized,{level:9}):serialized);console.log(JSON.stringify(summary));
