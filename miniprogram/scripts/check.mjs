import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertRuntimeSyntax} from './runtime-syntax.mjs';
import {assertWxmlSyntax} from './wxml-syntax.mjs';
import {assertNativeWxss} from './native-wxss.mjs';
import {checkPackageBoundaries} from './package-boundaries.mjs';
import {verifyJournalFontAssets} from './journal-font-assets.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const json=path=>JSON.parse(readFileSync(resolve(root,path),'utf8'));
const assert=(condition,message)=>{if(!condition)throw new Error(message);};
verifyJournalFontAssets(root);
const app=json('miniprogram/app.json'),template=json('project.config.template.json');
assert(template.miniprogramRoot==='miniprogram/','One canonical miniprogram root is required.');
assert(template.appid==='touristappid','The tracked template must not contain another project AppID.');
assert(template.setting.useCompilerPlugins.includes('typescript'),'DevTools TypeScript compilation is required.');
assert(app.pages.length===5&&app.tabBar.custom,'Expected the five-tab native shell.');
assert(new Set(app.pages).size===5,'Duplicate page routes.');
assert(app.tabBar.list.length===5,'Expected five declared tab routes.');
for(const entry of app.tabBar.list){
  assert(app.pages.includes(entry.pagePath),'Tab route is not a page: '+entry.pagePath);
  for(const key of ['iconPath','selectedIconPath'])assert(existsSync(resolve(root,'miniprogram',entry[key])),'Missing tab asset: '+entry[key]);
}
for(const path of files(resolve(root,'miniprogram')).filter(path=>path.endsWith('.ts')))assert(!/wx\s*\.\s*(?:showModal|showActionSheet)\s*\(/.test(readFileSync(path,'utf8')),'Use the shared themed app dialog: '+relative(root,path));
const runtimeRoot=resolve(root,'miniprogram');
checkPackageBoundaries(files(runtimeRoot).map(path=>relative(runtimeRoot,path).replace(/\\/g,'/')),path=>readFileSync(resolve(runtimeRoot,path),'utf8'),(app.subpackages||app.subPackages||[]).map(group=>group.root));
const subpages=(app.subpackages||app.subPackages||[]).flatMap(group=>group.pages.map(page=>group.root+'/'+page));
const templates=files(resolve(root,'miniprogram')).filter(path=>path.endsWith('.wxml')).map(path=>relative(resolve(root,'miniprogram'),path).replace(/\\/g,'/').slice(0,-5));
for(const route of new Set([...app.pages,...subpages,...templates])){
  const base=resolve(root,'miniprogram',route);
  for(const ext of ['ts','json','wxml','wxss'])assert(existsSync(base+'.'+ext),'Missing '+route+'.'+ext);
  JSON.parse(readFileSync(base+'.json','utf8'));
  let source=readFileSync(base+'.ts','utf8');const markup=readFileSync(base+'.wxml','utf8');
  // Inspect actual imported method objects spread into the registered Page definition.
  const spreadImports=[...source.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/gm)];
  for(const match of spreadImports){const names=match[1].split(',').map(s=>s.trim());if(names.some(name=>/^[A-Za-z_$][\w$]*$/.test(name)&&(new RegExp('\\.\\.\\.'+name+'\\s*[,}]').test(source)||new RegExp('Page\\(\\s*'+name+'\\s*\\)').test(source))))source+='\n'+readFileSync(resolve(dirname(base),match[2]+'.ts'),'utf8');}
  assertWxmlSyntax(markup,route+'.wxml');
  const handlers=[...markup.matchAll(/\b(?:bind|catch)(?::)?[\w-]+="([A-Za-z_$][\w$]*)"/g)].map(m=>m[1]);
  for(const name of handlers)assert(new RegExp('\\b'+name+'\\s*\\(').test(source),'Missing handler '+name+' in '+route);
  for(const [,asset] of markup.matchAll(/src="(\/assets\/[^"{}]+)"/g))assert(existsSync(resolve(root,'miniprogram','.'+asset)),'Missing image: '+asset);
}
const componentStyles=new Set(files(resolve(root,'miniprogram')).filter(path=>path.endsWith('.json')&&JSON.parse(readFileSync(path,'utf8')).component===true).map(path=>path.slice(0,-5)+'.wxss'));
const checkedStyles=new Set();
function checkComponentStyle(path){
  if(checkedStyles.has(path))return;checkedStyles.add(path);const source=readFileSync(path,'utf8');assertNativeWxss(source,path);
  for(const [,imported]of source.matchAll(/@import\s+["']([^"']+)["']/g))checkComponentStyle(resolve(imported.startsWith('/')?resolve(root,'miniprogram'):dirname(path),imported.replace(/^\//,'')));
}
for(const path of componentStyles)checkComponentStyle(path);
function files(path){return readdirSync(path).flatMap(name=>{const full=join(path,name);return statSync(full).isDirectory()?files(full):[full];});}
for(const path of files(resolve(root,'miniprogram'))){
  if(!path.endsWith('.ts'))continue;
  const source=readFileSync(path,'utf8');
  assertRuntimeSyntax(source,path);
  if(/wx\.cloud\.(?:init|callFunction|database)/.test(source)){
    assert(relative(resolve(root,'miniprogram'),path).replace(/\\/g,'/')==='field/services/cloud-vault.ts'&&source.includes('if(!cloudVaultReady())'),
      'Cloud calls must stay inside the explicitly configured private-vault transport: '+path);
  }
  assert(!/wx[0-9a-f]{16}/.test(source),'Unrelated project AppID in runtime source.');
  assert(!/cloud1-[0-9a-z]+/.test(source)||relative(resolve(root,'miniprogram'),path).replace(/\\/g,'/')==='field/services/cloud-vault-config.ts',
    'Cloud environment IDs belong only in the reviewed private-vault configuration.');
}
if(existsSync(resolve(root,'project.config.json'))){
  const local=json('project.config.json');assert(local.miniprogramRoot==='miniprogram/','Local config points at a different root.');
  assert(existsSync(resolve(root,local.miniprogramRoot,'app.json')),'Local config cannot resolve app.json.');
}
process.stdout.write('PASS: routes, config, assets, handlers, strict WXML attributes/expressions/tag balance native component class selectors, package resources and service boundaries. DevTools compilation still required.\n');
