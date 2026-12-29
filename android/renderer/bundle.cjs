// Compile the shared pure TypeScript. Android owns its own file access and storage.
const fs=require('node:fs'), {join}=require('node:path'), {createHash}=require('node:crypto')
const [mp,out]=process.argv.slice(2), dir=join(out,'../shared'), src=join(mp,'miniprogram')
const read=p=>fs.readFileSync(p,'utf8'), put=(p,v)=>fs.writeFileSync(join(dir,p+'.ts'),v)
const sha=b=>createHash('sha256').update(b).digest('hex')
// The application scripts are loaded as-is, independently from the two TS bundles.
// Catch modern syntax before shipping a blank screen on Android 9's original WebView.
const esbuild=require('esbuild')
const web=join(__dirname,'../web')
for(const name of fs.readdirSync(web).filter(n=>n.endsWith('.js'))){
  const input=read(join(web,name))
  const emit=target=>esbuild.transformSync(input,{sourcefile:name,target,charset:'utf8',legalComments:'none'}).code
  const base=emit('esnext'), android=emit('chrome66')
  if(base!==android){
    const lines=android.split('\n')
    const i=base.split('\n').findIndex((s,n)=>s!==lines[n])
    throw Error(name+' needs syntax lowering for WebView 66 near '+base.split('\n')[i].slice(0,120))
  }
}
fs.mkdirSync(dir,{recursive:true})
const units='ai model appearance paper photo resize text background media-model metadata book ink playback font-catalog render thumbnail'.split(' ').map(x=>'journal-'+x).concat(['crop','numbers','paper-gesture','journal-workspace'])
function cut(s,begin,end){
  let a=s.indexOf(begin),b=end?s.indexOf(end,a):s.length
  if(a<0||b<a)throw Error('Shared module changed near '+begin)
  return s.slice(0,a)+s.slice(b)
}
for(const id of units){
  let s=read(join(src,'services',id+'.ts'))
  if(id==='journal-model')s=cut(s,'export function readJournals','export function journalFingerprint').replace(/^import .*from '\.\/(journal-recovery|protected-local-data)';/gm,'')
  if(id==='journal-photo')s=cut(s,'export function journalSelection').replace(/^import .*from '\.\/color';/gm,'')
  if(id==='journal-metadata')s=cut(s.slice(s.indexOf('export interface JournalPhotoMetadata')),'export function journalPhotoMetadata')
  if(id==='journal-render'){
    // Canvas uses Android WebView font faces instead of mini-program vector outlines.
    s=cut(s,'  const outlines=','  const ctx=')
      .replace('import {loadCanvasImage}', 'import {loadCanvasImage,warmJournal}')
      .replace(/^import .*from '\.\/journal-(glyphs|art)';/gm,'')
      .replace(/^  if\(.*await prepareOrnaments\(\);/m,
       "  warmJournal(canvas,d); const paint=null, fontJob=prepareJournalFonts(d), fontsReady=await fontJob;")
  }
  put(id,s)
}
// Compile the mini-program's validation and application rules, without its wx transport.
const editors=['assistant-goals','assistant-context','assistant-plan','assistant-layouts']
for(const id of editors)put(id,read(join(src,'journal/services',id+'.ts')).replaceAll('../../services/','./'))
put('post-writing',read(join(src,'services/post-writing.ts')))
put('writing',read(join(src,'journal/services/journal-writing.ts')).replace(/\.\.\/\.\.\/services\//g,'./'))
put('erase-part',read(join(src,'journal/services/erase-part.ts')).replace('../../services/journal-ink','./journal-ink'))
put('map-model','export const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));')
put('presets',read(join(src,'journal/services/journal-presets-data.ts')))
for(const f of ['journal-fonts','canvas'])put(f,read(join(__dirname,f+'.js')))
// Reuse the portable projection without importing any wx filesystem APIs.
const ro=read(join(src,'journal/services/read-only-file.ts'))
const projection=ro.slice(ro.indexOf('function clean(source:'),ro.indexOf('function inspect(path:'))
if(!projection.includes('journalContent(source)'))throw Error('Read-only journal projection moved')
put('portable',`import {journalContent,validJournal} from './journal-model'
import {journalPages} from './journal-book'
import {journalFonts,journalDecorations} from './journal-appearance'
import {mediaElement,cleanJournalClip} from './journal-media-model'
export `+projection.replace('function clean(', 'function portableJournal('))
put('index',units.concat(editors,['post-writing','writing','portable','canvas' ,'presets','erase-part']).map(x=>"export * from './"+x+"'").join('\n'))
require('esbuild').buildSync({entryPoints:[join(dir,'index.ts')],bundle:true,globalName:'PaperKit',target:'chrome66',platform:'browser',outfile:join(out,'paper.js')})
// Bundle the same projection, selection and evidence rules as the field map.
// Keep WeChat page controllers, session management and storage out of the APK.
// The shelf also imports WeChat storage. Only its last, pure projection is shared.
const externalProjection=read(join(src,'field/services/guide-shelf.ts')).split('export function externalExplore(')
if(externalProjection.length!==2)throw Error('Missing external sightings externalProjection')
put('external-explore','export function externalExplore('+externalProjection[1])
const sharedMap=[
  ['travel/services/sheet-snap','SheetSnap'],
  ['travel/services/occurrence-map','occurrenceAreas,occurrenceDates'],
  ['travel/services/occurrence-density','occurrenceDensity'],
  ['travel/services/finder-comparison','comparePublicAreas'],
  ['travel/services/finder-evidence','finderUrl,finderDate,finderDates,finderPoint'],
  ['travel/services/finder-evidence-view','finderAnswer,finderKnowledge'],
  ['travel/services/finder-areas','finderAreas,finderDistance'],
  ['travel/services/trip-advice','adviceHeading,adviceSections,adviceParagraphs'],
  ['travel/services/trip-plan','presentTrip'],
  ['travel/services/nearby-watch','nearbyEvidence,departureScene'],
  ['field/services/library-motion','activeAtlasOrder,libraryJelly,sampleLibraryJelly,LIBRARY_JELLY_MS,atlasRailScroll'],
  ['field/services/recorded-atlas','atlasView,orderName,familyName']
]
put('recorded-atlas',read(join(src,'field/services/recorded-atlas.ts'))
 .replace("import {picture} from '../../services/field-guide';", "const picture=(id:string)=>'api/api/v1/species/'+encodeURIComponent(id)+'/photo';"))
const field="export {externalExplore} from "+JSON.stringify(require('node:path').resolve(dir,'external-explore.ts'))+"\n"+sharedMap.map(([file,names])=>'export {'+names+'} from '+JSON.stringify(file==='field/services/recorded-atlas'?require('node:path').resolve(dir,'recorded-atlas.ts'):'./'+file)).join('\n')
require('esbuild').buildSync({stdin:{contents:field,loader:'ts',resolveDir:src},bundle:true,
  globalName:'FieldKit',target:'chrome66',platform:'browser',outfile:join(out,'field-kit.js')})
for(const kind of ['textures','decorations']){
  let base=join(src,'journal/assets',kind)
  for(const f of fs.readdirSync(base))if(f.endsWith('.png'))fs.copyFileSync(join(base,f),join(out,'art-'+f))
}
const art=join(mp,'design/bundled-art')
// The full repository also contains lower-resolution thumb-* previews.
const presets=read(join(dir,'presets.ts'))
const masters=new Set([...presets.matchAll(/"file"\s*:\s*"([a-z0-9-]+-(?:portrait|square|landscape)\.jpg)"/g)].map(hit=>hit[1]))
if(masters.size!==30)throw Error('Unexpected paper inventory')
for(const name of masters)
  fs.writeFileSync(join(out,'art-'+name),Buffer.from(read(join(art,name+'.b64')),'base64'))
for(const asset of ['cloud-scroll-left','cloud-scroll-right','sharing-whisper'])
  fs.copyFileSync(join(src,'assets',asset+'.png'),join(out,asset+'.png'))
let notices=[]
for(const pack of ['typography','typography-brush','typography-hand','typography-running','typography-cursive']){
  const root=join(mp,'design/journal-fonts',pack), base=join(root,'assets')
  const manifest=JSON.parse(read(join(base,'manifest.json')))
  for(const font of manifest.parts){
    const blob=fs.readFileSync(join(base,font.asset))
    if(sha(blob)!==font.sha256)throw Error(font.asset)
    const bytes=require('node:zlib').brotliDecompressSync(blob)
    if(sha(bytes)!==font.decodedSha256)throw Error(font.family)
    fs.writeFileSync(join(out,'font-'+font.family.toLowerCase()+'.ttf'),bytes)
  }
  const license=fs.readdirSync(base).find(f=>f.endsWith('.txt'))
  notices.push(manifest.family+'\n'+manifest.source+'\n'+read(license?join(base,license):join(root,'OFL.txt')))
}
fs.writeFileSync(join(out,'font-notices.txt'),notices.join('\n\n'))
