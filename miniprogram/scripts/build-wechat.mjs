// Build a separate DevTools project payload. Source assets stay intact for
// development, offline tests, artwork attribution and future builds.
import {createHash} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {minify} from 'terser';
import {compileTemplates} from './compile-templates.mjs';
import {prepareBundledArt} from './bundled-art.mjs';
import {createRequire} from 'node:module';
import {Script} from 'node:vm';

const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const src=join(project,'miniprogram');
const dest=resolve(process.argv[2]||join(project,'.test-output','wechat-'+Date.now()));
if(existsSync(dest)||dest.startsWith(src+sep))throw Error('Choose a new empty output location outside the app.');
const app=join(dest,'miniprogram'), compiled=join(dest,'compiled');
const files=root=>readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
  .map(e=>relative(root,join(e.parentPath,e.name)).split(sep).join('/')).sort();
const media=/\.(png|jpe?g|gif|webp|bmp|svg|mp3|aac|wav|m4a|ogg|flac|mp4)$/i;
const local=/^(?:assets\/(?:icons\/|brand\/|companion\/warbler\.png$|samples\/field-)|journal\/assets\/papers\/|travel\/assets\/count-frames\.png$)/;
prepareBundledArt(project);
const all=files(src);
const hosted=all.filter(f=>media.test(f)&&!local.test(f));
const hash=createHash('sha256');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const name of hosted){
  if(!/^(?:[a-z-]+\/)?assets\/[a-z0-9_./-]+\.(jpg|png)$/.test(name))throw Error('Review new asset: '+name);
  hash.update(name+'\0'+digest(readFileSync(join(src,name))));
}
const version='ui-'+hash.digest('hex').slice(0,16);
const base='https://api.auroraliu.cn:8080/journal-assets/v1/'+version;
const art=join(dest,'public',version);
const copy=(source,target)=>{mkdirSync(dirname(target),{recursive:true});copyFileSync(source,target);};
for(const name of hosted)copy(join(src,name),join(art,name));
// A directory prefix is safe to rewrite only if all of its images moved.
const folders=new Set(hosted.map(f=>f.slice(0,f.lastIndexOf('/')+1))
  .filter(dir=>!all.some(f=>f.startsWith(dir)&&media.test(f)&&!hosted.includes(f))));
function rewrite(text) {
  // Only literal resource paths. Resolve dynamic frames and decoration
  // filenames at their directory prefix, leaving document IDs untouched.
  return text.replace(/(['"`])\/((?:calendar-art\/|field\/|journal\/|personal\/|travel\/)?assets\/[a-zA-Z0-9_.\/-]*)/g,(match,quote,name)=>{
    if(!hosted.includes(name)&&!folders.has(name)&&!hosted.some(f=>name.endsWith('-')&&f.startsWith(name)))return match;
    if(/^(?:[a-z-]+\/)?assets\/$/.test(name))return match;
    return quote+base+'/'+name;
  });
}
execFileSync(process.execPath,[join(project,'node_modules/typescript/bin/tsc'),'--noEmit','false','--module','Node16',
  '--moduleResolution','Node16','--outDir',compiled,'--rootDir',src],{cwd:project,stdio:'inherit'});
for(const name of all) {
  if(hosted.includes(name)||name.endsWith('.d.ts'))continue;
  const target=join(app,name.replace(/\.ts$/,'.js'));
  mkdirSync(dirname(target),{recursive:true});
  if(name.endsWith('.ts')){
    const js=readFileSync(join(compiled,name.replace(/\.ts$/,'.js')),'utf8');
    const result=await minify(rewrite(js),{ecma:2018,compress:{passes:1},mangle:true,format:{comments:'some'}});
    if(!result.code)throw Error('Empty module: '+name);
    writeFileSync(target,result.code);
  }else if(/\.(wxml|wxss|wxs)$/.test(name)){
    writeFileSync(target,rewrite(readFileSync(join(src,name),'utf8')));
  }else copy(join(src,name),target);
}
const packages=new Set(JSON.parse(readFileSync(join(app,'app.json'))).subpackages.map(p=>p.root));
const bytes={};
let bundledMedia=0;
for(const name of files(app)){
  const root=name.split('/')[0],bucket=packages.has(root)?root:'main';
  const data=readFileSync(join(app,name));
  bytes[bucket]=(bytes[bucket]||0)+data.length;
  if(media.test(name))bundledMedia+=data.length;
  if(/\.(js|wxml|wxss|wxs)$/.test(name)){
    const text=data.toString();
    if(name.endsWith('.js'))new Script(text,{filename:name});
    if(rewrite(text)!==text)throw Error('Unresolved asset in '+name);
  }
}
// Check dynamically constructed URLs against the actual minified program.
const require=createRequire(join(app,'app.js'));
function checkHosted(url){
  if(!url.startsWith(base+'/')||!hosted.includes(url.slice(base.length+1)))
    throw Error('Missing release artwork: '+url);
}
const {profilePortraits,portraitPath,profileFrames}=require('./services/profile-portraits.js');
for(const {id} of profilePortraits)checkHosted(portraitPath(id));
for(const {id} of profileFrames)checkHosted(base+'/assets/frames/'+id+'.png');
const {profileAvatar}=require('./services/profile-initials.js');
checkHosted(profileAvatar('/assets/avatars/owl.png','').path);
const {journalDecorations,ornamentSource}=require('./services/journal-appearance.js');
for(const {id} of journalDecorations)checkHosted(ornamentSource(id));
const {papers,paperSource}=require('./services/journal-paper.js');
for(const {id} of papers)if(id!=='plain')checkHosted(paperSource(id));
const manifest={version,base,hosted:hosted.length,bytes,bundledMedia,templates:compileTemplates(app)};
console.log(JSON.stringify(manifest));
writeFileSync(join(dest,'report.json'),JSON.stringify(manifest,null,2)+'\n');
if(bundledMedia>200*1024||bytes.main>1.5*1024*1024||Object.values(bytes).some(n=>n>2*1024*1024))
  throw Error('WeChat size budget exceeded');
