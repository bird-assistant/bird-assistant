import {projectionStyles} from './projection-style-scope.mjs';
import {delivery098Kinds,delivery098Fixture} from './delivery-0498-fixtures.mjs';
import {delivery097Kinds,delivery097Fixture,journalGesture097Kinds} from './delivery-0497-fixtures.mjs';
import {delivery096Kinds,delivery096Fixture} from './delivery-0496-fixtures.mjs';
import {delivery095Kinds,delivery095Fixture} from './delivery-0495-fixtures.mjs';
import {delivery094Kinds,delivery094Fixture} from './delivery-0494-fixtures.mjs';
import {delivery093Kinds,delivery093Fixture} from './delivery-0493-fixtures.mjs';
import {delivery092Kinds,delivery092Fixture} from './delivery-0492-fixtures.mjs';
import {delivery091Kinds,delivery091Fixture} from './delivery-0491-fixtures.mjs';
import {delivery090Kinds,delivery090Fixture} from './delivery-0490-fixtures.mjs';
import {delivery089Kinds,delivery089Fixture} from './delivery-0489-fixtures.mjs';
import {delivery088Kinds,delivery088Fixture} from './delivery-0488-fixtures.mjs';
import {delivery087Kinds,delivery087Fixture} from './delivery-0487-fixtures.mjs';
import {delivery086Kinds,delivery086Fixture} from './delivery-0486-fixtures.mjs';
import {delivery085Kinds,delivery085Fixture} from './delivery-0485-fixtures.mjs';
import {delivery084Kinds,delivery084Fixture} from './delivery-0484-fixtures.mjs';
import {delivery083Kinds,delivery083Fixture} from './delivery-0483-fixtures.mjs';
import {delivery082Kinds,delivery082Fixture} from './delivery-0482-fixtures.mjs';
import {delivery081Kinds,delivery081Fixture} from './delivery-0481-fixtures.mjs';
import {delivery080Kinds,delivery080Fixture} from './delivery-0480-fixtures.mjs';
import {delivery079Kinds,delivery079Fixture} from './delivery-0479-fixtures.mjs';
import {delivery078Kinds,delivery078Fixture} from './delivery-0478-fixtures.mjs';
import {delivery077Kinds,delivery077Fixture} from './delivery-0477-fixtures.mjs';
import {delivery076Kinds,delivery076Fixture} from './delivery-0476-fixtures.mjs';
import {delivery075Kinds,delivery075Fixture} from './delivery-0475-fixtures.mjs';
import {delivery074Kinds,delivery074Fixture} from './delivery-0474-fixtures.mjs';
import {delivery073Kinds,delivery073Fixture} from './delivery-0473-fixtures.mjs';
import {delivery072Kinds,delivery072Fixture} from './delivery-0472-fixtures.mjs';
import {delivery071Kinds,delivery071Fixture} from './delivery-0471-fixtures.mjs';
import {delivery070Kinds,delivery070Fixture} from './delivery-0470-fixtures.mjs';
import {delivery069Kinds,delivery069Fixture} from './delivery-0469-fixtures.mjs';
import {delivery068Kinds,delivery068Fixture} from './delivery-0468-fixtures.mjs';
import {delivery067Kinds,delivery067Fixture} from './delivery-0467-fixtures.mjs';
import {delivery066Kinds,delivery066Fixture} from './delivery-0466-fixtures.mjs';
import {delivery065Kinds,delivery065Fixture} from './delivery-0465-fixtures.mjs';
import {delivery064Kinds,delivery064Fixture} from './delivery-0464-fixtures.mjs';
import {delivery063Kinds,delivery063Fixture} from './delivery-0463-fixtures.mjs';
// Local source projection for layout review. This does not emulate native WeChat components.
// Run npm test first. Output contains original sample illustrations, never chat screenshots.
import {identificationKinds,identificationFixture} from './identification-0457-fixtures.mjs';
import {notesKinds as priorNotesKinds,notesFixture as priorNotesFixture} from './notes-companion-0459-fixtures.mjs';
import {notesKinds as currentNotesKinds,notesFixture as currentNotesFixture} from './notes-workspace-0460-fixtures.mjs';
import {floatingKinds,floatingFixture} from './floating-note-0458-fixtures.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {assertWxmlSyntax} from './wxml-syntax.mjs';
import {verifyJournalFontAssets} from './journal-font-assets.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const finderBadgeImages=process.env.BIRD_FINDER_BADGES?JSON.parse(readFileSync(process.env.BIRD_FINDER_BADGES,'utf8')):null;
const refPrefix=process.env.BIRD_LAYOUT_REF?execFileSync('git',['rev-parse','--show-prefix'],{cwd:root,encoding:'utf8'}).trim()+'miniprogram/':'';
const model=(()=>{if(!process.env.BIRD_LAYOUT_REF)return require(resolve(root,'.test-build/travel/services/map-presentation.js'));const source=execFileSync('git',['show',process.env.BIRD_LAYOUT_REF+':'+refPrefix+'travel/services/map-presentation.ts'],{cwd:resolve(root,'..'),encoding:'utf8'}),ts=require('typescript'),exports={};new Function('exports','require',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports,createRequire(resolve(root,'.test-build/travel/services/map-presentation.js')));return exports;})();
const guide=require(resolve(root,'.test-build/services/field-guide.js'));
const forum=require(resolve(root,'.test-build/services/forum.js'));
const zoom=require(resolve(root,'.test-build/services/camera-zoom.js'));
const paperGesture=require(resolve(root,'.test-build/services/paper-gesture.js'));
const details=require(resolve(root,'.test-build/services/photo-details.js'));
const metadata=require(resolve(root,'.test-build/services/photo-info.js'));
const definitionCache=new Map();
const sourceApp=JSON.parse(readFileSync(resolve(root,'miniprogram/app.json'),'utf8')),declaredSourceRoutes=new Set([...sourceApp.pages,...sourceApp.subpackages.flatMap(p=>p.pages.map(v=>p.root+'/'+v))]);
function defaults(path,component=false){if(!definitionCache.has(path)){let definition;global[component?'Component':'Page']=v=>definition=v;const file=resolve(root,'.test-build',path+'.js');delete require.cache[require.resolve(file)];require(file);definitionCache.set(path,definition);}const data=structuredClone(definitionCache.get(path).data);if('uiTheme' in data)Object.assign(data,projectedTheme());return data;}
// Execute the real fit methods so a fixture cannot quietly use a different photo size.
function fittedPhoto(path,width,height=0,ratio=.75,cap=340){
 const component=path.startsWith('components/')||path.startsWith('travel/components/'),data=defaults(path,component),definition=definitionCache.get(path);
 const host={data:{...data,mapDetail:true,paneWidth:width,paneHeight:height,compact:false,photoMaxHeight:cap,_width:width,_iw:ratio*1000,_ih:1000},_photoSize:{width:ratio*1000,height:1000},setData(values){Object.assign(this.data,values);}};
 const previous=global.wx;global.wx={...previous,getWindowInfo:()=>({windowWidth:width})};
 try{(component?definition.methods[path==='components/guide-card/index'?'fitPhoto':'fit']:definition.fitRecordPhoto).call(host);}finally{global.wx=previous;}
 return {photoWidth:host.data.photoWidth,photoHeight:host.data.photoHeight};
}
global.wx={canIUse:()=>false,getStorageSync:()=>process.env.BIRD_LAYOUT_THEME||'system',getAppBaseInfo:()=>({theme:process.env.BIRD_LAYOUT_SYSTEM_THEME||'light'})};
if(process.env.BIRD_LAYOUT_FONTS_READY==='1')require(resolve(root,'.test-build/services/journal-fonts.js')).journalFontReady=()=>true;
let projectedThemeModule;
const projectedTheme=()=>{
 if(!projectedThemeModule){
  if(!process.env.BIRD_LAYOUT_REF)projectedThemeModule=require(resolve(root,'.test-build/services/theme.js'));
  else{const source=execFileSync('git',['show',process.env.BIRD_LAYOUT_REF+':'+refPrefix+'services/theme.ts'],{cwd:root,encoding:'utf8'}),ts=require('typescript');projectedThemeModule={};new Function('exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(projectedThemeModule);}
 }
 return projectedThemeModule.themeData();
};
const camera=defaults('pages/identify/index'),feed=defaults('pages/community/index'),profile=defaults('pages/profile/index'),trip=defaults('travel/trip/index'),journal=defaults('journal/editor/index');
const initials=require(resolve(root,'.test-build/services/profile-initials.js'));
const advice=require(resolve(root,'.test-build/travel/services/trip-advice.js'));
const captureReplay=process.env.BIRD_CAPTURE_REPLAY?JSON.parse(readFileSync(process.env.BIRD_CAPTURE_REPLAY,'utf8')):null;
const actionReplay=process.env.BIRD_ACTION_REPLAY?JSON.parse(readFileSync(process.env.BIRD_ACTION_REPLAY,'utf8')):null;
const replayStates=process.env.BIRD_REPLAY_STATES?JSON.parse(readFileSync(process.env.BIRD_REPLAY_STATES,'utf8')):null;
const delivery0498=process.argv.includes('--delivery-0498');
const delivery0497=process.argv.includes('--delivery-0497')||delivery0498;
const delivery0496=process.argv.includes('--delivery-0496')||delivery0497;
const delivery0495=process.argv.includes('--delivery-0495')||delivery0496;
const delivery0494=process.argv.includes('--delivery-0494')||delivery0495;
const delivery0493=process.argv.includes('--delivery-0493')||delivery0494;
const delivery0492=process.argv.includes('--delivery-0492')||delivery0493;
const delivery0491=process.argv.includes('--delivery-0491')||delivery0492;
const delivery0490=process.argv.includes('--delivery-0490')||delivery0491;
const delivery0489=process.argv.includes('--delivery-0489')||delivery0490;
const delivery0488=process.argv.includes('--delivery-0488')||delivery0489;
const delivery0487=process.argv.includes('--delivery-0487')||delivery0488;
const delivery0486=process.argv.includes('--delivery-0486')||delivery0487;
const delivery0485=process.argv.includes('--delivery-0485')||delivery0486;
const delivery0484=process.argv.includes('--delivery-0484')||delivery0485;
const delivery0483=process.argv.includes('--delivery-0483')||delivery0484;
const delivery0482=process.argv.includes('--delivery-0482')||delivery0483;
const delivery0481=process.argv.includes('--delivery-0481')||delivery0482;
const delivery0480=process.argv.includes('--delivery-0480')||delivery0481;
const delivery0479=process.argv.includes('--delivery-0479')||delivery0480;
const delivery0478=process.argv.includes('--delivery-0478')||delivery0479;
const delivery0477=process.argv.includes('--delivery-0477')||delivery0478;
const delivery0476=process.argv.includes('--delivery-0476')||delivery0477;
const delivery0475=process.argv.includes('--delivery-0475')||delivery0476;
const delivery0474=process.argv.includes('--delivery-0474')||delivery0475;
const delivery0473=process.argv.includes('--delivery-0473')||delivery0474;
const delivery0472=process.argv.includes('--delivery-0472')||delivery0473;
const delivery0471=process.argv.includes('--delivery-0471')||delivery0472;
const delivery0470=process.argv.includes('--delivery-0470')||delivery0471;
const delivery0469=process.argv.includes('--delivery-0469')||delivery0470;
const delivery0468=process.argv.includes('--delivery-0468')||delivery0469;
const delivery0467=process.argv.includes('--delivery-0467')||delivery0468;
const delivery0466=process.argv.includes('--delivery-0466')||delivery0467;
const delivery0465=process.argv.includes('--delivery-0465')||delivery0466;
const delivery0464=process.argv.includes('--delivery-0464')||delivery0465;
const delivery0463=process.argv.includes('--delivery-0463')||delivery0464;
const delivery0462=process.argv.includes('--delivery-0462')||delivery0463;
const followup0461=process.argv.includes('--followup-0461')||delivery0462;
const identification0457=process.argv.includes('--identification-0457')||followup0461;
const notes0460=process.argv.includes('--notes-0460')||followup0461;
const notes0459=process.argv.includes('--notes-0459')||notes0460;
const notesKinds=notes0460?currentNotesKinds:priorNotesKinds,notesFixture=notes0460?currentNotesFixture:priorNotesFixture;
const floating0458=process.argv.includes('--floating-note-0458');
const finder0455=process.argv.includes('--finder-0455');
const hotfix0453=process.argv.includes('--hotfix-0453');
const followup0452=process.argv.includes('--followup-0452')||hotfix0453||finder0455||delivery0462;
const repairReview=process.argv.includes('--repair-review')||followup0452||followup0461;
const journalReview=process.argv.includes('--journal-review'),studioReview=process.argv.includes('--studio-review'),personalReview=process.argv.includes('--personal-review')||followup0461;
const journalWorkspace=require(resolve(root,'.test-build/services/journal-workspace.js'));
const mapDestinations=process.argv.includes('--map-destinations');
const mapReview=process.argv.includes('--map-review')||mapDestinations,visualReview=process.argv.includes('--visual-review')||identification0457||floating0458||notes0459,captureReview=process.argv.includes('--capture-review'),engineering=process.argv.includes('--engineering-review'),cacheFix=process.argv.includes('--cache-fix'),followup=process.argv.includes('--followup')||process.argv.includes('--workbench')||visualReview||mapReview||cacheFix||engineering||captureReview||journalReview||studioReview||personalReview||repairReview,workbench=process.argv.includes('--workbench');
const out=resolve(process.env.BIRD_LAYOUT_OUT||resolve(root,'..','..','layout-0415'));mkdirSync(out,{recursive:true});
const sources=new Map(),styleCache=new Map();const read=path=>{if(!sources.has(path))sources.set(path,process.env.BIRD_LAYOUT_REF?execFileSync('git',['show',process.env.BIRD_LAYOUT_REF+':'+refPrefix+path],{cwd:resolve(root,'..'),encoding:'utf8'}):readFileSync(resolve(root,'miniprogram',path),'utf8'));return sources.get(path);};
function readStyles(path){const authoring=resolve(root,'styles/authoring',path);return (process.env.BIRD_LAYOUT_STYLE_AUTHORING==='1'&&existsSync(authoring)?readFileSync(authoring,'utf8'):read(path)).replace(/@import\s+["']([^"']+)["']\s*;/g,(_m,child)=>readStyles(relativeStyle(path,child)));}
function relativeStyle(path,child){return resolve(dirname(resolve(root,'miniprogram',path)),child).slice(resolve(root,'miniprogram').length+1);}
// Native custom-component styles are isolated. Keep their generic .photo/.name
// selectors out of the surrounding page in this browser-only projection too.
function componentStyles(path){
 const scope='.projection-'+path.split('/').at(-2);
 // Browser inputs don't apply WX's placeholder-class. Reuse the component's scoped rule.
 if(delivery0489)return projectionStyles(readStyles(path).replace(/\.native-placeholder(?=\s*\{)/g,'[placeholder-class~="native-placeholder"]::placeholder'),scope);
 const css=readStyles(path).replace(/([^{}]+)\{/g,(_m,selectors)=>selectors.trim().startsWith('@')?selectors+'{':selectors.split(',').map(selector=>/^(from|to|[0-9.% ,]+)$/.test(selector.trim())?selector:selector.includes(':host')?selector.replaceAll(':host',scope):scope+' '+selector.trim()).join(',')+'{');
 return css;
}

const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const expr=(value,data)=>{try{return Function('data','with(data){return ('+value+')}')(data);}catch{return undefined;}};
const val=(value,data)=>value.replace(/{{([\s\S]*?)}}/g,(_m,e)=>String(expr(e,data)??''));
function parse(source){
  const root={tag:'block',attrs:{},children:[]},stack=[root];
  for(const match of source.matchAll(/<!--[\s\S]*?-->|<\/?[\w-]+\b(?:[^>"']|"[^"]*"|'[^']*')*>|{{[\s\S]*?}}|[^<{]+|[{}]/g)){
    const token=match[0];if(token.startsWith('<!--'))continue;
    if(token.startsWith('</')){stack.pop();continue;}
    if(!token.startsWith('<')){stack.at(-1).children.push(token);continue;}
    const tag=/^<([\w-]+)/.exec(token)[1],attrs={};
    const tail=token.slice(tag.length+1).replace(/\/?\s*>$/,'');
    for(const m of tail.matchAll(/([\w:-]+)(?:="([^"]*)")?/g))attrs[m[1]]=m[2]??'';
    const node={tag,attrs,children:[]};stack.at(-1).children.push(node);if(!token.endsWith('/>'))stack.push(node);
  }return root;
}
const ast=new Map();function template(path){if(!ast.has(path)){const source=read(path+'.wxml');assertWxmlSyntax(source,path+'.wxml');ast.set(path,parse(source));}return ast.get(path);}
function children(nodes,data,context){let html='',taken=false;
  for(const node of nodes){if(typeof node==='string'){html+=escape(val(node,data));continue;}
    const a=node.attrs;
    if('wx:for'in a){const rows=expr(a['wx:for'].slice(2,-2),data)||[];for(let i=0;i<rows.length;i++)html+=children([{...node,attrs:Object.fromEntries(Object.entries(a).filter(([k])=>k!=='wx:for'))}],{...data,[a['wx:for-item']||'item']:rows[i],[a['wx:for-index']||'index']:i},context);taken=false;continue;}
    if('wx:if'in a){taken=!!expr(a['wx:if'].slice(2,-2),data);if(!taken)continue;}
    else if('wx:elif'in a){if(taken)continue;taken=!!expr(a['wx:elif'].slice(2,-2),data);if(!taken)continue;}
    else if('wx:else'in a){if(taken)continue;taken=true;}
    else taken=false;
    html+=render(node,data,context);
  }return html;
}
function render(node,data,context){
  const a=Object.fromEntries(Object.entries(node.attrs).map(([key,v])=>[key,val(v,data)]));
  // Layout fixtures do not load playable originals; leave the native-control projection on its poster.
  if(node.tag==='video'){a.preload='none';if(process.env.BIRD_LAYOUT_VIDEO){a.src=process.env.BIRD_LAYOUT_VIDEO;a.preload='auto';}}
  if(node.tag==='slider'){return '<wx-slider class="'+String(a.class||'')+'"><input aria-label="'+escape(a['aria-label']||'调整数值')+'" type="range" min="'+(Number(a.min)||0)+'" max="'+(Number(a.max)||100)+'" value="'+(Number(a.value)||0)+'" style="width:100%;height:100%;margin:0;accent-color:'+(a.activeColor||'#39705a')+'"/></wx-slider>';}
  if(node.tag==='swiper-item'&&Number(data.index)!==Number(context.swiperIndex??0))return '';
  if(node.tag==='page-meta'){context.pageStyle=a['page-style']||'';return '';}
  if(a.slot==='refresher'&&!data.refreshing&&!data.pullProgress)return '';
  if(node.tag==='time-sheet'){
    const property=key=>{const raw=node.attrs[key];return /^{{[^{}]*}}$/.test(raw||'')?expr(raw.slice(2,-2),data):raw===''?true:val(raw||'',data);};
    if(!property('open'))return '';const path='components/time-sheet/index',state={...defaults(path,true),open:true,value:property('value'),max:property('max')||'23:59',bottomOffset:Number(property('bottom-offset'))||0};
    Object.assign(state,require(resolve(root,'.test-build/components/time-sheet/index.js')).timeSheetState(state.value,context.viewportHeight,state.bottomOffset,state.max));
    return '<div class="component-host projection-time-sheet">'+children(template(path).children,state,context)+'</div>';
  }
  if(node.tag==='choice-sheet'||node.tag==='date-calendar'){
    const property=key=>{const raw=node.attrs[key];return /^{{[^{}]*}}$/.test(raw||'')?expr(raw.slice(2,-2),data):raw===''?true:val(raw||'',data);};
    if(!property('open'))return '';const path='components/'+node.tag+'/index',state={title:'',bottomOffset:0,single:false,min:'',max:'',from:'',to:'',...defaults(path,true)};
    const values=Object.fromEntries(Object.keys(node.attrs).filter(key=>!key.startsWith('bind')).map(key=>[key.replace(/-([a-z])/g,(_m,c)=>c.toUpperCase()),property(key)]));
    if(node.tag==='choice-sheet')return '<div class="component-host projection-choice-sheet">'+children(template(path).children,{...state,...values,bodyHeight:Math.min(Math.max(54,(values.options?.length||0)*(values.descriptions?.length?70:54)+(values.toggleVisible?64:0)),values.maxBody||270,Math.max(54,context.viewportHeight-180-(values.subtitle?44:0)-(Number(values.bottomOffset)||0)))},context)+'</div>';
    const host={data:{...state,...values},setData(v){Object.assign(this.data,v);}},def=definitionCache.get(path);for(const [key,method]of Object.entries(def.methods))host[key]=method.bind(host);const previous=global.wx;global.wx={...previous,getWindowInfo:()=>({windowHeight:context.viewportHeight})};try{def.observers.open.call(host,true);}finally{global.wx=previous;}
    return '<div class="component-host projection-date-calendar">'+children(template(path).children,host.data,context)+'</div>';
  }
  if(node.tag==='book-link'){const raw=node.attrs.book,book=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):null;return '<div class="component-host projection-book-link">'+children(template('components/book-link/index').children,{...defaults('components/book-link/index',true),book},context)+'</div>';}
  if(node.tag==='finder-insight'){
    const path='travel/components/finder-insight/index',state={...defaults(path,true),knowledge:null,contextBusy:false,contextNotice:'',advice:[],summary:'',notice:'',weather:'',generated:'',busy:false};
    for(const [key,raw] of Object.entries(node.attrs)){if(key.startsWith('bind'))continue;const name=key.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());state[name]=raw.startsWith('{{')&&raw.endsWith('}}')?expr(raw.slice(2,-2),data):a[key];}
    Object.assign(state,context.insightState||{});return '<div class="component-host projection-finder-insight" style="height:100%">'+children(template(path).children,state,context)+'</div>';
  }
  if(node.tag==='bird-finder')return '<div class="component-host projection-bird-finder">'+children(template('travel/components/bird-finder/index').children,context.finder,context)+'</div>';
  if(node.tag==='journal-ink'){
    const get=key=>node.attrs[key]?.startsWith('{{')?expr(node.attrs[key].slice(2,-2),data):a[key];
    const strokes=get('strokes')||[],width=Number(get('width')),height=Number(get('height')),scale=Number(get('scale'))||1;
    const {inkCurve,inkLayers}=require(resolve(root,'.test-build/services/journal-ink.js'));
    const svg='<svg class="projection-ink" style="position:absolute;inset:0;pointer-events:none;width:'+width*scale+'px;height:'+height*scale+'px" viewBox="0 0 '+width+' '+height+'">'+strokes.map(stroke=>{
      const first=stroke.points[0],last=stroke.points.at(-1),path='M '+first.join(' ')+inkCurve(stroke.points).map(c=>' Q '+c.control.join(' ')+' '+c.end.join(' ')).join('')+' L '+last.join(' ');
      return inkLayers(stroke).map(layer=>stroke.points.length===1?'<circle cx="'+first[0]+'" cy="'+first[1]+'" r="'+layer.width/2+'" fill="'+stroke.color+'" opacity="'+layer.alpha+'"/>':'<path fill="none" stroke="'+stroke.color+'" stroke-width="'+layer.width+'" stroke-linecap="round" stroke-linejoin="round" opacity="'+layer.alpha+'" d="'+path+'"/>').join('');
    }).join('')+'</svg>';
    return delivery0489?'<div class="component-host projection-journal-ink">'+children(template('journal/journal-ink/index').children,{width,height,scale,strokes,active:get('active')}, {...context,inkSvg:svg})+'</div>':svg;
  }
  if(node.tag==='journal-assistant'){const path='journal/assistant/index',raw=node.attrs.state,state=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):{};return '<div class="component-host projection-assistant">'+children(template(path).children,{state},context)+'</div>';}
  if(node.tag==='journal-page'||node.tag==='journal-page-view'){
    const raw=node.attrs.preview,preview=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):null;
    return '<div class="component-host projection-page-view">'+children(template('journal/page-view/index').children,{preview,interactive:node.attrs.interactive==='{{false}}'?false:true},context)+'</div>';
  }
  if(node.tag==='progress'){
    const percent=Math.max(0,Math.min(100,Number(a.percent)||0)),color=a.activeColor||a['active-color']||'#09bb07',height=Number(a['stroke-width'])||6;
    return '<div role="progressbar" aria-valuenow="'+percent+'" style="width:100%;height:'+height+'px;background:'+(a.backgroundColor||'#ebebeb')+';overflow:hidden;border-radius:'+height+'px"><div style="width:'+percent+'%;height:100%;background:'+color+'"></div></div>';
  }
  if(node.tag==='post-clip-player'){
    const raw=node.attrs.clip,clip=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):null;if(!clip)return '';
    const path='field/components/post-clip-player/index',values={...defaults(path,true),...projectedTheme(),clip,post:a.post,owner:a.owner||'',attachment:node.attrs.attachment?.startsWith('{{')?expr(node.attrs.attachment.slice(2,-2),data):null,local:'local' in node.attrs&&node.attrs.local!=='false',preview:'preview' in node.attrs&&node.attrs.preview!=='false',disabled:node.attrs.disabled?.startsWith('{{')?!!expr(node.attrs.disabled.slice(2,-2),data):'disabled'in node.attrs&&node.attrs.disabled!=='false'},def=definitionCache.get(path),p={data:values,setData(v){Object.assign(this.data,v);}};
    for(const[k,v]of Object.entries(def.methods))p[k]=v.bind(p);const prev=global.wx;global.wx={...prev,createVideoContext:()=>({pause(){}})};try{p.reset();}finally{global.wx=prev;}Object.assign(values,context.clipPlayerStates?.[values.preview?'preview':values.local?'local':'post']||context.clipPlayerState||{});
    return '<div class="component-host projection-post-clip-player">'+children(template(path).children,values,context)+'</div>';
  }
  if(node.tag==='journal-mixer'||node.tag==='journal-movie-panel'){
    const mixer=node.tag==='journal-mixer',path=mixer?'journal/mixer/index':'journal/movie-panel/index',fixture=mixer?context.mixerState:context.movieState,values={...defaults(path,true),...(fixture||{})};
    return '<div class="component-host projection-'+(mixer?'mixer':'movie-panel')+'">'+children(template(path).children,values,context)+'</div>';
  }
  if(node.tag==='journal-media-player'){
    const raw=node.attrs.clip,clip=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):null;if(!clip)return '';
    const path='journal/media-player/index',values={...defaults(path,true),clip,returnLabel:a['return-label']||'返回手帐'},def=definitionCache.get(path),p={data:values,setData(v){Object.assign(this.data,v);},triggerEvent(){}};
    for(const[k,v]of Object.entries(def.methods))p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
    const prev=global.wx;global.wx={...prev,getWindowInfo:()=>({windowWidth:context.viewportWidth,windowHeight:context.viewportHeight,screenHeight:context.viewportHeight,statusBarHeight:projectedStatusHeight,safeArea:{bottom:context.viewportHeight-projectedSafeBottom}}),createVideoContext:()=>({pause(){}})};try{p.reset();}finally{global.wx=prev;}Object.assign(values,context.playerState||{});
    return '<div class="component-host projection-media-player">'+children(template(path).children,values,context)+'</div>';
  }
  if(node.tag==='journal-background'){
    const raw=node.attrs.layer,layer=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):null;
    return '<div class="component-host projection-journal-background">'+children(template('journal/page-background/index').children,{layer,paper:a.paper},context)+'</div>';
  }
  if(node.tag==='image'&&a.src==='projection:journal'&&process.env.BIRD_JOURNAL_CAPTURE_DIR&&a.class?.includes('deck-bitmap')){const id=a['data-id']||'sample1',path=resolve(process.env.BIRD_JOURNAL_CAPTURE_DIR,id+'.png');if(existsSync(path))a.src='file://'+path;}
  if(node.tag==='image'&&a.src==='projection:journal'){
    const original=context.journalDocuments?.[a['data-id']]||context.journalDocument||demoJournal,doc=a.class?.includes('deck-bitmap')?require(resolve(root,'.test-build/services/journal-cover.js')).journalCoverDocument(original):original,ratio=doc.width/doc.height,height=context.proofPaperWidth&&a.class?.includes('deck-bitmap')?context.proofPaperWidth/ratio:Math.min(196,((Math.min(context.viewportWidth,620)-10)*.84-42)/ratio),preview=thumbnail.journalThumbnail(doc,height);
    const omitLabels=a.class?.includes('deck-bitmap')?context.overlayIds?.has(a['data-id']):context.shareOverlay;
    const parts=preview.elements.filter(part=>!omitLabels||part.type!=='text').map(part=>'<div style="position:absolute;overflow:'+(part.type==='photo'?'visible':'hidden')+';'+escape(part.style)+';'+escape(part.photoStyle||'')+';color:'+escape(part.color||'')+'">'+(part.media?'<div class="reader-media" style="width:100%;height:100%;padding:8px;box-sizing:border-box;background:#eef3e8;color:#285b49">'+(part.media.poster?'<img src="'+part.media.poster+'" style="width:100%;height:65%;object-fit:contain">':'')+'<span style="display:block;font:12px sans-serif">'+escape(part.media.label)+' · '+escape(part.media.title)+'</span></div>':part.type==='photo'?'<div style="position:relative;width:100%;height:100%;overflow:hidden;'+escape(part.clipStyle||'')+'"><img src="'+part.src+'" style="position:absolute;'+escape(part.imageStyle||'')+'"></div>':part.type==='text'?part.rows.map(line=>'<span style="position:absolute;left:0;white-space:pre;'+escape(line.style)+'">'+(line.runs?.map(run=>'<span style="'+escape(run.style)+'">'+escape(run.text)+'</span>').join('')||escape(line.text))+'</span>').join(''):part.type==='tape'?'<div style="width:100%;height:100%;background:#b7be90;opacity:.65"></div>':'<img src="'+part.src+'" style="width:100%;height:100%">')+'</div>').join('');
    return '<div class="'+a.class+'" style="display:flex;align-items:center;justify-content:center"><div class="component-host projection-journal-page" style="position:relative;overflow:hidden;flex:none;width:'+preview.width+'px;height:'+preview.height+'px;background:'+preview.background+'">'+(preview.paper?'<img src="'+preview.paper+'" style="position:absolute;width:100%;height:100%">':'')+parts+'</div></div>';
  }
  if(node.tag==='map-inspector'){
    const w=Number(a['pane-width']),h=Number(a['pane-height']),fit=fittedPhoto('travel/components/map-inspector/index',w,h);
    return '<div class="component-host projection-map-inspector">'+children(template('travel/components/map-inspector/index').children,{...defaults('travel/components/map-inspector/index',true),screen:a.screen,recordId:a['record-id'],paneWidth:w,paneHeight:h,record:context.inspectorRecord,photo:context.inspectorRecord?.image||'',...fit},{...context,guideAvailable:w-40,columnWidth:w})+'</div>';
  }
  if(node.tag==='photo-card')return '<div class="component-host projection-photo-card">'+children(template('components/photo-card/index').children,{...projectedTheme(),variant:a.variant||'',src:a.src,width:Number(a.width),height:Number(a.height),canSave:a['can-save']==='true',saving:false,fileInfo:data.item?.photoInfo||data.photoInfo,manualInfo:data.item?.manualPhotoInfo||data.manualPhotoInfo,resolution:'3200 × 2400 px',canFlip:!!(data.item?.photoInfo||data.photoInfo||data.item?.manualPhotoInfo||data.manualPhotoInfo),rotation:context.photoBack?180:0,flipped:!!context.photoBack},context)+'</div>';
  if(node.tag==='profile-cover'||node.tag==='profile-works'){
    const values={...projectedTheme(),cover:'woodland',avatar:'owl',name:'',subtitle:'',bio:'',customImage:'',focus:25,theme:'forest',tags:[],status:'',action:'编辑资料',showCoverButton:true,editable:false};
    for(const [key,raw] of Object.entries(node.attrs)){
      const name=key.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
      values[name]=raw.startsWith('{{')&&raw.endsWith('}}')?expr(raw.slice(2,-2),data):raw===''?true:a[key];
    }
    return '<div class="component-host projection-'+node.tag+'">'+children(template('components/'+node.tag+'/index').children,values,context)+'</div>';
  }
  if(node.tag==='elastic-rail'){
    const count=Number(a.count)||1,i=Number(a.index)||0,position=require(resolve(root,'.test-build/services/elastic-tabs.js')).elasticTabStyle(i,i,count,true);
    return '<div class="component-host projection-elastic-rail" style="position:absolute;inset:0;pointer-events:none">'+children(template('components/elastic-rail/index').children,{position},context)+'</div>';
  }
  if(node.tag==='art-icon'){
    const size=Number(a.size)||20,kind=a.kind||'more',tone=a.tone||'ink',frame=require(resolve(root,'.test-build/services/rendered-icons.js')).renderedIconStyle(kind);
    return '<span class="component-host projection-art-icon '+escape(a.class||'')+'" style="display:inline-flex;flex:none;width:'+size+'px;height:'+size+'px">'+children(template('components/art-icon/index').children,{size,kind,tone,frame,rotate:Number(a.rotate)||0,source:require(resolve(root,'.test-build/services/rendered-icons.js')).renderedIconSource(kind)},context)+'</span>';
  }
  if(node.tag==='group-avatar')return '<div class="component-host projection-group-avatar">'+children(template('field/group-avatar/index').children,{...projectedTheme(),path:a.version?journalFixturePhotos[1]:'',name:a.name||'',size:Number(a.size)||42},context)+'</div>';
  if(node.tag==='avatar-crop'){
    const path='field/avatar-crop/index',state={...defaults(path,true),headerInset:Number(a['header-inset'])||68,src:a.src,imagePath:a.src,ready:true,iw:1200,ih:900,zoom:1.35,rotation:0,busy:a.busy==='true',error:a.error||''},def=definitionCache.get(path),host={data:state,setData(v){Object.assign(this.data,v);}};for(const[k,v]of Object.entries(def.methods))host[k]=v.bind(host);const prev=global.wx;global.wx={...prev,getWindowInfo:()=>({windowWidth:context.viewportWidth,windowHeight:context.viewportHeight,screenHeight:context.viewportHeight,safeArea:{bottom:context.viewportHeight-projectedSafeBottom}})};try{host.resize();}finally{global.wx=prev;}return '<div class="component-host projection-avatar-crop">'+children(template(path).children,state,context)+'</div>';
  }
  if(node.tag==='profile-avatar')return '<wx-profile-avatar class="component-host projection-profile-avatar" style="display:block;flex:none;width:'+(Number(a.size)||64)+'px;height:'+(Number(a.size)||64)+'px">'+children(template('components/profile-avatar/index').children,{...projectedTheme(),name:a.name,size:Number(a.size)||64,...initials.profileAvatar(a.avatar,a.name)},context)+'</wx-profile-avatar>';
  if(node.tag==='chat-dictation'){
    const path='field/chat-dictation/index',state={...defaults(path,true),headerInset:Number(a['header-inset'])||68,entryHidden:a['entry-hidden']==='true',...(context.dictationFixture||{})};
    return '<div class="component-host projection-chat-dictation">'+children(template(path).children,state,context)+'</div>';
  }
  if(node.tag==='speech-note'){
    const path='components/speech-note/index',state={acceptedId:'',compact:false,confirmLabel:'加入文字要求',...defaults(path,true),...(context.speechFixture||{})};
    for(const [key,raw] of Object.entries(node.attrs)){const name=key.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());if(!key.startsWith('bind'))state[name]=raw.startsWith('{{')&&raw.endsWith('}}')?expr(raw.slice(2,-2),data):raw===''?true:a[key];}
    return '<div class="component-host projection-speech-note">'+children(template(path).children,state,context)+'</div>';
  }
  if(node.tag==='color-picker'){
    const property=key=>{const raw=node.attrs[key];return /^{{[^{}]*}}$/.test(raw||'')?expr(raw.slice(2,-2),data):raw===''?true:val(raw||'',data);};
    if(!property('open'))return '';const state={...defaults('journal/color-picker/index',true),open:true,value:property('value'),title:property('title'),side:property('side'),top:property('top'),width:property('width')};
    const def=definitionCache.get('journal/color-picker/index'),host={data:state,_surfaceGeneration:0,setData(v){Object.assign(this.data,v);}};for(const[k,v]of Object.entries(def.methods))host[k]=v.bind(host);def.observers['open,value'].call(host,true,state.value);
    return '<div class="component-host projection-color-picker">'+children(template('journal/color-picker/index').children,state,context)+'</div>';
  }
  if(node.tag==='bird-crop'){
    const raw=node.attrs.box,box=raw?.startsWith('{{')?expr(raw.slice(2,-2),data):null,path='components/bird-crop/index',state={...defaults(path,true),src:a.src,box,width:900,pixelsHigh:1200},host={data:state,setData(v){Object.assign(this.data,v);}};definitionCache.get(path).methods.reframe.call(host);
    return '<bird-crop class="component-host projection-bird-crop">'+children(template(path).children,state,context)+'</bird-crop>';
  }
  if(node.tag==='photo-editor'){
    const property=key=>{const raw=node.attrs[key];return /^{{[^{}]*}}$/.test(raw||'')?expr(raw.slice(2,-2),data):raw===''?true:val(raw||'',data);};
    const file=property('file-info');return '<div class="component-host projection-photo-editor">'+children(template('components/photo-editor/index').children,{...defaults('components/photo-editor/index',true),open:!!context.photoEditorOpen,readonly:property('readonly')===true,disabled:property('disabled')===true,value:property('value')||{},embedded:file?metadata.photoInfo(file.camera,'从照片文件读取'):null},context)+'</div>';
  }
  if(node.tag==='slider'){const min=Number(a.min)||0,max=Number(a.max)||100,value=Number(a.value)||0,percent=Math.max(0,Math.min(100,(value-min)/Math.max(1,max-min)*100));return '<wx-slider class="projection-slider" style="display:block;position:relative;height:30px;margin:0 0 6px"><div style="position:absolute;left:8px;right:8px;top:14px;height:2px;background:#e0e8dd"></div><div style="position:absolute;left:8px;top:14px;width:calc((100% - 16px)*'+percent/100+');height:2px;background:#547e5d"></div><div style="position:absolute;left:calc(8px + (100% - 16px)*'+percent/100+');top:9px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:#547e5d"></div></wx-slider>';}
  if(node.tag==='wxs')return '';
  if(node.tag==='template'&&node.attrs.name)return '';
  if(node.tag==='template'&&node.attrs.is==='previewParts'){
    const body=template('journal/editor/index').children.find(n=>n.tag==='template'&&n.attrs.name===node.attrs.is);
    const scope=expr('({'+node.attrs.data.slice(2,-2)+'})',data);
    if(!body||!scope)throw Error('Journal preview template is missing its data');
    return children(body.children,scope,context);
  }
  if(node.tag==='block')return children(node.children,data,context);
  if(node.tag==='camera'&&context.cameraPhoto)return '<img class="native-camera" src="'+context.cameraPhoto+'" style="object-fit:cover">';
  if(node.tag==='walkthrough-overlay')return context.tourState?'<div class="component-host projection-walkthrough-overlay">'+children(template('components/walkthrough-overlay/index').children,context.tourState,context)+'</div>':'';
  if(node.tag==='field-overlay')return context.overlay?'<div class="component-host projection-field-overlay">'+children(template('components/field-overlay/index').children,context.overlay,context)+'</div>':'';
  if(node.tag==='app-header'){const metrics=projectedMetrics(context.viewportWidth,context.windowHeight??context.viewportHeight);return '<div class="component-host projection-app-header">'+children(template('components/app-header/index').children,{...projectedTheme(),...metrics,portrait:'',homeLibrary:('home-library' in a)&&(a['home-library']===''||a['home-library']==='true'),variant:a.variant||'',title:a.title||'羽迹',back:('back' in a)&&(a.back===''||a.back==='true')},context)+'</div>';}
  if(node.tag==='guide-card'){
    const bird=context.guideBirds?.[a['bird-id']]||context.guideBird||birds.find(b=>b.id===a['bird-id'])||birds[0],compact='compact'in a&&a.compact!=='false',width=context.columnWidth-26,maxH=compact?164:Number(a['photo-max-height'])||340;
    const source=bird.src||'/assets/samples/field-0.png',sample=readFileSync(source.startsWith('file:')?fileURLToPath(source):resolve(root,'miniprogram','.'+source)),dims=require(resolve(root,'.test-build/services/photo-metadata.js')).parsePhotoMetadata(sample.buffer.slice(sample.byteOffset,sample.byteOffset+sample.byteLength)).camera.resolution?.match(/(\d+) × (\d+)/);if(!dims)throw Error('Missing real fixture image dimensions: '+source);const ratio=Number(dims[1])/Number(dims[2]),fit=fittedPhoto('components/guide-card/index',context.guideAvailable??width,0,ratio,maxH),h=fit.photoHeight;
    return '<div class="component-host projection-guide-card">'+children(template('components/guide-card/index').children,{...defaults('components/guide-card/index',true),...projectedTheme(),...bird,bird,variant:a.variant||'',compact,hideHeading:'hide-heading'in a,photoOnly:'photo-only'in a,factsOnly:'facts-only'in a,loading:false,notice:'',photo:bird.guide.photo,src:bird.guide.photo?bird.src:'',photoLoaded:true,photoFailed:false,photoWidth:h*ratio,photoHeight:h,traits:guide.guideTraits.map(t=>({...t,value:bird.guide.fields.find(f=>f.key===t.key)?.value||'—'}))},context)+'</div>';
  }
  if(node.tag==='species-search')return '<div class="component-host projection-species-search">'+children(template('components/species-search/index').children,{...defaults('components/species-search/index',true),placeholder:a.placeholder,compact:'compact' in a,query:context.search?(finder0455?'天鹅':'鹤'):'',matches:context.search?(finder0455?[{id:'whooper',name:'大天鹅',scientific:'Cygnus cygnus'},{id:'tundra',name:'小天鹅',scientific:'Cygnus columbianus'},{id:'mute',name:'疣鼻天鹅',scientific:'Cygnus olor'},{id:'black',name:'黑天鹅',scientific:'Cygnus atratus'}]:searchBirds):[],listHeight:context.search?Math.min(Number(a['max-results-height'])||240,searchBirds.length*54):54,above:false,inlineResults:node.attrs['inline-results']!==undefined},context)+'</div>';
  if(node.tag==='scroll-view'){if('scroll-y'in a&&a['scroll-y']!=='false')a.style=(a.style||'')+';overflow-y:auto';if('scroll-x'in a&&a['scroll-x']!=='false')a.style=(a.style||'')+';overflow-x:auto';}
  if(node.tag==='movable-view')a.style=(a.style||'')+';transform:translate('+Number(a.x||0)+'px,'+Number(a.y||0)+'px)';
  const tag=({'movable-view':'div','movable-area':'div',page:'body',view:'div',text:'span',image:'img','scroll-view':'wx-scroll-view',map:'wx-map',picker:'wx-picker',canvas:'wx-canvas',slider:'wx-slider'})[node.tag]||node.tag;
  let attrs='';for(const [key,v]of Object.entries(a)){if(/^(bind|catch)/.test(key)){attrs+=' data-wx-'+key+'="'+escape(v)+'"';continue;}if(key.startsWith('wx:')||['mode','focus','auto-height','scroll-x','scroll-y'].includes(key))continue;
    if(['autoplay','loop','muted','controls'].includes(key)){if(v===''||v==='true')attrs+=' '+key;continue;}if(['disabled','readonly'].includes(key)){const raw=node.attrs[key],enabled=raw?.startsWith('{{')?!!expr(raw.slice(2,-2),data):v===''||v==='true';if(enabled)attrs+=' '+key;continue;}if(tag==='img'&&key==='style')continue;if(['input','textarea'].includes(tag)&&key==='value'&&tag==='textarea')continue;
    attrs+=' '+key+'="'+escape(v)+'"';}
  if(tag==='img'&&process.env.BIRD_LAYOUT_IMAGE_DEFAULTS==='1'){
    const mode=a.mode==='widthFix'?'widthFix':a.mode==='heightFix'?'heightFix':'normal';
    attrs+=' data-wx-default="'+mode+'"';
  }
  if(tag==='img')return '<img'+attrs+' style="'+escape((a.style||'')+';object-fit:'+(a.mode==='aspectFill'?'cover':'contain'))+'">';
  if(tag==='input')return '<input'+attrs+'>';
  let inside=children(node.children,data,node.tag==='swiper'?{...context,swiperIndex:Number(a.current)||0}:context);if(tag==='textarea')inside=escape(a.value||'');
  if(node.tag==='canvas'&&a.id==='ink'&&context.inkSvg)inside=context.inkSvg;
  if(node.tag==='map')inside=(context.mapMarkers||[]).map(m=>m.badgeImage?'<img class="projection-count-badge" src="'+m.badgeImage+'" style="position:absolute;left:'+m.x+'%;top:'+m.y+'%;width:'+m.marker.width+'px;height:'+m.marker.height+'px;transform:translate('+(-100*m.marker.anchor.x)+'%,'+(-100*m.marker.anchor.y)+'%);z-index:3">':m.saved?'<img class="projection-saved-pin" src="'+(m.marker?.iconPath||'/assets/icons/map-bookmark-gold.png')+'" style="position:absolute;left:'+m.x+'%;top:'+m.y+'%;width:'+(m.marker?.width||(m.badge?20:26))+'px;height:'+(m.marker?.height||(m.badge?26:32))+'px;transform:translate('+(m.badge?'0,-100%':'-50%,-50%')+');z-index:10">':'<div class="projection-pin" style="left:'+m.x+'%;top:'+m.y+'%;background:'+(m.private?require(resolve(root,'.test-build/services/map-style.js')).mapPalette(projectedTheme().uiTheme).privateFill:require(resolve(root,'.test-build/services/map-style.js')).mapPalette(projectedTheme().uiTheme).publicFill)+'">'+m.count+'</div>').join('')+'<div class="projection-map-label">示意底图 · 非地图服务截图</div><div class="projection-credit">腾讯地图 · 原生署名区域示意</div>';
  // Use the selected coordinate as the centre of the static picker fixture.
  if(node.tag==='map'&&a.id==='picker'&&data.markers?.[0]){
    const marker=data.markers[0];
    inside='<img class="fixture-pin" src="'+escape(marker.iconPath)+'" style="position:absolute;left:50%;top:50%;width:'+marker.width+'px;height:'+marker.height+'px;transform:translate(-50%,-100%)">';
  }
  if(node.tag==='map'&&context.densityPolygons?.length)inside='<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none">'+context.densityPolygons.map(p=>'<polygon points="'+p.points.map(v=>((v.longitude-116.15)/.3*100)+','+((40.15-v.latitude)/.3*100)).join(' ')+'" fill="'+p.fillColor+'" stroke="'+p.strokeColor+'" stroke-width=".15"/>').join('')+'</svg>'+inside;
  return '<'+tag+attrs+'>'+inside+'</'+tag+'>';
}
const photo={credit:'羽迹 · 项目示例插画',license:'示例素材',sourceUrl:'',licenseUrl:''};
const fields=(values)=>guide.guideTraits.map((t,i)=>({...t,value:values[i]||'—'}));
const birds=[{id:'duck',name:'鸳鸯',english:'Mandarin Duck',scientific:'Aix galericulata',family:'Anatidae',src:'/assets/samples/field-0.png',guide:{photo,fields:fields(['567 g','222.2 mm','33 mm','94.6 mm','森林','水生植物','多种环境']),source:'AVONET · 物种平均值',inferred:false}},
{id:'crane',name:'白鹤',english:'Siberian Crane',scientific:'Leucogeranus leucogeranus',family:'Gruidae',src:'',guide:{photo:null,fields:fields(['5913.4 g','579.2 mm','194.5 mm','198.5 mm','湿地','杂食','地面活动']),source:'AVONET · 物种平均值',inferred:false}}];
const searchBirds=['白鹤','白头鹤','丹顶鹤','灰鹤','沙丘鹤','蓑羽鹤'].map((name,i)=>({id:'s'+i,name,scientific:['Leucogeranus leucogeranus','Grus monacha','Grus japonensis','Grus grus','Antigone canadensis','Anthropoides virgo'][i]}));
const posts=[{id:'p1',publicName:'林间散步',created:'2026-11-25T00:10:00Z',title:'这两只麻雀，你会看哪里来区分？',body:'今天在树下观察了一会儿。头顶和脸颊的颜色似乎不太一样，想听听大家的辨识依据。',image:'/assets/samples/field-1.png',likes:12,replyCount:6,reactions:['like'],speciesId:'sparrow'},
{id:'p2',publicName:'清晨观鸟',created:'2026-11-24T23:15:00Z',title:'湖边的一点观察笔记',body:'早上绕湖走了一圈。想记录鸟儿停留的姿态，也想问问大家平时怎样整理观察笔记？',likes:8,replyCount:3,reactions:[]},
{id:'p3',publicName:'慢慢看鸟',created:'2026-11-24T22:40:00Z',title:'给第一次带望远镜的鸟友',body:'保持距离，安静观察。你有哪些想分享的小经验？',likes:4,replyCount:2,reactions:['bookmark']}].map(forum.forumPost);
const replies=[{id:'r1',publicName:'清晨观鸟',body:'可以先看头顶颜色，再看脸颊上的斑块。只看背影时，我会再等它转过头。',created:'2026-11-25T00:20:00Z'},
{id:'r2',parentId:'r1',replyToName:'清晨观鸟',publicName:'林间散步',body:'谢谢！这样对照更清楚了，我再补一张侧面的照片。',created:'2026-11-25T00:24:00Z'},
{id:'r3',parentId:'r2',replyToName:'林间散步',publicName:'我',body:'这张侧面确实更容易观察脸颊斑块。',status:'pending',created:'2026-11-25T00:26:00Z'}];
const tabs=['首页','手帐','识别','讨论','我的'].map((name,i)=>({name,icon:['home','journal','scan','chat','user'][i],route:String(i)}));
const reset='wx-scroll-view,wx-map,wx-picker,wx-canvas,wx-slider,swiper,swiper-item{display:block}swiper{overflow:hidden}swiper-item{height:100%}html,body{margin:0}body{font-family:"Noto Sans CJK SC","Microsoft YaHei",sans-serif}div{box-sizing:border-box}button{position:relative;overflow:hidden;font:inherit;border:0;cursor:default}button::after{content:"";position:absolute;left:0;top:0;width:200%;height:200%;transform:scale(.5);transform-origin:0 0}input,textarea{font:inherit;outline:0}img{box-sizing:border-box}span{box-sizing:border-box}textarea{resize:none} .projection-credit{position:absolute;left:4px;bottom:3px;font-size:10px;background:#ffffffcc;color:#667466}.projection-map-label{position:absolute;top:35%;left:15%;font-size:11px;color:#7c8c73}.native{top:0;bottom:0;left:0;right:0}.native,wx-map.picker{background:#e9efdf url("/assets/map-preview.png") center/cover} .comparison-scroll{overflow-x:auto}.record-scroll,.results-scroll,.search-scroll{overflow-y:auto}.guide-mark{font-size:13px;line-height:1.8;margin-bottom:12px}.projection-banner{position:fixed;z-index:999;top:2px;left:8px;font-size:9px;color:#7b8974;pointer-events:none}';

const catalogPhoto=resolve(root,'../backend/config/catalog/guide_images/avibase-E1714A09.jpg'),mapPhoto=existsSync(catalogPhoto)?catalogPhoto:resolve(root,'miniprogram/assets/samples/field-0.png');
const mapFixturePhoto=existsSync(catalogPhoto)?{credit:'Georgy Vinogradov',license:'CC BY 4.0',sourceUrl:'https://www.inaturalist.org/photos/605652534',licenseUrl:'https://creativecommons.org/licenses/by/4.0/'}:photo;
const navigation=require(resolve(root,'.test-build/services/tabs.js'));
const nativeSheet=require(resolve(root,'.test-build/services/adaptive-sheets.js'));
const hub=defaults('field/hub/index'),social=defaults('field/social/index'),notebook=defaults('field/notes/index');
const catalogue=require(resolve(root,'.test-build/field/services/guide-shelf.js'));
const journalModel=require(resolve(root,'.test-build/services/journal-model.js')),thumbnail=require(resolve(root,'.test-build/services/journal-thumbnail.js'));
const journalFixturePhotos=process.env.BIRD_BUNDLED_PHOTOS?['mandarin-water','white-kingfisher','snowy-owl','common-kingfisher'].map(id=>'file://'+resolve(root,'miniprogram/calendar-art/assets',id+'.jpg')):['avibase-59353A05','avibase-E147E79E','avibase-E15BC0CB','avibase-E1714A09'].map(id=>'file://'+resolve(root,process.env.BIRD_REVIEW_PHOTOS||'docs/design/journal-0.4.27/fixtures',id+'.jpg'));
if(journalReview&&journalFixturePhotos.some(src=>!existsSync(fileURLToPath(src))))throw new Error('Missing credited journal review fixture photo');
const demoJournal=journalModel.makeJournal([0,1].map(i=>({id:'p'+i,src:(journalReview||process.env.BIRD_BUNDLED_PHOTOS)?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'片段 '+(i+1),notes:'',sample:true,selected:true})), '湖边的一天');demoJournal.elements[1].text='一段留在纸上的观察记录，保留还拿不准的地方。';
const mapProfiles=mapDestinations?JSON.parse(readFileSync(resolve(root,process.env.BIRD_LAYOUT_PROFILES||'docs/testing/map-phone-windows.json'),'utf8')).profiles:[],mapManifest=[],routeManifest=[];
if(mapDestinations&&(!Array.isArray(mapProfiles)||mapProfiles.some(p=>!p.id||!Number.isFinite(p.width)||!Number.isFinite(p.height)||p.width<=0||p.height<=0)))throw new Error('Invalid map review profiles');
const profileSizes=(journalReview||studioReview||personalReview||process.env.BIRD_LAYOUT_PROFILES)?JSON.parse(readFileSync(resolve(root,process.env.BIRD_LAYOUT_PROFILES||'docs/testing/device-profiles.json'),'utf8')).profiles.map(p=>[p.width,p.height,{...p,id:p.id||p.name.replace(/[^a-z0-9]+/gi,'-')} ]):mapDestinations?mapProfiles.map(p=>[p.width,p.height,p]):followup?JSON.parse(readFileSync(resolve(root,'docs/testing/device-profiles.json'),'utf8')).profiles.map(p=>[p.width,p.height]):[[320,568],[412,931],[768,1024]];
const personalSocial=['chatKeyboard','groupKeyboard','accountLogin','accountRegister','accountEdit','accountPrivacy','inbox','inboxActivity','friends','friendsRequests','groups','group','chat','chatEmpty','groupSettings','chatTools','chatReader','chatVoice','chatVoiceReview','groupVoiceReview','chatOther','inboxFriends','inboxOthers','inboxDirect','inboxEmpty','inboxError','inboxGroupsCollapsed','groupEmpty','forward','blocked','groupAvatarCrop','groupAvatarError','chatMultiLine','chatScrolled','chatLongInput','chatVoiceSend','chatVoiceError','groupMembers','groupInvite'];
const followupKinds=['mapIdle','mapFilter','singleSighting','tripSetup','trip','tripControls','libraryFilter','libraryCalendar','journalDeck','journalArmed','journalDelete','journalUp','journalUpEarly','journalShare','journalShareSquare','journalShareLandscape','forum','forumMine','forumBookmarks','pollOpen','pollSearch','discovery','settings','drafts','inbox','groups','chat','friends','tripHistory','calendarDay','journalUpEarly'];
if(workbench)followupKinds.push('birdLibrary','birdSaved','externalGallery','externalTimeline','noteList','noteEdit','noteTrash','groupSettings','forward','threadedPost','growth');
if(cacheFix)followupKinds.splice(0,followupKinds.length,'journalCreate','journalCreateDates','journalDeck','libraryCalendar','settings','backup','backupReady','backupImport');
if(captureReview)followupKinds.splice(0,followupKinds.length,'editorPortrait','editorSquare','editorLandscape','editorSideText','editorCaption','externalGallery','externalTimeline','cameraCapture','cameraBurst','cameraExpired','profile','mapPerspective');
if(visualReview)followupKinds.splice(0,followupKinds.length,'mapIdle','singleSighting','journalDeck','forum','pollOpen','profile','friends','chat','chatEmpty','groupSettings','noteList','noteEdit','publish','review','import','threadedPost','birdLibrary','tripSetup');
if(engineering)followupKinds.splice(0,followupKinds.length,'mapIdle','mapFilter','singleSighting','noteList','noteEdit','noteTrash','noteFailure','cloudOff','cloudReady','cloudEmpty','cloudConflict','backupReady','journalCreateDates','journalDeck','journalShare','forum','pollSearch','tripControls');
if(mapReview)followupKinds.splice(0,followupKinds.length,'mapBHome','mapBRecords','mapBCollapsed','mapBScope','mapBDate','mapBSource','mapBSearch','mapBEmpty','mapBError','mapBLocating','mapBLongLabels','mapBFocus','mapBLoading','mapBPreviewCollapsed','mapBInspectorBird','mapBInspectorRecord');
if(mapDestinations)followupKinds.push('mapTripSetup','mapTripAdvice','mapTripHistory','mapTripTime','mapTripDate','mapTripOrigin','mapTripNoOrigin','mapTripLongOrigin','mapTripBusy','mapTripError','mapTripDay','mapTripDusk','mapTripNight','mapTripNearby','mapBird','mapBirdPlaces','mapBirdPosts','mapBirdEmpty','mapRecord','mapRecordMissing');
if(journalReview)followupKinds.splice(0,followupKinds.length,'journalDeck','journalFirst','journalLast','journalPending','journalMissingPreview','journalArmed','journalDelete','journalUp','journalShare','journalShareSquare','journalShareLandscape','journalShareGesture','libraryFilter','libraryCalendar','journalEmpty','journalCreate','journalCreateDates','journalCreateSelected','journalSetup','journalSetupSquare','journalSetupLandscape','editorPortrait','editorSquare','editorLandscape','editorSideText','editorCaption','editorPhoto','editorPhotoAppearance','editorPhotoMetadata','editorPalette','editorPaletteGreen','editorPaletteBlack','editorDecor','editorCrop','editorLayers','editorTemplates','editorFocus','journalMore','journalAI','emptyHistory');
if(studioReview)followupKinds.splice(0,followupKinds.length,'forum','forumMine','forumBookmarks','forumEmpty','forumError','compose','composePhotos','postWriting','drafts','cameraIdle','cameraCapture','cameraBurst','cameraExpired','cameraAudio','cameraTools','import','importAudio','review','reviewPhoto','reviewAudio','reviewAudioResult','reviewVideo','reviewBatch','reviewUnknown','reviewSaved','reviewNotes','reviewError','reviewCompare','reviewBoth','reviewBothAudio','threadedPost','threadedPostExpanded','postPhoto','postPhotoBack','publish','birdLibrary','birdSaved','mapBird','pollOpen','pollSearch');
if(visualReview)followupKinds.push('dailyQuiz','comparisonPage');
if(personalReview)followupKinds.splice(0,followupKinds.length,'personalHome','personalGuest','personalCalendar','personalBirds','personalFavorites','personalHistory','personalCollection','personalDetail','personalPlaces','personalTransfer','personalSettings','personalLocalEdit','personalCrop','personalStudio','personalStudioPreview','personalCalendarSigned','personalCalendarGuest','personalCalendarError','personalDetailAudio','accountLogin','accountRegister','accountEdit','accountPrivacy','inbox','inboxActivity','friends','friendsRequests','groups','group','chat','chatEmpty','groupSettings','chatTools','chatReader','chatVoice','chatVoiceReview','groupVoiceReview','chatOther','inboxFriends','inboxOthers','inboxDirect','inboxEmpty','inboxError','inboxGroupsCollapsed','groupEmpty','forward','blocked','externalGallery','externalTimeline','birdLibrary','birdSaved','growth','noteList','noteEdit','noteTrash','backupReady','cloudReady','groupAvatarCrop','groupAvatarError','chatMultiLine','chatScrolled','chatLongInput','chatVoiceSend','chatVoiceError','groupMembers','groupInvite','personalCalendarOther','locationPicker','locationPickerSelected','locationPickerError');
if(repairReview)followupKinds.splice(0,followupKinds.length,'journalDeck','journalShare','journalShareLandscape','editorPortrait','editorPages','journalReader','journalReaderSecond','journalReaderError','pollOpen');
if(followup0452)followupKinds.splice(0,followupKinds.length,'finderRecords','finderFilters','finderAI','editorPortrait','editorPages','editorInk','editorFonts','editorBackground','journalReader','journalReaderSecond','sharedJournal','journalCollection');
if(finder0455)followupKinds.splice(0,followupKinds.length,'finderEmpty','finderSearch','finderRecords','finderFilters','finderOrigin','finderAI');
if(hotfix0453)followupKinds.splice(0,followupKinds.length,'journalDeck','journalArmed','journalUpEarly','journalUp','journalDelete','editorPages','editorInk','journalReader','journalReaderSecond','personalCalendarOther','personalSettings');
if(replayStates)followupKinds.splice(0,followupKinds.length,...replayStates.states.map((_,i)=>'journalReplay'+i));
if(journalReview)for(const state of ['journalUpEarly','journalShareGesture'])if(!followupKinds.includes(state))followupKinds.push(state);
if(identification0457)followupKinds.splice(0,followupKinds.length,...identificationKinds);
if(floating0458)followupKinds.splice(0,followupKinds.length,...floatingKinds);
if(notes0459)followupKinds.splice(0,followupKinds.length,...notesKinds);
if(followup0461)followupKinds.splice(0,followupKinds.length,...currentNotesKinds,...identificationKinds.slice(0,6),
'birdLibrary','birdSaved','libraryMotion','libraryRailMotion','threadedPost','threadedPostExpanded','replyAttachment',
'forum','drafts','mapIdle','singleSighting','mapTripSetup','mapTripAdvice','finderRecords','finderFilters','finderAI',
'personalHome','personalGuest','personalCalendarSigned','personalCalendarOther','personalSettings','personalPlaces','personalHistory','personalCollection','personalDetail','personalStudio','growth',
'accountLogin','accountEdit','accountPrivacy','inbox','inboxActivity','friends','friendsRequests','groups','groupSettings','forward','chat','chatTools','blocked',
'journalReader','journalReaderSecond','editorPhotoMetadata','dailyQuiz','comparisonPage');
if(delivery0468)followupKinds.push(...delivery068Kinds);
if(delivery0467)followupKinds.push(...delivery067Kinds);
if(delivery0466)followupKinds.push(...delivery066Kinds);
if(delivery0465)followupKinds.push(...delivery065Kinds);
if(delivery0464)followupKinds.push(...delivery064Kinds,'personalTools','journalShare');
if(delivery0463)followupKinds.push(...delivery063Kinds,'mapBirdAudioReady','mapBirdAudioPlaying','mapBirdAudioMissing');
if(delivery0462)followupKinds.push('sharedJournal','sharedJournalSecond','sharedJournalUnavailable','sharedJournalPrivate','backupReady','backupImport','finderDensity','finderDensityFallback','librarySettled');
if(delivery0469)followupKinds.push(...delivery069Kinds);
if(delivery0470)followupKinds.push(...delivery070Kinds,'mapTripHistory','mapTripTime','mapTripDay','mapTripDusk','mapTripNight');
if(delivery0471)followupKinds.push(...delivery071Kinds);
if(delivery0472)followupKinds.push(...delivery072Kinds);
if(delivery0473)followupKinds.push(...delivery073Kinds);
if(delivery0474)followupKinds.push(...delivery074Kinds);
if(delivery0475)followupKinds.push(...delivery075Kinds);
if(delivery0489)followupKinds.push(...delivery089Kinds);
if(delivery0490)followupKinds.push(...delivery090Kinds);
if(delivery0491)followupKinds.push(...delivery091Kinds);
if(delivery0492)followupKinds.push(...delivery092Kinds);
if(delivery0498)followupKinds.push(...delivery098Kinds,'editorDecor','editorPortrait','editorCaption','journalSetup');
if(delivery0497)followupKinds.push(...delivery097Kinds,...journalGesture097Kinds);
if(delivery0496)followupKinds.push(...delivery096Kinds);
if(delivery0495)followupKinds.push(...delivery095Kinds);
if(delivery0494)followupKinds.push(...delivery094Kinds);
if(delivery0493)followupKinds.push(...delivery093Kinds);
if(delivery0488)followupKinds.push(...delivery088Kinds);
if(delivery0487)followupKinds.push(...delivery087Kinds);
if(delivery0486)followupKinds.push(...delivery086Kinds);
if(delivery0485)followupKinds.push(...delivery085Kinds);
if(delivery0484)followupKinds.push(...delivery084Kinds);
if(delivery0483)followupKinds.push(...delivery083Kinds);
if(delivery0482)followupKinds.push(...delivery082Kinds);
if(delivery0481)followupKinds.push(...delivery081Kinds);
if(delivery0480)followupKinds.push(...delivery080Kinds,'libraryTools');
if(delivery0479)followupKinds.push(...delivery079Kinds);
if(delivery0478)followupKinds.push(...delivery078Kinds,'editorFonts');
if(delivery0477)followupKinds.push(...delivery077Kinds);
if(delivery0476)followupKinds.push(...delivery076Kinds,'journalDeck');
if(delivery0489)followupKinds.push(...personalSocial,'cameraAudio','cameraIdle','mapBFiltersOpen','mapBSearch','mapBRecords','mapBHome','mapBInspectorBird','mapBInspectorRecord','mapTripDate','libraryCalendar','journalCreateDates','editorPages','editorPalette','editorPaletteGreen','editorPaletteBlack','editorCrop','editorLayers','editorTemplates','editorFocus','editorInk','compose','composePhotos','postWriting','identifyPhotoDetails','postSpeech');
const interactionAliases={draftsMultiple:'drafts',draftsText:'drafts',forumPending:'forumMine',forumLoading:'forum',"identifyScrub":"identifyZoomOpen","personalCalendar":"personalCalendar","chatReactions":"chatScrolled","groupReactions":"group","finderFolded":"finderRecords","finderMap":"finderRecords","journalConfirm":"journalDeck","journalUndo":"journalDeck","feedFlip":"forum","feedFlipped":"forum","replyPicture":"threadedPostExpanded","composeHint":"compose","composeWide":"composePhotos","composeTall":"composePhotos"};
if(delivery0498)followupKinds.push(...Object.keys(interactionAliases),'compose','composePhotos','postPhoto','postPhotoBack','publish','forumMine','forumBookmarks','forumError','forumEmpty');
if(delivery0498&&process.env.BIRD_LAYOUT_MAP_COLORS==='1')followupKinds.push(
 'mapBDate','mapBScope','mapBSource','mapBFocus','mapBEmpty','mapBError','mapBLongLabels','mapBLoading',
 'mapBLocating','mapBPreviewCollapsed','mapBCollapsed','mapBApplied','mapBPartial','mapBCompactApplied','personalFavorites','personalBirds',
 'mapBird','mapBirdPosts','mapBirdPlaces','mapRecord','mapRecordMissing');
if(delivery0489)followupKinds.splice(0,followupKinds.length,...new Set(followupKinds));
if(delivery0498)Object.assign(interactionAliases,{sharedSingle:'sharedJournal',journalPickerOpen:'compose',journalPickerClosed:'compose',photoAssistant:'journalAI',photoRetry:'journalAI',photoClear:'journalAI',flock:'forum'});
if(delivery0498)followupKinds.push('editorSquareFit','editorSquareSelected','editorSquareZoom','editorSquarePan','editorMixedStory','sharedSingle','journalPickerOpen','journalPickerClosed','photoAssistant','photoRetry','photoClear','flock','journalAI','journalLast','journalShareLandscape');
if(delivery0498&&!followupKinds.includes('personalTransfer'))followupKinds.push('personalTransfer');
if(process.env.BIRD_LAYOUT_STATES){const requested=process.env.BIRD_LAYOUT_STATES.split(',');if(requested.some(k=>!followupKinds.includes(k)))throw new Error('Unknown review state: '+requested.filter(k=>!followupKinds.includes(k)).join(','));followupKinds.splice(0,followupKinds.length,...requested);}
if(actionReplay)followupKinds.splice(0,followupKinds.length,...(actionReplay.frames||[actionReplay]).map((_,i)=>'actionReplay'+i));
let projectedSafeBottom=0,projectedStatusHeight=24,projectedProfile={},projectedActualHeight=0,cachedReviewFonts;
function projectedInfo(width,height){
 const screenHeight=projectedProfile.screenHeight??height,screenWidth=projectedProfile.screenWidth??width,left=projectedProfile.safeLeft||0,right=screenWidth-(projectedProfile.safeRight||0),top=projectedStatusHeight,bottom=screenHeight-projectedSafeBottom;
 return {windowWidth:width,windowHeight:height,screenWidth,screenHeight,screenTop:projectedProfile.screenTop??0,statusBarHeight:projectedStatusHeight,pixelRatio:projectedProfile.dpr||3,safeArea:{left,right,top,bottom,width:right-left,height:bottom-top}};
}
function projectedCapsule(width){
 const top=projectedStatusHeight+(projectedProfile.capsuleGap??6);
 return {left:width-96,top,bottom:top+(projectedProfile.capsuleHeight??32)};
}
function projectedMetrics(width,height){const service=require(resolve(root,'.test-build/services/layout.js')),capsule=projectedCapsule(width);return service.windowHeader?service.windowHeader(projectedInfo(width,height),capsule):{...service.headerMetrics(width,projectedStatusHeight,capsule),left:18};}
function projectedInsets(width,height){const service=require(resolve(root,'.test-build/services/layout.js')),v=service.windowSafeInsets?service.windowSafeInsets(projectedInfo(width,height)):{bottom:projectedSafeBottom,left:0,right:0};return {safeBottom:v.bottom,safeLeft:v.left,safeRight:v.right};}
function projectPage(path,state,width,height,method,component=false,replay=null){
 const def=definitionCache.get(path)||(()=>{defaults(path,component);return definitionCache.get(path);})(),p={data:state,setData(v,done){Object.assign(this.data,v);done?.();}};
 for(const[k,v]of Object.entries(component?def.methods:def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
 let actualHeight=height;
 global.wx={canIUse:()=>false,nextTick:f=>f(),getStorageSync:()=>undefined,setStorageSync:()=>{},getDeviceInfo:()=>({brand:'受控示意',model:'受控窗口 · '+(projectedProfile.id||'source'),platform:'projection',system:'source fixture'}),getAppBaseInfo:()=>({theme:process.env.BIRD_LAYOUT_THEME||'light',version:'controlled',SDKVersion:'3.17.1',fontSizeSetting:16}),getWindowInfo:()=>({...projectedInfo(width,height),windowHeight:actualHeight}),getMenuButtonBoundingClientRect:()=>(projectedCapsule(width))};
 if(!replay){p[method]?.();return p;}
 if(!component&&p.onLoad)p.onLoad({});else p[method]?.();
 const win=projectedInfo(width,height),visibleHeight=Math.max(0,Math.min(height,win.screenHeight-win.screenTop-replay.height));
 p._visible=true;if(replay.order!=='late-focus')p.viewportFocus?.();
 if(replay.mode==='resize'){actualHeight=visibleHeight;if(component)def.pageLifetimes?.resize?.call(p);else p.onResize?.();}
 if(replay.order==='late-focus')p.viewportFocus?.();
 if(typeof p[replay.handler]!=='function')throw Error('Missing production keyboard handler '+path);
 p[replay.handler]({detail:{height:replay.height},height:replay.height});
 p.projectionWindow={windowHeight:actualHeight,visibleHeight};
 return p;
}
function personalFixture(kind,width,height){
 if(kind==='chatKeyboard'||kind==='groupKeyboard'){
  const f=personalFixture(kind==='chatKeyboard'?'chatLongInput':'group',width,height);
  const p=projectPage(f.path,f.data,width,height,'resizeSocial');
  const keyboard=projectedProfile.ime||Math.round(height*.4);
  p._visible=true;p.composerFocused({detail:{}});p.composerKeyboard({detail:{height:keyboard}});
  return {...f,data:p.data,visibleHeight:height-keyboard};
 }
 if(kind==='chatScrolled'){const value=personalFixture('chat',width,height);value.data.atLatest=false;value.data.chatScrollTarget='';return value;}
 if(kind.startsWith('locationPicker')){const path='field/picker/index',state={...defaults(path),point:kind==='locationPicker'?null:{latitude:39.92,longitude:116.4,system:'GCJ-02'},pointLabel:'39.92000° N · 116.40000° E',error:kind==='locationPickerError'?'未取得定位，可直接在地图上点选。':''},p=projectPage(path,state,width,height,'resizePicker');return{path,data:p.data,tab:false};}
 const records=Array.from({length:6},(_,i)=>({id:'local-'+i,birdName:['湖边的观察','林间的一次相遇','枝头的小鸟'][i%3],imagePath:(delivery0481||delivery0482)?['/assets/covers/woodland.jpg','/assets/covers/waterside.jpg'][i%2]:journalFixturePhotos[i%4],mediaKind:'photo',source:'album',notes:'先记住这次相遇，拿不准的地方可以以后补充。',observedDate:'2026-11-'+(29-i),placeName:'荷清园附近',createdAt:'2026-11-29T00:00:00Z',timeLabel:'2026-11-'+(29-i)+' 07:30',placeLabel:'荷清园附近',savedLabel:'2026-11-29 08:00',sample:false}));
 if(kind==='personalStudio'||kind==='personalStudioPreview'){
  const path='field/studio/index',state={...defaults(path),loading:false,preview:kind==='personalStudioPreview',dirty:true,profile:{nickname:'林间拾羽',handle:'forest_walk',avatar:'finch',bio:'在林间、湖畔与海岸，记下真实的相遇。'},layout:{...require(resolve(root,'.test-build/services/profile-showcase.js')).freshLayout(),tags:['湿地观鸟','手帐记录'],status:'整理手帐',works:['work-0','work-1']},catalogue:records.slice(0,3).map((r,i)=>({id:'work-'+i,title:r.birdName,image:r.imagePath,date:r.observedDate})),publicPosts:records,publicBookmarks:[],bookmarksVisible:false};state.display=require(resolve(root,'.test-build/services/profile-showcase.js')).previewLayout(state.layout,state.catalogue);state.choices=state.catalogue.map((r,i)=>({...r,rank:i<2?i+1:0}));state.tags=state.tags.map(t=>({...t,selected:state.layout.tags.includes(t.name)}));const p=projectPage(path,state,width,height,'resizeStudio');p.data.headerHeight=p.data.studioHeaderHeight;return{path,data:p.data,tab:false};
 }
 if(kind==='personalTransfer'){
  const path='personal/transfer/index';return {path,data:defaults(path),tab:false};
 }
 if(kind.startsWith('personal')){
  const path=kind==='personalSettings'?'personal/settings/index':'pages/profile/index',views={personalHistory:'history',personalCollection:'collection',personalDetail:'detail',personalPlaces:'places',personalSettings:'settings',personalLocalEdit:'edit',personalDetailAudio:'detail'},view=views[kind]||'profile',state={...structuredClone(profile),...(kind==='personalSettings'?{areaWorking:false,areaEnabled:false}:{}),view,identity:['personalGuest','personalCalendarGuest'].includes(kind)?'guest':'ready',name:'林间拾羽',avatar:'finch',communityName:['personalGuest','personalCalendarGuest'].includes(kind)?'':'林间拾羽',communityAvatar:['personalGuest','personalCalendarGuest'].includes(kind)?'':'finch',handle:['personalGuest','personalCalendarGuest'].includes(kind)?'':'forest_walk',bio:kind==='personalGuest'?'':'在林间、湖畔与海岸，记下真实的相遇。',pageTitle:view==='profile'?'我的':view==='edit'?'编辑个人资料':view==='detail'?'观察详情':view==='places'?'收藏地点':view==='settings'?'设置与缓存':view==='collection'?'本机收藏':'观察与识别历史',records,shownRecords:view==='collection'?records.slice(0,2):records,favorites:['local-0','local-1'],observationCount:6,speciesCount:3,favoriteCount:2,gallery:records.slice(0,3).map(r=>({id:r.id,name:r.birdName,path:r.imagePath,kind:'photo',date:r.observedDate})),birdTiles:records.slice(0,3).map((r,i)=>({id:r.id,name:r.birdName,count:2,path:r.imagePath})),detail:view==='detail'?records[0]:null,galleryTab:kind.startsWith('personalCalendar')?'calendar':kind==='personalBirds'?'birds':kind==='personalFavorites'?'favorites':'recent',month:'2026-11-01',monthLabel:'2026-11',cells:require(resolve(root,'.test-build/services/calendar.js')).calendarCells('2026-11-01').map(c=>({...c,marked:records.some(r=>r.observedDate===c.value)})),draftName:'林间拾羽',draftAvatar:'finch',nativeAvatar:true,storageKB:736,cacheInfo:{files:14,kilobytes:486,entries:15,protectedFiles:0},guideCacheInfo:{files:6,kilobytes:2400},savedPlaces:[{id:'place-0',name:'荷清园的水岸步道',address:'北京 · 公开地点',dateLabel:'2026-11-29 07:30'},{id:'place-1',name:'林缘小径',address:'北京 · 公开地点',dateLabel:'2026-11-27 08:10'}]};
  state.calendarSpotlight=require(resolve(root,'.test-build/services/calendar-spotlight.js')).calendarSpotlight(kind==='personalCalendarOther'?(hotfix0453?'2027-01-01':'2026-12-01'):state.month);if(kind==='personalCalendarOther'){state.month=hotfix0453?'2027-01-01':'2026-12-01';state.monthLabel=state.month.slice(0,7);}const activity=require(resolve(root,'.test-build/services/profile-activity.js'));state.observationActivity=activity.observationActivity(records,'2026-11-30');state.cells=activity.observationCells(state.month,state.observationActivity.counts);state.checkInAvailable=state.identity==='ready';state.checkInReady=true;state.checkIn=state.checkInAvailable?{version:1,today:'2026-11-30',checkedIn:kind==='personalCalendarSigned',streak:3,best:3,total:3,days:kind==='personalCalendarSigned'?['2026-11-28','2026-11-29','2026-11-30']:['2026-11-27','2026-11-28','2026-11-29']}:null;
  if(process.env.BIRD_CALENDAR_ZERO&&kind==='personalCalendar')Object.assign(state,{observationActivity:{...state.observationActivity,streak:0},identity:'ready',checkIn:{...state.checkIn,checkedIn:true,streak:3},checkInAvailable:true});
  if(kind==='personalCalendarError')Object.assign(state,{checkIn:null,checkInAvailable:false,checkInError:'签到暂时未连接，观察记录仍保留。'});
  if(kind==='personalDetailAudio')state.detail={...records[0],mediaKind:'audio',imagePath:'layout-audio.wav',birdName:'鸟鸣的观察'};
  state.showcase={...state.showcase,layout:{...state.showcase.layout,tags:['湿地观鸟','手帐记录'],status:'整理手帐'},items:kind==='personalGuest'?[]:[{id:'public-layout',title:'清晨，慢慢沿水岸走',date:'2026-11-29',image:(delivery0481||delivery0482)?'/assets/covers/waterside.jpg':journalFixturePhotos[1]}]};
  if(kind==='personalCrop')Object.assign(state,{crop:true,view:'edit',pageTitle:'裁剪头像',cropPath:journalFixturePhotos[0],cropWidth:1200,cropHeight:900,cropDisplayW:294,cropDisplayH:220,cropZoom:1,cropRotation:0,cropX:0,cropY:0});
  const p=projectPage(path,state,width,height,'resizeProfile');p.data.headerHeight=p.data.profileHeaderHeight;return{path,data:p.data,tab:view==='profile'&&!p.data.crop};
 }
 const path='field/social/index',screen=kind.startsWith('account')?'account':kind.startsWith('inbox')?'inbox':kind==='friendsRequests'?'friends':['chatEmpty','chatTools','chatReader','chatVoice','chatVoiceReview','chatOther','chatMultiLine','chatScrolled','chatLongInput','chatVoiceSend','chatVoiceError'].includes(kind)?'chat':['groupSettings','groupVoiceReview','groupAvatarCrop','groupAvatarError','groupMembers','groupInvite'].includes(kind)?'group':kind==='groupEmpty'?'groups':kind;
 const peers=[{id:'peer',nickname:'林间散步',handle:'forest_reader',avatar:'finch',bio:'晨光里慢慢看鸟',relationship:'friends'},{id:'peer-2',nickname:'清晨观鸟',handle:'morning_birds',avatar:'water',relationship:'friends'}],group={id:'group-0',name:'清晨观鸟小队',owner:'me',members:[{id:'me',nickname:'林间拾羽',handle:'forest_walk',avatar:'owl'},...peers],canInvite:true,canEditAvatar:true,avatarVersion:'a'.repeat(64)};
 const state={...structuredClone(social),screen,id:screen==='group'?'group-0':'peer',pageTitle:screen==='chat'?'林间散步':screen==='group'?'清晨观鸟小队':screen==='inbox'?'鸟友与消息':screen==='friends'?'我的鸟友':screen==='account'?'鸟友号与隐私':screen==='groups'?'观鸟群聊':screen==='blocked'?'屏蔽名单':'转发给鸟友',active:kind!=='accountLogin',hasOriginals:kind==='accountPrivacy',ready:true,registered:!['accountLogin','accountRegister'].includes(kind),editing:kind==='accountEdit',self:'me',account:{nickname:'林间拾羽',handle:'forest_walk',avatar:'owl',bio:'在林间与水岸留下记录。',dm:'friends',bookmarks:'private',discoverable:true},form:{nickname:'林间拾羽',handle:'forest_walk',avatar:'owl',bio:'在林间与水岸留下记录。',dm:'friends',bookmarks:'private',discoverable:true},member:{profile:peers[0],relationship:kind==='chatOther'?'none':'friends',canMessage:true},group:screen==='group'?group:null,visibleMembers:group.members,accepted:peers,incoming:[{...peers[1],relationship:'incoming'}],outgoing:[],friendTab:kind==='friendsRequests'?'incoming':'accepted',groups:[{...group,state:'joined',unread:2},{id:'group-1',name:'校园水鸟观察',state:'joined',muted:true}],invites:[{id:'invite-0',name:'周末一起去看鸟'}],blocked:[peers[1]],inbox:peers.map((p,i)=>({peer:p.id,profile:p,unread:i?0:3,body:i?'今天的观察先留在手帐里。':'明天一起去湖边看看吗？',timeLabel:'2026-11-29 19:0'+i})),inboxTab:kind==='inboxActivity'?'activity':'messages',inboxIndicatorStyle:require(resolve(root,'.test-build/services/elastic-tabs.js')).elasticTabStyle(kind==='inboxActivity'?1:0,kind==='inboxActivity'?1:0,2,true,3),activity:[{id:'reply-0',post:'public-layout',nickname:'清晨观鸟',body:'这个角度很清楚，可以再看看翅膀上的颜色。',timeLabel:'2026-11-29 18:40'}],lines:Array.from({length:6},(_,i)=>({id:'message-'+i,sender:i%2?'me':'peer',nickname:i%2?'林间拾羽':'林间散步',avatar:i%2?'owl':'finch',body:['明天一起去湖边看看吗？','好，我们先看看天气，再决定出发时间。','这是今天留下的一小段观察。','这个角度的颜色很清楚。','到时候一起慢慢看。','我带望远镜，你留意水岸的方向。'][i],separator:i===0?'昨天 07:18':i===4?'昨天 07:26':'',created:'2026-11-29T23:'+String(18+i*2)+':00Z',clock:'07:'+String(18+i*2),timeLabel:'2026-11-29 07:'+String(18+i*2),day:'2026-11-29',showDay:i===0})),text:'我带望远镜',reminderReady:true,reminderMuted:false,reminderAuthorized:false,reminderTemplate:'',reminderHint:'尚未配置微信提醒模板',settingsOpen:['groupSettings','groupAvatarCrop','groupAvatarError'].includes(kind),aliasDraft:'水岸小队',invitees:[peers[1]],prefs:{alias:'',pinned:false,quiet:false}};
 state.inbox=Array.from({length:8},(_,i)=>({peer:i<2?peers[i].id:'review-peer-'+i,profile:i<2?peers[i]:{id:'review-peer-'+i,nickname:['林梢小鸟','观鸟小舟','鹭影江南','林栖观察社','啄木鸟同好','湿地守望'][i-2],avatar:['finch','owl','water','mountain','leaf','finch'][i-2]},relationship:i<5?'friends':'none',created:'2026-11-30T0'+(1-Math.floor(i/6))+':'+String(50-i*7).padStart(2,'0')+':00Z',sender:i%2?'me':i<2?peers[i].id:'review-peer-'+i,body:['今天在湖边看到一只黑翅长脚鹬，像是在找吃的。','周末还去看看吗？我也想参加一次。','分享了一篇观鸟日志：湖边的清晨。','下次去哪里？今天看起来很适合慢慢走。','这张照片的羽色很清楚，先留在手帐里。','今天的记录已经整理好，晚些时候一起看。','谢谢你的观察建议。','我会再多观察一下。'][i],unread:[3,0,2,0,1,4,0,0][i],muted:i===6}));
 state.groups=Array.from({length:5},(_,i)=>({id:'group-'+i,name:['清晨观鸟小队','校园水鸟观察','林间散步同好','周末公园寻鸟','新手观察记录'][i],state:'joined',avatarVersion:i===0?'a'.repeat(64):'',memberCount:i+3,lastMessage:{id:'group-last-'+i,sender:i%2?'me':'peer',nickname:'林间散步',body:['今天沿着水岸慢慢走，看到几只小鸟停在树梢。','整理好了这次的观察笔记。','周末有空一起去看鸟吗？','把拿不准的鸟名留到下次复核。','先保持距离，慢慢观察。'][i],created:'2026-11-30T00:'+String(50-i*8).padStart(2,'0')+':00Z'},unread:[6,12,0,3,0][i],muted:i===4}));
 state.incoming=[{...peers[1],relationship:'incoming'},{id:'new-reviewer',nickname:'水岸拾光',handle:'waterside_notes',avatar:'mountain',relationship:'incoming'}];
 if(kind==='inboxFriends')state.directFilter='friends';if(kind==='inboxOthers')state.directFilter='others';if(kind==='inboxFriends'||kind==='inboxOthers'){
   const i=kind==='inboxFriends'?1:2;
   state.directIndicatorStyle=require(resolve(root,'.test-build/services/elastic-tabs.js')).elasticTabStyle(i,i,3,true);
 }
 if(kind==='inboxDirect')state.inboxSection='direct';if(kind==='inboxGroupsCollapsed')state.groupsCollapsed=true;
 if(kind==='inboxEmpty'){state.inbox=[];state.groups=[];state.incoming=[];state.invites=[];}
 if(kind==='inboxError')state.error='消息暂时未更新，已有列表与草稿仍保留。';
 if(kind==='groupEmpty'){state.groups=[];state.invites=[];}
 if(['chatVoice','chatVoiceSend','chatVoiceError'].includes(kind)){state.speechOpen=true;state.text='';state.reviewDictationFixture={open:true,state:kind==='chatVoiceError'?'idle':'recording',direction:kind==='chatVoiceSend'?'send':'insert',clipPath:kind==='chatVoiceError'?'layout-speech.wav':'',error:kind==='chatVoiceError'?'转写连接未完成，草稿仍保留。':''};}
 if(['chatVoiceReview','groupVoiceReview'].includes(kind))Object.assign(state,{speechOpen:false,text:'树麻雀停在岸边的树枝上，先记下这次观察。',composerLines:2});
 if(['groupMembers','groupInvite'].includes(kind))Object.assign(state,{settingsOpen:true,groupSettingsTab:kind==='groupMembers'?'members':'invite'});
 const stamps=[18,20,22,24,31,33].map(minute=>'2026-11-28T23:'+minute+':00Z');state.lines=state.lines.map((line,i)=>({...line,created:stamps[i],separator:require(resolve(root,'.test-build/field/services/messaging-layout.js')).messageSeparator(stamps[i],stamps[i-1],'2026-11-30')}));
 state.lines[2].share={kind:'publication',id:'public-layout',title:'湖边的手帐：一场清晨的相遇'};
 if(['groupAvatarCrop','groupAvatarError'].includes(kind))Object.assign(state,{avatarCropOpen:true,avatarCropPath:journalFixturePhotos[1],groupAvatarError:kind==='groupAvatarError'?'头像暂未保存，原头像保留；请重试。':''});
 if(['chatMultiLine','chatScrolled','chatLongInput'].includes(kind))Object.assign(state,{text:kind==='chatLongInput'?Array.from({length:9},(_,i)=>'第'+(i+1)+'行：先记下鸟名与地点，核对后再发送。').join('\n'):'明早一起去湖边看看吗？\n我带望远镜。\n你来记录今天的发现。',composerLines:kind==='chatLongInput'?9:3});
 if(kind==='chatEmpty'){state.lines=[];state.text='';}
 if(kind==='chatTools')Object.assign(state,{cardTools:true,pickKind:'location',choices:[{id:'saved-place',title:'荷清园水岸',summary:'已保存地点'}]});
 if(kind==='chatReader')Object.assign(state,{openedCard:{kind:'observation',title:'湖边的一次相遇',date:'2026-11-29',note:'先沿着水岸慢慢走。拿不准的鸟名，下次再复核。',hasPhoto:true},cardImage:journalFixturePhotos[0]});
 if(kind==='forward')Object.assign(state,{forwardShare:{kind:'publication',id:'public-layout',title:'湖边的一次相遇'},forwardTarget:{kind:'chat',id:'peer',name:'林间散步'}});
 const p=projectPage(path,state,width,height,'resizeSocial');p._rawInbox=state.inbox;p._rawActivity=state.activity;p.projectInbox();p.projectGroups(state.groups);p.data.headerHeight=p.data.socialHeaderHeight;p.data.chatScrollTarget=state.lines.length?'chat-line-'+state.lines.at(-1).id:'';return{path,data:p.data,tab:false};
}
for(const [width,height,profileWindow] of profileSizes)for(const reviewKind of (followup?followupKinds:['journalAI','emptyHistory','bookmarks','singleSighting','cameraCapture','trip','import','mapIdle','mapLocating','discovery','forum','drafts','journalDeck','journalArmed','journalDelete','journalShare','profile','settings','places','inbox','groups','chat'])){
 const kind=interactionAliases[reviewKind]||({libraryMotion:'birdLibrary',libraryRailMotion:'birdLibrary',librarySettled:'birdLibrary',sharedJournalSecond:'sharedJournal',sharedJournalUnavailable:'sharedJournal',sharedJournalPrivate:'sharedJournal',replyAttachment:'threadedPost'})[reviewKind]||reviewKind;
 projectedSafeBottom=profileWindow?.safeBottom||0;projectedStatusHeight=profileWindow?.statusBarHeight??24;projectedProfile=profileWindow||{};projectedActualHeight=height;
 let path,data,tab=false,context={columnWidth:width-38,viewportWidth:width,viewportHeight:height};
 if(actionReplay){const frame=(actionReplay.frames||[actionReplay])[Number(kind.slice('actionReplay'.length))];path=frame.path;data=structuredClone(frame.data);tab=!!frame.tab;Object.assign(context,frame.context||{}, {journalDocument:frame.document||frame.data.doc});}else if(delivery0498&&delivery098Kinds.includes(kind)){const f=delivery098Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;tab=2;context.cameraPhoto=process.env.BIRD_LAYOUT_CAMERA_PHOTO||undefined;}else if(delivery0497&&delivery097Kinds.includes(kind)){const f=delivery097Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;context.overlay=f.overlay;}else if(delivery0496&&delivery096Kinds.includes(kind)){const f=delivery096Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;context.overlay=f.overlay;context.visibleHeight=f.visibleHeight;context.windowHeight=f.windowHeight;projectedActualHeight=f.windowHeight??height;}else if(delivery0495&&delivery095Kinds.includes(kind)){const fixture=delivery095Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;context.overlay=fixture.overlay;}else if(delivery0494&&delivery094Kinds.includes(kind)){const fixture=delivery094Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;context.journalDocument=fixture.document;}else if(delivery0493&&delivery093Kinds.includes(kind)){const fixture=delivery093Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;context.journalDocument=fixture.document;}else if(delivery0492&&delivery092Kinds.includes(kind)){const fixture=delivery092Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;context.journalDocument=fixture.document;}else if(delivery0491&&delivery091Kinds.includes(kind)){const f=delivery091Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{});path=f.path;data=f.data;tab=!!f.tab;context.finder=f.finder;context.insightState=f.insightState;}else if(delivery0490&&delivery090Kinds.includes(kind)){const f=delivery090Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;tab=!!f.tab;context.overlay=f.overlay;}else if(delivery0489&&kind==='identifyPhotoDetails'){const f=identificationFixture('identifyReview',width,height,defaults,projectedTheme());path=f.path;data={...f.data,metadataOpen:true,isSample:false};tab=false;context.photoEditorOpen=true;}else if(delivery0489&&kind==='postSpeech'){path='pages/community/index';data={...defaults(path),view:'compose',writingOpen:true,writingVoice:true,writingInstructions:'',title:'湖边的观察',body:'保留自己看到的细节。'};context.speechFixture={clipPath:'projection-only.m4a',duration:12,transcript:'湖边有两只水鸟，鸟名还需要核对。',proposalId:'projection-only'};tab=false;}else if(delivery0489&&delivery089Kinds.includes(kind)){const f=delivery089Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;tab=false;}else if(delivery0488&&delivery088Kinds.includes(kind)){const f=delivery088Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;tab=!!f.tab;Object.assign(context,{overlay:f.overlay});}else if(delivery0487&&delivery087Kinds.includes(kind)){const f=delivery087Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;tab=!!f.tab;Object.assign(context,{overlay:f.overlay});}else if(delivery0486&&delivery086Kinds.includes(kind)){const f=delivery086Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;tab=!!f.tab;Object.assign(context,{overlay:f.overlay,cameraPhoto:f.cameraPhoto});}else if(delivery0485&&delivery085Kinds.includes(kind)){const f=delivery085Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;Object.assign(context,{overlay:f.overlay});}else if(delivery0484&&delivery084Kinds.includes(kind)){const f=delivery084Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;Object.assign(context,{overlay:f.overlay,journalDocument:f.document});}else if(delivery0483&&delivery083Kinds.includes(kind)){const f=delivery083Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;Object.assign(context,{overlay:f.overlay});}else if(delivery0482&&delivery082Kinds.includes(kind)){const f=delivery082Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage,personalFixture);path=f.path;data=f.data;tab=!!f.tab;Object.assign(context,{overlay:f.overlay,tourState:f.tourState,tourSelector:f.tourSelector,tourFallback:f.tourFallback,tourReveal:f.tourReveal});}else if(delivery0481&&delivery081Kinds.includes(kind)){const f=delivery081Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;Object.assign(context,{overlay:f.overlay,playerState:f.playerState,journalDocument:f.document,mixerState:f.mixer,movieState:f.movie});}else if(delivery0480&&delivery080Kinds.includes(kind)){const f=delivery080Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;}else if(delivery0479&&delivery079Kinds.includes(kind)){const f=delivery079Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=f.path;data=f.data;Object.assign(context,{journalDocument:f.document,mixerState:f.mixer,movieState:f.movie});}else if(delivery0478&&delivery078Kinds.includes(kind)){const fixture=delivery078Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;context.journalDocument=fixture.document;}else if(delivery0477&&delivery077Kinds.includes(kind)){const fixture=delivery077Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{});path=fixture.path;data=fixture.data;tab=true;Object.assign(context,{finder:fixture.finder,insightState:fixture.insightState,densityPolygons:fixture.densityPolygons,overlay:fixture.overlay});}else if(delivery0476&&delivery076Kinds.includes(kind)){const fixture=await delivery076Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=true;}else if(delivery0475&&delivery075Kinds.includes(kind)){const fixture=delivery075Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{overlay:fixture.overlay,clipPlayerStates:fixture.playerStates,clipPlayerState:fixture.playerState});}else if(delivery0474&&delivery074Kinds.includes(kind)){const fixture=delivery074Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{overlay:fixture.overlay,clipPlayerStates:fixture.playerStates,clipPlayerState:fixture.playerState});}else if(delivery0473&&delivery073Kinds.includes(kind)){const fixture=delivery073Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{overlay:fixture.overlay,clipPlayerStates:fixture.playerStates});}else if(delivery0472&&delivery072Kinds.includes(kind)){const fixture=delivery072Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{overlay:fixture.overlay,clipPlayerState:fixture.playerState});}else if(delivery0471&&delivery071Kinds.includes(kind)){const fixture=delivery071Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{overlay:fixture.overlay});}else if(delivery0470&&delivery070Kinds.includes(kind)){const fixture=delivery070Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{overlay:fixture.overlay});}else if(delivery0469&&delivery069Kinds.includes(kind)){const fixture=delivery069Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;Object.assign(context,{journalDocument:fixture.document,overlay:fixture.overlay});}else if(delivery0468&&delivery068Kinds.includes(kind)){const fixture=delivery068Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{});path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{finder:fixture.finder,insightState:fixture.insightState});}else if(delivery0467&&delivery067Kinds.includes(kind)){const fixture=delivery067Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;Object.assign(context,{journalDocument:fixture.document,playerState:fixture.playerState});}else if(delivery0466&&delivery066Kinds.includes(kind)){const fixture=delivery066Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;tab=!!fixture.tab;Object.assign(context,{journalDocument:fixture.document,finder:fixture.finder,playerState:fixture.playerState});}else if(delivery0465&&delivery065Kinds.includes(kind)){const fixture=delivery065Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;context.journalDocument=fixture.document;}else if(delivery0464&&kind==='personalTools'){const fixture=personalFixture('personalHome',width,height);path=fixture.path;data=fixture.data;tab=true;}else if(delivery0464&&delivery064Kinds.includes(kind)){const fixture=delivery064Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')),width,height,profileWindow||{},projectPage);path=fixture.path;data=fixture.data;}else if(delivery0463&&delivery063Kinds.includes(kind)){const fixture=delivery063Fixture(kind,defaults,p=>require(resolve(root,'.test-build/'+p+'.js')));path=fixture.path;data=fixture.data;}else if(notes0459&&(!followup0461||currentNotesKinds.includes(kind))){if(kind.startsWith('notesProfile')){const fixture=personalFixture(kind==='notesProfileCalendar'?'personalCalendarSigned':'personalHome',width,height);path=fixture.path;data=fixture.data;tab=fixture.tab;data.moduleAttention={calendar:true,chat:true,groups:true,friends:true,badges:true};if(kind==='notesProfileCalendar'){data.checkIn={...data.checkIn,days:['2026-11-25','2026-11-27','2026-11-30']};data.cells=require(resolve(root,'.test-build/services/profile-activity.js')).observationCells(data.month,data.observationActivity.counts,data.checkIn.days);}}else{const fixture=notesFixture(kind,width,height,defaults,projectedTheme());path=fixture.path;data=fixture.data;tab=fixture.tab;context.overlay=fixture.overlay;}}else if(floating0458&&(!followup0461||floatingKinds.includes(kind))){const fixture=floatingFixture(kind,width,height,defaults,projectedTheme());path=fixture.path;data=fixture.data;tab=fixture.tab;context.overlay=fixture.overlay;}else if(identification0457&&(!followup0461||identificationKinds.includes(kind))){const fixture=identificationFixture(kind,width,height,defaults,projectedTheme());path=fixture.path;data=fixture.data;tab=fixture.tab;context.overlay=fixture.overlay?.dialog?projectPage('components/field-overlay/index',{...defaults('components/field-overlay/index',true),...fixture.overlay},width,height,'fitDialog',true).data:fixture.overlay;context.cameraPhoto=fixture.cameraPhoto;}else if((personalReview||hotfix0453)&&(kind.startsWith('personal')||kind.startsWith('locationPicker')||personalSocial.includes(kind))){const fixture=personalFixture(kind,width,height);path=fixture.path;data=fixture.data;tab=fixture.tab;if(fixture.visibleHeight)context.visibleHeight=fixture.visibleHeight;context.speechFixture=data.reviewSpeechFixture;context.dictationFixture=data.reviewDictationFixture;}else if(kind.startsWith('journalReplay')){const frame=replayStates.states[Number(kind.slice('journalReplay'.length))];path='pages/journal/index';tab=true;data=structuredClone(frame.data);context.journalDocument=replayStates.document;context.journalDocuments=replayStates.documents;}else if(kind.startsWith('mapTrip')){
  path='travel/trip/index';context.headerTitle=kind==='mapTripHistory'?'观鸟咨询记录':'观鸟出行顾问';
  const brief={headline:'沿湖边慢慢走，再到林缘看看。',reasons:['起点附近有连续的水域与林缘。','留出时间安静观察，减少反复换点。'],watchFor:['留意水面、低枝和岸边的活动。'],preparation:['带望远镜、饮水和保暖外套。'],uncertainty:['公开历史记录用于选点，当天能否遇见仍需现场观察。']};
  data={...trip,regionLabel:'北京一带',point:{latitude:40,longitude:116.3},place:'当前地图中心',date:'2026-11-29',today:'2026-11-29',lastDay:'2026-12-05',hour:7,windowLabel:'11月29日 07:00—09:00',question:'',showHistory:kind==='mapTripHistory',historyRows:[{id:'consultation',question:'明早想看水鸟，哪里比较近？',place:'北京 · 荷清园附近',updated:'2026-11-28 21:30',date:'2026-11-29',conditions:'2小时 · 30公里 · 所有鸟种',excerpt:'先沿水岸观察，再走入林缘。历史鸟讯供参考，留出安静等待的时间。',turns:3}],sections:advice.adviceSections(brief),filterOpen:kind==='mapTripTime',filterTitle:'出发时间',filterOptions:trip.times,filterSelected:7,calendarOpen:kind==='mapTripDate',answer:kind==='mapTripAdvice'?{brief,model:'qwen-plus',referenceMap:[],visits:[],sources:[],communityCards:[],guideCards:[],stops:[{index:0,name:'荷清园附近的公开区域',km:2.4,count:9,latest:'2026-11-28',seasonal:4,birds:[]}],parks:[],stages:[{time:'07:00',action:'沿水岸观察水面的活动'},{time:'08:00',action:'到林缘寻找树枝间的动静'}],weatherCards:[{id:'forecast',area:'所选公开区域',available:true,source:'样本天气，仅用于布局',hours:[{hour:'07:00',temp:3,wind:2,rain:0}]}]}:null};

  if(['mapTripDay','mapTripDusk','mapTripNight','mapTripNearby'].includes(kind))Object.assign(data,{scene:kind==='mapTripDusk'?'dusk':kind==='mapTripNight'?'night':'day',hour:kind==='mapTripDusk'?18:kind==='mapTripNight'?21:11});
  if(kind==='mapTripNearby')Object.assign(data,{nearbyOpen:true,watchBirds:[{id:'demo-swan',name:'黑天鹅'},{id:'demo-sparrow',name:'树麻雀'}],evidenceRows:[{id:'demo-swan',name:'黑天鹅',places:[{id:'demo-area',placeName:'样本湖区',distance:'3.2 公里',records:2,latest:'2026-11-29'}],error:'',limited:false},{id:'demo-sparrow',name:'树麻雀',places:[],error:'',limited:false}]});
  if(kind==='mapTripOrigin')Object.assign(data,{filterOpen:true,filterTitle:'选择出发区域',filterOptions:['使用我的位置','在地图选点'],filterSelected:-1});
  if(kind==='mapTripNoOrigin')Object.assign(data,{point:null,place:'还未选择起点',regionLabel:''});
  if(kind==='mapTripLongOrigin')Object.assign(data,{place:'北京市海淀区靠近湖边的这段步道与林缘交汇处，西侧入口附近的公共区域',regionLabel:'北京 · 湖边与林缘交汇的公开区域',question:'想看看水鸟和林间小鸟，尽量少走路，留出安静等待的时间。'.repeat(3)});
  if(kind==='mapTripBusy')Object.assign(data,{busy:true,question:'想在湖边看看水鸟，尽量少走路。'});
  if(kind==='mapTripError')Object.assign(data,{error:'暂时无法生成建议，请稍后重试。已选起点和出行条件会保留。'}); }else if(kind.startsWith('mapBird')){
  path='field/hub/index';context.headerTitle='鸟种资料';context.guideAvailable=Math.min(680,width)-(width>=700?64:width<=350?32:40);context.guidePhotoRatio=existsSync(catalogPhoto)?.75:1;context.guideBird={...birds[0],src:'file://'+mapPhoto,guide:{...birds[0].guide,photo:mapFixturePhoto}};
  data={...hub,mapDetail:true,screen:'species',id:'duck',record:context.guideBird,tab:kind==='mapBirdPlaces'?'places':kind==='mapBirdPosts'?'posts':'identity',placePoint:{latitude:40,longitude:116.3},placeCount:2,recordCount:9,places:[{id:'area1',placeName:'荷清园附近公开区域',records:6,latest:'2026-11-28',distanceLabel:'约2.4公里'},{id:'area2',placeName:'林缘湿地附近公开区域',records:3,latest:'2026-11-27',distanceLabel:'约4.8公里'}],speciesPosts:[{id:'post1',publicName:'林间散步',title:'清晨湖边的鸳鸯，怎么分辨雌雄？',body:'先看看羽色和脸颊的条纹。',date:'2026-11-28'}]};
  if(kind.startsWith('mapBirdAudio')){const audio=require(resolve(root,'.test-build/field/services/guide-audio.js'));const catalogue=require(resolve(root,'.test-build/field/services/guide-audio-catalog.js')).GUIDE_AUDIO,id=Object.keys(catalogue)[0],row=audio.guideAudio(id),ready=kind!=='mapBirdAudioMissing';Object.assign(data,{audioReady:ready,audioPlaying:kind==='mapBirdAudioPlaying',audioCredit:ready?audio.audioCredit(row):'',audioSourceUrl:ready?row.p:''});}
  if(kind==='mapBirdEmpty'){context.guideBird={...context.guideBird,src:'',guide:{...context.guideBird.guide,photo:null}};data.record=context.guideBird;data.placeCount=0;data.recordCount=0;}
 }else if(kind.startsWith('mapRecord')){
  path='field/hub/index';context.headerTitle='观察详情';data={...hub,mapDetail:true,screen:'record',id:'public_sample',photo:kind==='mapRecordMissing'?'':'file://'+mapPhoto,photoFailed:kind==='mapRecordMissing',...fittedPhoto('field/hub/index',width),record:{id:'public_sample',channel:'map',visibility:'public',speciesName:'鸳鸯',speciesId:'duck',source:'羽迹鸟友',publicName:'林间散步',date:'2026-11-28',placeName:'荷清园附近的公开区域',precisionLabel:'约10公里公开区域',body:'在树枝间停留了一会儿。保持距离，记下这次相遇。',displayLocation:{latitude:40,longitude:116.3},sourcePhoto:mapFixturePhoto},recordGallery:[],replyThreads:[]};
 }else if(kind.startsWith('mapB')){
  path='travel/components/field-map/index';tab=true;const panes=model.mapPanes(width,height-projectedMetrics(width,height).headerHeight-66-projectedInsets(width,height).safeBottom),record={id:'pub_demo',speciesId:'avibase-E1714A09',speciesName:'鸳鸯',date:'2026-11-28',dateLabel:require(resolve(root,'.test-build/travel/services/map-preview.js')).mapRecordView({id:'r',date:'2026-11-28'}).dateLabel,placeName:'荷清园',visibility:'public',precisionLabel:'公开区域',locationLabel:'公开区域',source:'羽迹鸟友',displayLocation:{latitude:40,longitude:116.3},thumb:'file://'+mapPhoto};
  const rows=[record,{...record,id:'pub_two',speciesName:'树麻雀',date:'2026-11-27',dateLabel:require(resolve(root,'.test-build/travel/services/map-preview.js')).mapRecordView({id:'r',date:'2026-11-27'}).dateLabel,thumb:'',source:'iNaturalist · GBIF'},{...record,id:'obs_private',speciesName:'白鹡鸰',visibility:'private',thumb:'',source:'我的观察'}];
  data={...defaults(path,true),...panes,nativeActive:true,headerHeight:88,total:9,previewState:'ready',mapPreview:record,filterDescriptions:[],filterSubtitle:''};
  const markerFixture={latitude:40,longitude:116,count:5,minLatitude:40,maxLatitude:40,minLongitude:116,maxLongitude:116},savedFixture=[{id:'lake',name:'湖畔',address:'',latitude:40,longitude:116,createdAt:'2026-11-30',updatedAt:'2026-11-30'},{id:'far',name:'树林',address:'',latitude:41,longitude:117,createdAt:'2026-11-30',updatedAt:'2026-11-30'}];
  const savedProjection=require(resolve(root,'.test-build/travel/services/map-bookmarks.js')).bookmarkMarkers(savedFixture,[markerFixture],14);
  context.mapMarkers=[{x:46,y:48,count:5},{x:73,y:69,count:3},{x:27,y:64,count:1,private:true},...savedProjection.map(entry=>({x:entry.cluster>=0?46:58,y:entry.cluster>=0?48:35,saved:true,badge:entry.cluster>=0,marker:entry.marker}))];
  if(['mapBRecords','mapBCollapsed','mapBFocus'].includes(kind))Object.assign(data,{...(panes.wide?{sheetHeight:panes.sheetHeight,listHeight:panes.listHeight}:model.recordPane(panes.sheetHeight,panes.sheetHeaderHeight,rows.length,false)),listOpen:true,selected:rows,listTotal:9,listTitle:'本区域观察',recordOrder:'recent',sheetCollapsed:kind==='mapBCollapsed',focusedRecordId:kind==='mapBFocus'?record.id:'',recordFocusLocked:kind==='mapBFocus',focusLabel:kind==='mapBFocus'?'荷清园 · 公开区域，非精确拍摄点':''});
  if(kind==='mapBApplied')Object.assign(data,{scope:2,period:1,origin:1,filtersExpanded:true});
  if(kind==='mapBPartial'||kind==='mapBCompactApplied')Object.assign(data,{period:1,origin:1,filtersExpanded:kind==='mapBPartial'});
  if(kind==='mapBLoading')Object.assign(data,{loading:true,dirty:true,previewState:'loading',mapPreview:null});
  if(kind==='mapBPreviewCollapsed')Object.assign(data,{previewCollapsed:true});
  if(kind.startsWith('mapBInspector')){const screen=kind==='mapBInspectorBird'?'species':'record';Object.assign(data,{detailScreen:screen,detailId:screen==='species'?'duck':'pub_sample',detailStack:[{screen,id:screen==='species'?'duck':'pub_sample'}]});context.guidePhotoRatio=.75;context.guideBird={...birds[0],src:'file://'+mapPhoto,guide:{...birds[0].guide,photo:mapFixturePhoto}};context.inspectorRecord=screen==='species'?context.guideBird:{...record,image:'file://'+mapPhoto,publicName:'林间散步',body:'清晨沿湖边走了一会儿，记下这次相遇。'};}
  if(kind==='mapBSearch')Object.assign(data,{keyword:'鹤',searchActive:true,matches:searchBirds,searchHeight:model.speciesResultsHeight(searchBirds.length,false,model.speciesResultsSpace(panes.mapHeight,panes.toolbarHeight,panes.tiny))});
  if(kind==='mapBEmpty')Object.assign(data,{total:0,previewState:'empty',mapPreview:null});
  if(kind==='mapBError')Object.assign(data,{previewState:'error',mapPreview:null,error:'地图记录加载失败，请重试。'});
  if(kind==='mapBLocating')data.locating=true;
  if(kind==='mapBLongLabels')Object.assign(data,{species:'long',speciesLabel:'棕头鸦雀 Sinosuthora webbiana',keyword:'棕头鸦雀 Sinosuthora webbiana',mapPreview:{...record,speciesName:'棕头鸦雀 Sinosuthora webbiana',placeName:'北京清华大学校园荷清园附近的公开观察区域'}});
  if(['mapBScope','mapBDate','mapBSource'].includes(kind)){const field=kind==='mapBScope'?'scope':kind==='mapBDate'?'period':'origin';Object.assign(data,{filterOpen:true,filterField:field,filterSelected:0,filterTitle:field==='scope'?'显示哪些观察':field==='period'?'观察日期':'记录来源',filterOptions:data[field==='scope'?'scopes':field==='period'?'periods':'origins'],filterSubtitle:field==='scope'?'绿色为公开鸟讯，青蓝色为自己的观察，金色为收藏地点。可单独隐藏收藏标记。':field==='period'?'按观察日期筛选当前地图区域。':'分别查看鸟友分享和外部公开鸟讯。',filterDescriptions:field==='scope'?['查看公开记录和自己的私人观察','只看审核通过的公开地图记录','私人位置仅自己可见，添加好友不会公开']:field==='origin'?['合并显示符合其他筛选条件的记录','来自羽迹用户的观察与公开分享','来自 iNaturalist 等外部来源']:[]});}
 }else if(kind.startsWith('journalReader')){
  path='journal/reader/index';let document=structuredClone(demoJournal);if(repairReview)document=require(resolve(root,'.test-build/services/journal-book.js')).addJournalPage(document,true);const state={...defaults(path),current:kind==='journalReaderSecond'?1:0,title:document.title,error:kind==='journalReaderError'?'整本导出未完成，请检查可用空间后重试。':''},p=projectPage(path,state,width,height,'resize');p._document=document;p.project();data=p.data;data.headerHeight=height-data.readerHeight;context.journalDocument=document;
 }else if(kind==='sharedJournal'){
  path='journal/shared/index';data={...defaults(path),image:'/assets/samples/field-0.png',author:'林间散步',title:'冬日清华园',source:'publication'};
  if(delivery0462){data.pages=[{index:0,image:'/assets/samples/field-0.png',label:'湖边的一天'},{index:2,image:'/assets/samples/field-1.png',label:'林间的片刻'}];data.canShare=true;if(reviewKind==='sharedSingle')data.pages=data.pages.slice(0,1);if(reviewKind==='sharedJournalSecond')Object.assign(data,{current:1,image:data.pages[1].image,title:data.pages[1].label});if(reviewKind==='sharedJournalUnavailable')Object.assign(data,{image:'',pages:[],canShare:false,error:'这份分享已移除、撤回或不可见。'});if(reviewKind==='sharedJournalPrivate')Object.assign(data,{pages:[],canShare:false,source:'message'});}
 }else if(kind==='journalCollection'){
  path='journal/collection/index';data={...defaults(path),items:[{source:'publication',id:'p',index:0,title:'冬日清华园',cover:'/assets/samples/field-0.png',author:'林间散步',at:'2026-12-03'},{source:'message',id:'m',index:0,title:'朋友的观鸟手帐',cover:'',author:'鸟友分享 · 本机收录'}]};
 }else if(kind.startsWith('finder')){
  path='travel/components/field-map/index';data={...defaults(path,true),headerHeight:88,fieldHeight:height-88-76,mapHeight:height-88-76,finderOpen:true,wide:width>=860,latitude:40,longitude:116.3};tab=true;
  context.finder={...defaults('travel/components/bird-finder/index',true),height:data.fieldHeight,mode:kind==='finderAI'?'ai':kind.startsWith('finderDensity')?'density':'records',filterOpen:kind==='finderFilters',originLabel:'进入找鸟时的地图中心',originCoordinates:'40.0000，116.3000',recordsHeight:160,birds:[{id:'duck',name:'鸳鸯'},{id:'sparrow',name:'麻雀（树麻雀）'}],areas:[{id:'summer',name:'北京 · 海淀区 · 颐和园',birdLabel:'鸳鸯',records:8,distance:'3.6公里',latest:'2026-12-01'},{id:'yuan',name:'北京 · 海淀区 · 圆明园',birdLabel:'麻雀（树麻雀）',records:3,distance:'2.4公里',latest:'2026-11-29'}],adviceSummary:'依据当季公开资料，先观察开阔水面与林缘。',advice:[{id:'p',name:'北京 · 海淀区 · 颐和园',reason:'冬季历史资料支持水鸟生境；不表示当天一定遇见。',timing:'出发时段天气未知，留意结冰、降水与现场通行。',uncertainty:'布局样本；真实查询会显示实际检索来源。',sources:[{id:'s1',title:'自然资料中的鸟类与生境',url:'https://example.com'}]}],listHeight:Math.min(220,Math.max(80,(height-180)*.28)),weatherLabel:'天气预报暂缺，保留不确定性'};
  if(finder0455){
   const savedWx=global.wx;global.wx={...savedWx,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:projectedStatusHeight,safeArea:{bottom:height}}),getMenuButtonBoundingClientRect:()=>({top:30,bottom:62,left:width-100})};
   const finderDefinition=definitionCache.get('travel/components/bird-finder/index'),host={data:context.finder,setData:v=>Object.assign(context.finder,v)};finderDefinition.methods.fit.call(host);global.wx=savedWx;
   Object.assign(context.finder,{originLabel:'地图中心',originOpen:kind==='finderOrigin',searchOpen:kind==='finderSearch',birdIds:['duck','sparrow']});
   if(['finderEmpty','finderSearch'].includes(kind))Object.assign(context.finder,{birds:[],birdIds:[],areas:[],recordsHeight:0});
   if(kind==='finderSearch')context.search=true;
   if(finderBadgeImages&&context.finder.mode==='records'){const markers=require(resolve(root,'.test-build/travel/services/occurrence-map.js')).occurrenceMarkers(context.finder.areas);context.mapMarkers=markers.map((marker,i)=>({marker,count:context.finder.areas[i].records,badgeImage:finderBadgeImages[context.finder.areas[i].records],x:27+i*46,y:42+i*2}));}
  }

  if(process.env.BIRD_FINDER_FOLDED&&kind==='finderAI')context.finder.resultsFolded=true;
  if(kind.startsWith('finderDensity')){const areas=context.finder.areas.map((area,i)=>({...area,latitude:40.01+i*.06,longitude:116.25+i*.08})),density=require(resolve(root,'.test-build/travel/services/occurrence-density.js')).occurrenceDensity(areas,projectedTheme().uiTheme,data.mapStyleDark?'dark':'light');context.finder.densityKm=density.cellKm;
   context.finder.densityFills=require(resolve(root,'.test-build/services/map-style.js')).mapPalette(projectedTheme().uiTheme).density;context.finder.densityAvailable=kind!=='finderDensityFallback';context.densityPolygons=kind==='finderDensityFallback'?[]:density.polygons;context.mapMarkers=areas.map(a=>({x:(a.longitude-116.15)/.3*100,y:(40.15-a.latitude)/.3*100,count:a.records}));data.finderPolygons=density.polygons;}

 }else if(kind.startsWith('editor')){
  path='journal/editor/index';const ratio=kind==='editorSquare'?'1:1':['editorLandscape','editorFocus'].includes(kind)?'4:3':'3:4';let doc=journalModel.makeJournal([0,1].map(i=>({id:'p'+i,src:(journalReview||process.env.BIRD_BUNDLED_PHOTOS)?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'湖边的一次观察',sample:true,selected:true})), '大连 海鸥 暑假',ratio);
  if(/^editorSquare(Fit|Selected|Zoom|Pan)$/.test(kind)||kind==='editorMixedStory'){
   const story=kind==='editorMixedStory';
   const photos=[[2300,1724],[3456,5624],[3072,4096],[3149,2363]].map(([w,h],i)=>({
     id:'p'+i,width:w,height:h,src:journalFixturePhotos[i],label:i===3?'':'12 月 '+(14+i)+' 日',sample:true,selected:true
   }));
   doc=journalModel.makeJournal(photos,'冬日来客',story?'4:3':'1:1',story?'magazine':'nature');
   journalModel.composePage(doc,{},true);
  }
  if(kind==='editorPages'){const book=require(resolve(root,'.test-build/services/journal-book.js'));for(let i=1;i<8;i++)doc=book.addJournalPage(doc,true);}
  let selectedId='';if(kind==='editorSideText'){const text=journalModel.element('text',{text:'风从湖面吹过。两只鸟在树枝上停了一会儿，颜色还看不清，先记下自己的观察。',fontSize:22,maxLines:0});doc.elements.push(text);doc=journalModel.positionJournalText(doc,text.id,'left-of-photos');selectedId=text.id;}if(kind==='editorCaption')selectedId=doc.elements.find(e=>e.photoId).id;if(['editorPhoto','editorPhotoAppearance','editorPhotoMetadata','editorPalette','editorPaletteGreen','editorPaletteBlack','editorCrop'].includes(kind))selectedId=doc.elements.find(e=>e.type==='photo').id;
  if(['editorPhotoAppearance','editorPhotoMetadata','editorPalette','editorPaletteGreen','editorPaletteBlack'].includes(kind)){const photo=doc.elements.find(e=>e.id===selectedId);Object.assign(photo,{cornerRadius:4,borderWidth:8,borderColor:'#285b49',photoShadow:'soft'});if(kind==='editorPhotoMetadata')photo.photoMetadata={state:'missing',extracted:{},manual:{iso:'800',focal:'600 mm',exposure:'1/2000 s',photographer:'布局示例 · 手动填写'}};}
  let definition;global.Page=v=>definition=v;const file=resolve(root,'.test-build/journal/editor/index.js');delete require.cache[require.resolve(file)];require(file);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const [key,value] of Object.entries(definition))if(key!=='data')p[key]=typeof value==='function'?value.bind(p):structuredClone(value);
  global.wx={canIUse:()=>false,getWindowInfo:()=>projectedInfo(width,height),getMenuButtonBoundingClientRect:()=>(projectedCapsule(width))};p.data.doc=doc;p.data.view='editor';p.data.headerTitle='编辑手帐';p.data.selectedId=selectedId;if(kind==='editorInk')p.data.overview=true;p.data.inspectorTab=kind==='editorInk'?'ink':kind==='editorDecor'?'decor':selectedId?'element':'page';p.resizeEditor();if(kind==='editorInk'){doc.strokes=[{id:'s',tool:'marker',color:'#e1b845',width:20,softness:.8,points:[[80,340],[280,300],[430,330],[610,280]]},{id:'p',tool:'pen',color:'#285b49',width:5,softness:.65,points:[[100,600],[260,630],[470,590]]}];p.refresh();}if(/^editorSquare(Selected|Zoom|Pan)$/.test(kind)){
   p.activateElement(doc.elements.find(e=>e.type==='photo').id);p.refresh();
   if(kind!=='editorSquareSelected')p.toggleOverview();
   if(kind==='editorSquarePan'){p.panStart({touches:[{clientX:120,clientY:80}]});p.panMove({touches:[{clientX:172,clientY:123}]});p.panEnd();if(process.env.BIRD_PAN_LOCK){p.panStart({touches:[{clientX:120,clientY:80}]});p.panEnd();}}
  }
  if(kind==='editorFonts'){p.activateElement(doc.elements.find(e=>e.type==='text'&&e.title).id);p.refresh();if(p.data.overview)p.toggleOverview();}if(kind==='editorBackground'){doc.backgroundImage=require(resolve(root,'.test-build/services/journal-background.js')).newJournalBackground('/assets/samples/field-0.png',600,400,true);p.refresh();}if(kind.startsWith('editorPalette')){doc.elements.find(e=>e.id===selectedId).borderColor=kind==='editorPaletteBlack'?'#a8e7a4':'#285b49';p.refresh();if(kind==='editorPalette')p.openPalette({currentTarget:{dataset:{key:'borderColor'}}});}if(kind==='editorPhotoMetadata'){p.data.metadataOpen=true;p.refresh();}if(kind==='editorCrop')p.openCrop();if(kind==='editorLayers')p.openLayers();if(kind==='editorTemplates')p.chooseTemplate();if(kind==='editorFocus')p.toggleEditorFocus();
   if(kind==='editorPages'&&process.env.BIRD_VIDEO_PROGRESS)Object.assign(p.data,{mediaPicking:true,mediaPreview:'/assets/samples/field-0.png',mediaProgress:'正在校验视频 · 65%'});
  data=p.data;
 }else if(['cloudOff','cloudReady','cloudEmpty','cloudConflict'].includes(kind)){
  path='field/cloud-vault/index';data={...defaults(path),ready:kind!=='cloudOff',known:kind==='cloudReady'||kind==='cloudEmpty',present:kind==='cloudReady',localCount:4,cloudCount:3,when:'2026-11-28 09:20',names:kind==='cloudReady'?['湖边的芦苇','林缘步道','校园西侧']:[],error:kind==='cloudConflict'?'云端副本已在另一台设备更新，请重新读取后决定。':''};
 }else if(['backup','backupReady','backupImport'].includes(kind)){
  path='field/backup/index';data={...defaults(path),postCount:2,cloudStatus:'自动备份未开启',
    ...(process.env.BIRD_BACKUP_COPY?{cloudOwner:'林间拾羽',cloudRows:[{id:'fixture',date:'2026-12-21 04:51',size:'40.72 MiB'}]}:{}),rows:[{id:'one',title:'湖边的光，和枝头的鸟',chosen:true},{id:'two',title:'用来检查长标题截断的观察手帐名字与素材',chosen:false}],placeCount:4,noteCount:12,folderCount:3,selected:1,readyPath:kind==='backupReady'?'projection-only':'',readySize:'4.62 MiB',readyPhotos:3,importInfo:kind==='backupImport'?{places:4,journals:2,notes:12,folders:3,photos:3,date:'2026-11-28 08:20',size:'4.62 MiB'}:null};
 }else if(['journalCreate','journalCreateDates','journalCreateSelected'].includes(kind)){
  path='journal/editor/index';data={...journal,view:'picker',headerTitle:'新建手帐',source:'album',unknown:true,from:kind==='journalCreateDates'?'2026-11-01':'',to:kind==='journalCreateDates'?'2026-11-28':'',assets:[],picked:[],chosen:0,assetImageHeight:130};
   if(kind==='journalCreateSelected'){data.assets=[0,1,2,3].map(i=>({id:'p'+i,src:(journalReview||process.env.BIRD_BUNDLED_PHOTOS)?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:['湖边相遇','枝头一瞥','清晨的风','林间停留'][i],selected:i<2,sample:true,date:'2026-11-29'}));data.picked=data.assets.slice(0,2);data.chosen=2;}
 }else if(kind.startsWith('journalSetup')){
  path='journal/editor/index';data={...journal,view:'setup',headerTitle:'风格与比例',ratio:kind==='journalSetupSquare'?'1:1':kind==='journalSetupLandscape'?'4:3':'3:4',title:'湖边的一天',assets:[0,1].map(i=>({id:'p'+i,src:(journalReview||process.env.BIRD_BUNDLED_PHOTOS)?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'湖边相遇',selected:true,sample:true})),chosen:2};
 }else if(['birdLibrary','birdSaved'].includes(kind)){
  path='field/hub/index';
  const {atlasView}=require(resolve(root,'.test-build/field/services/recorded-atlas.js'));
  const summaries=birds.map(bird=>({...bird,order:bird.id==='duck'?'Anseriformes':'Gruiformes',records:3,credit:'',license:''}));
  for(const [i,pair]of [['Galliformes','Phasianidae'],['Phoenicopteriformes','Phoenicopteridae'],['Columbiformes','Columbidae'],['Pterocliformes','Pteroclidae'],['Caprimulgiformes','Caprimulgidae'],['Apodiformes','Apodidae'],['Cuculiformes','Cuculidae'],['Pelecaniformes','Ardeidae'],['Charadriiformes','Laridae'],['Passeriformes','Corvidae']].entries())summaries.push({...birds[0],id:'layout-specimen-'+i,name:'分类排版样例 '+(i+1),english:'Layout specimen',scientific:'Layout specimen '+(i+1),order:pair[0],family:pair[1],records:3,image:'',credit:'',license:''});
  const guideShelf=kind==='birdSaved'?'saved':'catalogue';
  data={...hub,screen:'library',guideShelf,atlas:atlasView(summaries,guideShelf,['duck'],'','Anatidae',30),atlasActive:'Anseriformes'};
 }else if(['externalGallery','externalTimeline'].includes(kind)){
  path='field/hub/index';const items=[0,1,2,3].map(i=>({id:'external_'+i,title:['湖边的水鸟观察','林缘的一次相遇','灰喜鹊停在枝头','这次观察没有附图'][i],image:i===3?'':'/assets/samples/field-'+i+'.png',placeName:'北京 · 约一公里公开网格',date:i<2?'2026-11-27':'2026-11-26',source:i%2?'Birda · GBIF':'iNaturalist · GBIF'})),explore=catalogue.externalExplore(items,'','',false);data={...hub,screen:'external',items,externalView:kind==='externalGallery'?'gallery':'timeline',externalShown:explore.shown,externalSources:explore.sources,externalDays:explore.days,externalNext:true};
 }else if(['noteList','noteEdit','noteTrash','noteFailure'].includes(kind)){
  path='field/notes/index';const notes=[{id:'note1',title:'湖边的风，比昨天轻一些',body:'一开始没有听见鸟鸣。沿着步道慢慢走，树枝深处才有细细的声响。拿不准的鸟名先留空，下次再看看。',excerpt:'一开始没有听见鸟鸣。沿着步道慢慢走，树枝深处才有细细的声响。',tags:['湖边','想再去'],pinned:true,revision:1,observationId:'local',linked:'湖边观察',when:'2026-11-28 06:20',deletedAt:''},{id:'note2',title:'想记住的辨识线索',body:'先看脸颊，再看头顶。',excerpt:'先看脸颊，再看头顶。',tags:['辨识'],when:'2026-11-27 17:40',deletedAt:''}];data={...notebook,...require(resolve(root,'.test-build/field/services/workspace-layout.js')).workspaceLayout(width,height,88),workspaceTop:88,listScroll:0,error:kind==='noteFailure'?'这篇笔记已在别处更改。当前文字仍保留，可以另存一份。':'',screen:kind==='noteList'?'list':'edit',trash:kind==='noteTrash',count:2,trashCount:1,rows:notes,tags:['湖边','辨识','想再去'],note:kind==='noteList'?null:{...notes[0],deletedAt:kind==='noteTrash'?'2026-11-28':''},tagText:'湖边，想再去',saved:'已保存在本机',linkedName:'湖边观察'};
 }else if(['groupSettings','forward'].includes(kind)){
  path='field/social/index';const members=[{id:'me',nickname:'林间散步',avatar:'finch',handle:'forest_walk'},{id:'peer',nickname:'清晨观鸟',avatar:'owl',handle:'morning_birds'},{id:'third',nickname:'湖边散步',avatar:'leaf',handle:'lake_walk'}];data={...social,active:true,ready:true,registered:true,self:'me',id:'group',pageTitle:kind==='forward'?'转发给鸟友':'校园观鸟小队',screen:kind==='forward'?'forward':'group',group:{name:'校园观鸟小队',owner:'me',members},settingsOpen:['groupSettings','groupAvatarCrop','groupAvatarError'].includes(kind),visibleMembers:members,account:{nickname:'林间散步',handle:'forest_walk'},prefs:{alias:'周末湖边小队',pinned:true,quiet:false},aliasDraft:'周末湖边小队',accepted:members.slice(1),groups:[{id:'group',name:'校园观鸟小队'}],invitees:[{id:'friend',nickname:'雨后听鸟'}],forwardShare:{id:'post_demo',title:'这两只鸟，你会看哪里来区分？'},forwardTarget:{id:'peer',kind:'chat',name:'清晨观鸟'}};
 }else if(['threadedPost','threadedPostExpanded'].includes(kind)){
  path='field/hub/index';const replies=[{id:'r1',publicName:'清晨观鸟',memberId:'peer',body:'先看看头顶和脸颊的颜色，也留意嘴的形状。',created:'2026-11-27T10:00:00Z'},...Array.from({length:5},(_,i)=>({id:'child'+i,parentId:i?'child'+(i-1):'r1',publicName:i%2?'湖边散步':'林间散步',replyToName:'清晨观鸟',body:'这个角度的线索很有帮助，下次试着再观察一会儿。',created:'2026-11-27T10:0'+(i+1)+':00Z'}))];data={...hub,screen:'record',id:'post_demo',self:'me',record:{...posts[0],channel:'post',visibility:'public',features:{threadedReplies:true,replyLikes:true,replyPinning:true},canPinReplies:true,pinnedReply:{...replies[0],likes:3,liked:false,pinned:true},replies:replies.map((r,i)=>({...r,likes:i?1:3,liked:i===1,pinned:i===0})),replyCount:6},replyThreads:forum.forumThreads(replies.map((r,i)=>({...r,likes:i?1:3,liked:i===1,pinned:i===0}))),body:'可以再看看翅膀上的花纹。',replyTarget:{id:'r1',name:'清晨观鸟'},replyDraftSaved:'未发送文字已保存在本机',expandedThreads:kind==='threadedPostExpanded'?{r1:true}:{},photo:''};
 }else if(kind==='postPhoto'||kind==='postPhotoBack'){
  path='field/hub/index';context.photoBack=kind==='postPhotoBack';const fit=fittedPhoto(path,width,0,4/3);
  data={...hub,screen:'record',self:'fictional-owner',id:'fictional-post',record:{id:'fictional-post',channel:'post',visibility:'public',publicName:'林间拾羽',initial:'林',posted:'2026-11-30 15:20',body:'在林间留下一次观察。',features:{threadedReplies:true,replyLikes:true,replyMedia:true},replies:[],gallery:[],likes:2,replyCount:0},photo:journalFixturePhotos[0],...fit,photoInfo:metadata.photoInfo({focalLength:'6.98 mm',aperture:'f/1.4',shutter:'1/231 s',iso:'50'}),replyThreads:[]};
 }else if(kind==='growth'){
  path='field/hub/index';data={...hub,screen:'growth',record:{level:2,levelName:'入门观察者',xp:175,remaining:125,percent:38,observations:12,contributions:3,quizDays:7,badges:['社区贡献者','观鸟笔记家'],featured:['社区贡献者'],catalog:['初次记录','五步足迹','观鸟笔记家','社区贡献者','热心鸟友','收藏家','三类辨识','社区分享者','地图引路人','庭院常青','每日一问','三日不辍','识鸟小达人'].map((name,index)=>({name,earned:index<4,current:[1,5,12,3,0,1,2,0,0,2,1,1,0][index],goal:[1,5,10,1,3,3,3,1,1,4,1,3,5][index],pinned:index===3}))}};
 }else if(['journalDeck','journalFirst','journalLast','journalPending','journalMissingPreview','journalArmed','journalDelete','journalUp','journalShare','journalShareSquare','journalShareLandscape','journalShareGesture','libraryFilter','libraryCalendar','calendarDay','journalUpEarly','journalEmpty','journalMore','libraryTools'].includes(kind)){
  path='pages/journal/index';tab=true;const documents=Object.fromEntries([0,1,2].map(i=>{const doc=journalModel.makeJournal([0,1].map(j=>({id:'p'+j,src:(journalReview||process.env.BIRD_BUNDLED_PHOTOS)?journalFixturePhotos[j]:'/assets/samples/field-'+j+'.png',label:'片段 '+(j+1),sample:true,selected:true})),demoJournal.title,['3:4','1:1','4:3'][i]);doc.id='sample'+i;return [doc.id,doc];}));context.journalDocuments=documents;const rows=[0,1,2].map((i)=>({...demoJournal,ratio:documents['sample'+i].ratio,id:'sample'+i,title:i?'林间手帐 '+i:demoJournal.title,createdLabel:'2026-11-27',updatedLabel:'2026-11-27 23:42',cover:'',thumbnail:'',revision:'sample'}));
  const ratio=kind==='journalShareSquare'?'1:1':kind==='journalShareLandscape'?'4:3':'3:4',doc=journalModel.makeJournal([0,1].map(i=>({id:'p'+i,src:(journalReview||process.env.BIRD_BUNDLED_PHOTOS)?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'片段 '+(i+1),sample:true,selected:true})),demoJournal.title,ratio);context.journalDocument=doc;const previewWidth=Math.min(82,(width-78)*.32,height*.108*(doc.width/doc.height),88*(doc.width/doc.height)),previewHeight=previewWidth/(doc.width/doc.height);
  data={...journal,homeHeight:Math.max(0,height-154),homeCompact:height-154<560,homeTiny:height-154<340,resumeRow:rows[1],view:'home',libraryRows:rows,deckIndex:1,deckSlots:rows.map((row,index)=>({...row,index,slot:index-1})),libraryTotal:3,deckThumbnails:{sample0:'projection:journal',sample1:'projection:journal',sample2:'projection:journal'},headerHeight:88,paperCloudHeight:310,paperVisualId:['journalArmed','journalDelete','journalUp','journalUpEarly'].includes(kind)?'sample1':'',paperPhase:['journalArmed','journalDelete','journalUp','journalUpEarly'].includes(kind)?'armed':'',paperArmedId:['journalArmed','journalDelete','journalUp','journalUpEarly'].includes(kind)?'sample1':'',paperDragStyle:kind==='journalDelete'?'transform:translateY(80px) rotate(2deg) scale(.54);opacity:.42':kind==='journalUp'?'transform:translateY(-70px) rotate(-2deg) scale(.56);opacity:1':'',paperFog:kind==='journalUp'?1:kind==='journalUpEarly'?.01:0,paperDragDown:kind==='journalDelete',paperDragUp:kind==='journalUp'||kind==='journalUpEarly',paperDragProgress:['journalUp','journalDelete'].includes(kind)?1:kind==='journalUpEarly'?.2:0,paperDragAction:kind==='journalDelete'?'delete':kind==='journalUp'?'share':'',libraryToolsOpen:kind==='libraryTools',filterOpen:kind==='libraryFilter',filterTitle:'手帐排序',filterOptions:['最近修改','创建时间'],filterSelected:0,calendarOpen:kind==='libraryCalendar'||kind==='calendarDay',calendarFrom:'2026-11-03',calendarTo:kind==='calendarDay'?'2026-11-03':'2026-11-14',shareBitmap:kind.startsWith('journalShare')?'projection:journal':'',shareOpen:kind.startsWith('journalShare'),shareId:demoJournal.id,shareTitle:demoJournal.title,shareRatio:ratio,sharePageCount:3,sharePreviewWidth:previewWidth,sharePreviewHeight:previewHeight,sharePreview:thumbnail.journalThumbnail(doc,previewHeight)};
  if(kind==='journalShareGesture')Object.assign(data,{shareFromGesture:true,paperVisualId:'sample1',paperPhase:'hidden'});
 }else if(kind==='comparisonPage'){
  path='field/compare/index';const p=projectPage(path,{...defaults(path),ids:['duck','crane'],candidates:['duck','crane'],subject:{src:journalFixturePhotos[0],box:null}},width,height,'resizeColumns');data=p.data;context.columnWidth=data.columnWidth;context.headerTitle='鸟种对比';
 }else if(kind==='dailyQuiz'){
  path='field/daily-quiz/index';data={...defaults(path),active:true,quiz:{day:'2026-11-30',question:'观察水鸟时，怎样做更合适？',options:['保持距离，安静观察','靠近巢穴拍摄','追逐起飞的鸟群'],choice:null},selected:0};context.headerTitle='每日观鸟问答';context.pageStyle='padding-top:88px';
 }else if(['mapIdle','mapLocating','mapFilter','mapPerspective'].includes(kind)){
  path='travel/components/field-map/index';const panes=model.mapPanes(width,height-88-80);data={...defaults(path,true),...panes,nativeActive:true,headerHeight:88,rotate:kind==='mapPerspective'?36:0,skew:kind==='mapPerspective'?40:0,locating:kind==='mapLocating',filterOpen:kind==='mapFilter',filterField:'scope',filterTitle:'显示哪些观察',filterOptions:['公开与我的','公开鸟讯','我的观察与收藏'],filterSelected:0};tab=true;
 }else if(['discovery','forum','forumMine','forumBookmarks','forumEmpty','forumError','compose','composePhotos','postWriting','drafts'].includes(kind)){
  path='pages/community/index';tab=kind!=='drafts';data={...feed,view:kind==='drafts'?'drafts':'feed',moreOpen:kind==='discovery',feedTab:kind==='forumMine'?'mine':kind==='forumBookmarks'?'bookmarks':'all',feedTabIndex:kind==='forumMine'?1:kind==='forumBookmarks'?2:0,remotePosts:posts.map((post,index)=>index?post:{...post,poll:{total:12,result:null,candidates:[]}}),feedHeight:height-88-(kind==='drafts'?0:66),draftDeckHeight:Math.min(516,Math.max(66,height-88-(height-88<340?80:138))),draftCompact:height-88<520,draftTiny:height-88<340,draftCount:1,draftRows:[{id:'draft',title:'这只鸟还没认出来，求大家帮忙看看',excerpt:'还不确定是什么鸟，想请鸟友帮忙鉴定。',created:'2026-11-27 09:27',modified:'2026-11-27 23:40',count:2,cover:'/assets/samples/field-0.png'}]};
 }else if(['profile','settings','places'].includes(kind)){
  path=kind==='settings'?'personal/settings/index':'pages/profile/index';tab=kind!=='settings';data={...profile,view:kind,pageTitle:kind==='settings'?'设置与缓存':kind==='places'?'收藏地点':'羽迹',name:'林间散步',communityActive:true,communityHandle:'forest_walk',communityName:'林间散步',communityAvatar:'/assets/avatars/finch.png',observationCount:23,speciesCount:8,favoriteCount:5,storageKB:736,cacheInfo:{files:14,kilobytes:486,entries:15,protectedFiles:0},writingStatus:'手机写作服务尚未上线，请维护者更新业务服务与写作路由。你的文字和照片仍保留，出行服务可独立使用。',savedPlaces:[{id:'park',name:'上海迪士尼乐园',address:'上海市浦东新区川沙镇',dateLabel:'2026-11-27 23:40'}]};
  if(kind==='profile'){
    data.identity='ready';data.handle='forest_walk';data.bio='在河岸和树林里，记下每一次相遇。';
    data.showcase={layout:{landscape:'woodland',theme:'forest',focus:25,tags:['湿地观鸟','鸟类摄影'],status:'正在观鸟'},coverImage:'',items:[{id:'water',title:'清晨，水岸的第一只鸟',date:'2026-11-27',image:'/assets/covers/waterside.jpg'}]};
    data.gallery=[{id:'field',name:'林间观察',path:'/assets/covers/woodland.jpg',kind:'photo'},{id:'water',name:'水岸观察',path:'/assets/covers/waterside.jpg',kind:'photo'}];
  }
 }else if(['inbox','groups','chat','chatEmpty','friends'].includes(kind)){
  path='field/social/index';data={...social,pageTitle:kind==='inbox'?'私信与通知':kind==='friends'?'我的鸟友':['chat','chatEmpty'].includes(kind)?'林间散步':'观鸟群聊',screen:kind==='chatEmpty'?'chat':kind,chatTop:88,chatHeight:height-88,active:true,ready:true,registered:true,self:'me',id:'peer',account:{nickname:'我',handle:'forest_reader',avatar:'owl'},member:{profile:{nickname:'林间散步',avatar:'finch'},canMessage:true},inbox:[{peer:'peer',profile:{nickname:'林间散步',avatar:'finch'},unread:3,body:'明天一起去湖边看看吗？',timeLabel:'2026-11-27 23:40'}],friendTab:'incoming',incoming:[{id:'friend',nickname:'清晨观鸟',handle:'morning_birds',avatar:'finch'},{id:'friend2',nickname:'林间散步',handle:'forest_walk',avatar:'leaf'}],groups:[{id:'group',name:'校园观鸟小队',unread:2}],activity:[{id:'reply',post:'post',nickname:'清晨观鸟',body:'可以先看看头顶和脸颊的颜色。',timeLabel:'2026-11-27 23:35'}],lines:[{id:'one',sender:'peer',body:'明天一起去湖边看看吗？',timeLabel:'23:40'},{id:'two',sender:'me',body:'好，我们先看看天气，再决定出发时间。',timeLabel:'23:41'}],text:'我带望远镜'};if(kind==='chatEmpty'){data.lines=[];data.text='';}
 }else if(kind==='journalAI'||kind==='emptyHistory'){
  path='journal/editor/index';data={...journal,ai:kind==='journalAI',aiHistoryOpen:kind==='emptyHistory',view:'editor',doc:structuredClone(demoJournal),prompt:'我在湖边观察了一会儿，想写得自然简短，保留自己拿不准的地方。',aiPhotos:[{id:'one',src:'/assets/samples/field-1.png',label:'照片 1（正中）',selected:true}],aiPhotoCount:1,aiTargetLabel:'新增文字框',aiSelectedAvailable:false,error:'手机写作服务尚未上线，原稿仍保留。'};
 }else if(['pollOpen','pollSearch'].includes(kind)){
  path='field/hub/index';context.search=kind==='pollSearch';data={...hub,screen:'record',id:'poll',pollOpen:true,pollSelection:'duck',pollSelectionName:'鸳鸯',record:{...posts[0],id:'poll',channel:'post',visibility:'public',poll:{total:12,mine:'duck',owner:true,result:null,candidates:[{id:'duck',name:'鸳鸯',votes:8},{id:'sparrow',name:'树麻雀',votes:4}]}},recordGallery:[],replyThreads:[]};
 }else if(kind==='bookmarks'){
  path='field/hub/index';data={...hub,screen:'bookmarks',items:[{id:'saved',title:'这两只鸟，你会看哪里来区分？',body:'在湖边观察了一会儿，想听听大家的辨识依据。这里保留对不确定鸟种的描述。',image:'/assets/samples/field-1.png',channel:'post',source:'羽迹社区',date:'2026-11-27'}]};
 }else if(kind==='singleSighting'){
  path='travel/components/field-map/index';const panes=model.mapPanes(width,height-88-80);data={...defaults(path,true),...panes,...model.recordPane(panes.sheetHeight,panes.sheetHeaderHeight,1,false),nativeActive:true,headerHeight:88,listOpen:true,listTotal:1,recordOrder:'recent',selected:[{id:'duck',speciesName:'丑鸭',speciesId:'duck',placeName:'北京',date:'2017-02-20',source:'iNaturalist · GBIF'}]};tab=true;
 }else if(['cameraIdle','cameraCapture','cameraBurst','cameraExpired','cameraAudio','cameraTools'].includes(kind)){
  path='pages/identify/index';data={...camera,height:height-88-80,demo:true,cameraReady:true,mode:'wait',cameraShort:height<700,captureCard:{id:'photo',path:'/assets/samples/field-1.png',title:'照片已保存',pixels:'3072 × 4096 px',status:'正在识别这张原图 · 可继续拍摄'},bufferStatus:kind==='cameraExpired'?'已选出2张片段线索 · 可复核或丢弃':'已保留快门前线索 · 正在取样后5秒',captureBurst:kind==='cameraBurst',captureRemaining:3,bufferCount:kind==='cameraExpired'?2:0,paused:kind==='cameraExpired'};tab=true;
 }else if(kind==='publish'){
  path='field/hub/index';data={...hub,screen:'publish',photo:'/assets/samples/field-1.png',body:'湖边见到两只小鸟，想听听大家的判断。',title:'今天在清华园的一次发现',draft:{speciesName:'树麻雀',date:'2026-11-28',place:'荷清园',point:{latitude:40,longitude:116.3}},post:true,map:true,sharePhoto:true};
 }else if(kind==='reviewCompare'){
  path='field/compare/index';data={...defaults(path),ids:birds.slice(0,3).map(b=>b.id),candidates:birds.slice(0,3).map(b=>b.id),subject:{src:journalFixturePhotos[0],box:{x1:.15,y1:.2,x2:.8,y2:.85}}};global.wx={getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:projectedStatusHeight,safeArea:{top:24,left:0,right:width,bottom:height-projectedSafeBottom,width,height:height-projectedSafeBottom-24}}),getMenuButtonBoundingClientRect:()=>(projectedCapsule(width))};const def=definitionCache.get(path),p={data,setData(v){Object.assign(this.data,v);}};def.resizeColumns.call(p);data=p.data;
 }else if(kind==='review'||kind.startsWith('review')){
  path='pages/identify/index';const audio=kind==='reviewAudio'||kind==='reviewAudioResult'||kind==='reviewBothAudio',video=kind==='reviewVideo',unknown=kind==='reviewUnknown',mediaKind=audio?'audio':video?'video':'photo';
  const candidates=[{rank:1,name:'树麻雀',scientificName:'Passer montanus',speciesId:'sparrow',score:.72,scoreText:'0.72',scoreType:audio?'birdnet_confidence':'relative_similarity',mapped:true},{rank:2,name:'麻雀',scientificName:'Passer domesticus',speciesId:null,score:.21,scoreText:'0.21',scoreType:audio?'birdnet_confidence':'relative_similarity',mapped:false}];
  const result={analysisId:'layout-fixture',kind:audio?'audio':'photo',state:unknown?'unknown':'candidate',reason:unknown?'no_bird_detected':'layout_fixture',example:false,candidates:unknown?[]:candidates,model:{name:audio?'BirdNET · 布局样本':'视觉候选 · 布局样本',backend:'layout-fixture'},subjects:audio||unknown?[]:[{rank:1,state:'candidate',reason:'layout_fixture',box:{x1:.12,y1:.15,x2:.85,y2:.9},candidates}]};
  const asset={id:'photo',name:audio?'湖边录音.m4a':video?'湖边片段.mp4':'湖边的观察照片.jpg',kind:mediaKind,path:audio?'layout-audio.m4a':video?'layout-video.mp4':journalFixturePhotos[0],included:!video,selected:!video,status:'待复核',sample:false};
  const analysis=['review','reviewAudioResult','reviewUnknown','reviewBoth','reviewBothAudio'].includes(kind)?result:null;
  data={...camera,view:'review',pageVisible:true,imagePath:asset.path,currentName:asset.name,mediaKind,source:'album',currentId:asset.id,importMode:audio?'audio':'media',birdName:analysis&&!unknown?'树麻雀':'',notes:'枝头停了一会儿，先记下自己的观察。',assets:[asset],analysis};
  if(['reviewBoth','reviewBothAudio'].includes(kind)){const photo={...asset,id:'paired-photo',kind:'photo',name:'湖边的观察照片.jpg',path:journalFixturePhotos[0],analysis:{...result,kind:'photo',model:{name:'视觉候选 · 布局样本',backend:'layout-fixture'}}},audioAsset={...asset,id:'paired-audio',kind:'audio',name:'湖边的录音.m4a',path:'layout-audio.m4a',analysis:{...result,kind:'audio',subjects:[],model:{name:'BirdNET · 布局样本',backend:'layout-fixture'}}};Object.assign(data,{importMode:'both',assets:[photo,audioAsset],currentId:audio?'paired-audio':'paired-photo',imagePath:audio?audioAsset.path:photo.path,currentName:audio?audioAsset.name:photo.name,analysis:audio?audioAsset.analysis:photo.analysis});Object.assign(data,require(resolve(root,'.test-build/services/media-review.js')).pairedEvidence(data.assets,'both',data.currentId));}
  if(kind==='reviewBatch')Object.assign(data,{batching:true,batchProgress:'正在分析 1 / 3',assets:[asset,{...asset,id:'second',name:'第二张照片.jpg',path:journalFixturePhotos[1]},{...asset,id:'third',name:'第三张照片.jpg',path:journalFixturePhotos[2]}]});
  if(kind==='reviewNotes')Object.assign(data,{contextOpen:true,placeName:'荷清园附近',observedDate:'2026-11-29',observedTime:'07:30'});
  if(kind==='reviewError')data.error='识别服务暂时未能连接，原素材和笔记仍保留。可以稍后重试。';
  if(kind==='reviewSaved')Object.assign(data,{imagePath:'',assets:[],savedDraft:{id:'layout-saved',path:journalFixturePhotos[0],birdName:'待鉴定',notes:'已经私人保留的观察',mediaKind:'photo'}});
 }else if(kind==='import'||kind==='importAudio'){
  path='pages/identify/index';data={...camera,view:'import',importKind:kind==='importAudio'?'audio':'gallery',assets:[]};
 }else{
  path='travel/trip/index';const brief={headline:'先沿湖边步道观察，再走入林缘。',reasons:['距出发地较近，水域和林缘可以连起来走。','留出时间安静观察，避免反复换点。'],watchFor:['留意水面和低枝的活动。','尚未确认鸟种时保留疑问。'],preparation:['带望远镜、保暖外套和水。'],uncertainty:['历史鸟讯只供参考，当天能否遇见仍需现场观察。']};data={...trip,showHistory:kind==='tripHistory',historyRows:[{id:'trip1',question:'周末在北京附近，想找能观察水鸟的地方',place:'当前地图中心 · 北京一带',updated:'2026-11-28 03:20',date:'2026-11-28',conditions:'2小时 · 30公里 · 所有鸟种',excerpt:'先沿湖边步道观察，再走入林缘，留出时间安静观察。',turns:3}],regionLabel:'北京一带',point:{latitude:40,longitude:116.3},place:'当前地图中心',date:'2026-11-27',windowLabel:'2026-11-27 09:00 至 11:00',filterOpen:kind==='tripControls',filterTitle:'出发时间',filterOptions:trip.times,filterSelected:7,sections:advice.adviceSections(brief),answer:kind==='tripSetup'?null:{brief,model:'qwen-plus',referenceMap:[],visits:[],sources:[],communityCards:[],guideCards:[],stops:[],parks:[],stages:[{time:'09:00',action:'沿湖边步道观察水面'},{time:'10:00',action:'进入林缘，留意树枝间的活动'}],weatherCards:[{id:'weather',area:'所选区域',available:true,hours:[{hour:'09:00',temp:3,wind:2,rain:0},{hour:'10:00',temp:5,wind:3,rain:0}]}]}};
 }
 if(!actionReplay&&(path==='pages/community/index'||path==='pages/identify/index')){
   global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:projectedStatusHeight,safeArea:{bottom:height-(profileWindow?.safeBottom||0)}}),getMenuButtonBoundingClientRect:()=>(projectedCapsule(width))};
   if(path==='pages/community/index'){
     if(['compose','composePhotos','postWriting'].includes(kind)){data.view='compose';tab=false;Object.assign(data,{title:'湖边的一次相遇',body:'今天沿着湖边走了一会儿，想记下看见的颜色和停留的位置。还拿不准鸟种，准备和鸟友一起看看。',draftStatus:'已保存在本机'});if(kind!=='compose'){data.attachments=[{id:'photo-one',kind:'photo',path:journalFixturePhotos[0],label:'湖边相遇'},{id:'photo-two',kind:'journal',path:journalFixturePhotos[1],label:'第 3 页 · 冬日来客'},{id:'photo-three',kind:'photo',path:journalFixturePhotos[2]||journalFixturePhotos[0],label:'飞过湖面'}];Object.assign(data,{activeAttachment:'photo-one',activeKind:'photo',image:journalFixturePhotos[0],composeMediaIndex:0});}if(kind==='postWriting')Object.assign(data,{writingOpen:true,writingPhotos:[{id:'photo-one',path:journalFixturePhotos[0],label:'照片 1',selected:true}],writingPhotoCount:1});}
     if(kind==='forumEmpty')data.remotePosts=[];
     if(kind==='forumError'){data.remotePosts=[];data.error='讨论暂时未能加载，已有草稿仍保留。';}
     const def=definitionCache.get(path),p={data,setData(v){Object.assign(this.data,v);}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);p.resizeFeed();if(kind==='forum')Object.assign(data,{latestDraftId:'local',latestDraftTitle:'湖边的第一声鸟鸣'});
     if(reviewKind==='flock'){
       const dy=Number(process.env.BIRD_REVIEW_PULL_PX||64);
       if(!Number.isFinite(dy)||dy<1)throw Error('Expected a positive pull distance');
       p.pulling({detail:{dy}});
       if(!process.env.BIRD_REVIEW_PULL_PX)Object.assign(data,{refreshing:true});
     }
     if(reviewKind.startsWith('journalPicker')){
       p._journalDocuments=['湖边的一天','飞羽集','冬日来客 · 浅滩上的小鸟和它们的影子'].map((title,i)=>({id:'book'+i,title}));
       data.openedBooks=reviewKind==='journalPickerOpen'?['book0']:[];
       data.journalPicker=true;data.sheetHeights={community2:Math.min(332,height*.43)};
       p.updateBookChoices(p._journalDocuments.flatMap(({id:bookId},i)=>Array.from({length:i?2:6},(_,n)=>({id:bookId+n,bookId,number:n+1,title:'第 '+(n+1)+' 页',selected:!i&&n===0&&!!data.openedBooks.length,cover:'/assets/samples/field-'+(n%2)+'.png'}))));
     }
     if(data.view==='compose')for(const item of data.attachments){try{const name=item.path.startsWith('file://')?fileURLToPath(item.path):resolve(root,'miniprogram','.'+item.path),buffer=readFileSync(name),meta=require(resolve(root,'.test-build/services/photo-metadata.js')).parsePhotoMetadata(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength)),size=meta.camera.resolution?.match(/^(\d+) × (\d+)/);if(size)p.composePhotoLoaded({currentTarget:{dataset:{id:item.id,path:item.path}},detail:{width:Number(size[1]),height:Number(size[2])}});}catch{}}data=p.data;data.headerHeight=data.forumHeaderHeight;data.feedIndicatorStyle=require(resolve(root,'.test-build/services/elastic-tabs.js')).elasticTabStyle(data.feedTabIndex,data.feedTabIndex,3,true);
     if(studioReview&&data.view==='feed')data.remotePosts=data.remotePosts.map((post,i)=>({...post,gallery:[{image:journalFixturePhotos[i%4],kind:'photo'}]}));
   }else{
     if(kind==='cameraIdle'){data.captureCard=null;data.bufferStatus='';data.mode='quick';}
     if(kind==='cameraAudio')Object.assign(data,{focus:'audio',focusIndicatorStyle:require(resolve(root,'.test-build/services/elastic-tabs.js')).elasticTabStyle(1,1,2,true),clueCollapsed:false,zoomOpen:false,captureCard:null,bufferStatus:''});
     if(kind==='cameraTools')Object.assign(data,{zoomOpen:true,clueCollapsed:false,expanded:true,help:true});
     const box=require(resolve(root,'.test-build/services/layout.js')).layout(data.view!=='live');data.headerHeight=box.headerHeight;Object.assign(data,require(resolve(root,'.test-build/services/media-review.js')).mediaReviewLayout(width,height-box.headerHeight),{mediaHeaderHeight:box.headerHeight});
     Object.assign(data,require(resolve(root,'.test-build/services/capture-workspace.js')).captureWorkspace(box.width,box.height),{height:box.height,cameraShort:box.height<380});if(data.view==='live'&&!['cameraAudio','cameraTools','identifyTarget','identifyControls','identifyLongCandidate','identifyNoBird','identifyUnavailable'].includes(kind))Object.assign(data,{clueCollapsed:!data.captureSplit,expanded:data.captureSplit});
     if(kind==='identifyLive'&&process.env.BIRD_SHUTTER_ONLY)Object.assign(data,{mode:'wait',liveActive:false,liveTracks:[],bufferReady:false,bufferCount:0,modeIndicatorStyle:'left:50%;width:50%'});
     if(kind==='identifyLive')data.liveTracks=data.liveTracks.map(t=>({...t,labelText:t.labelText||t.label}));
   }
 }
 if(studioReview&&path==='field/hub/index'&&kind==='publish')data.photo=journalFixturePhotos[0];
 if(['pages/journal/index','journal/editor/index'].includes(path)&&!kind.startsWith('journalReplay')){
   const definition=definitionCache.get('journal/editor/index'),p={data,setData(v){Object.assign(this.data,v);}};
   for(const [k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
   global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:projectedStatusHeight,pixelRatio:profileWindow?.dpr||2,safeArea:{bottom:height-(profileWindow?.safeBottom||0)}}),getMenuButtonBoundingClientRect:()=>(projectedCapsule(width)),getStorageSync:key=>key.startsWith('bird-assistant.journal.preview.v1.')?context.journalDocuments?.[key.slice('bird-assistant.journal.preview.v1.'.length)]||'':''};
   if(data.view==='setup')p._catalog=data.assets;
   p.resizeEditor();
   if(data.view==='home'){
     if(kind==='journalEmpty'){data.libraryRows=[];data.libraryTotal=0;data.resumeRow=null;}
     if(kind==='journalPending')data.deckThumbnails={};if(kind==='journalMissingPreview'){data.deckThumbnails.sample0='';delete context.journalDocuments.sample0;data.previewErrors={sample0:true};}
     if(kind==='journalFirst')data.deckIndex=0;if(kind==='journalLast')data.deckIndex=2;
     p.projectDeck();context.proofPaperWidth=p.data.deckPaperWidth;clearTimeout(p._thumbTimer);if(kind!=='journalPending')data.deckReady={...data.deckThumbnails};
     if(kind==='journalMore')Object.assign(data,{filterOpen:true,filterField:'journalMore',filterTitle:'手帐操作',filterOptions:['分享手帐','重命名','删除手帐'],filterSelected:-1});
   }
   data=p.data;
 }
 if(path==='field/hub/index'){
   const def=definitionCache.get(path),p={data,setData(v){Object.assign(this.data,v);}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
   global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:projectedStatusHeight,safeArea:{top:24,left:0,right:width,bottom:height-projectedSafeBottom,width,height:height-projectedSafeBottom-24}}),getMenuButtonBoundingClientRect:()=>(projectedCapsule(width))};p.resizeChrome();if(data.screen==='species'){const tabIndex=['identity','places','posts'].indexOf(data.tab);data.speciesTabStyle=require(resolve(root,'.test-build/field/services/species-motion.js')).speciesUnderlineStyle(tabIndex,tabIndex,true);}data=p.data;data.headerHeight=data.hubHeaderHeight;
 }
 if(process.env.BIRD_RECOVERY_EMPTY&&kind==='notesList')Object.assign(data,{count:0,rows:[],tags:[],folders:[],trash:false,folder:'',tag:'',query:''});
 // Review filled/on and outline/off reactions through the actual template bindings.
 if(process.env.BIRD_LAYOUT_REACTIONS==='selected'){
   if(path==='pages/community/index')data.remotePosts=data.remotePosts.map((post,i)=>({...post,liked:i%2===0,favorited:i%2===0}));
   if(path==='field/hub/index'&&data.record)data.record={...data.record,liked:true,bookmarked:true};
   if(data.replyThreads)data.replyThreads=data.replyThreads.map((thread,i)=>({...thread,root:{...thread.root,liked:i%2===0},children:thread.children.map((child,j)=>({...child,liked:j%2===0}))}));
 }
 if(path==='field/social/index'&&!personalReview){const p=projectPage(path,data,width,height,'resizeSocial');data=p.data;data.headerHeight=data.socialHeaderHeight;}
 if(path==='pages/profile/index'&&!personalReview){const p=projectPage(path,data,width,height,'resizeProfile');data=p.data;data.headerHeight=data.profileHeaderHeight;}
 if(followup0461){
  if(path==='field/hub/index'&&data.screen==='record'&&Array.isArray(data.record?.replies)){
   const expanded=kind==='threadedPostExpanded'?{r1:6}:{};const view=require(resolve(root,'.test-build/field/services/reply-window.js')).replyWindow(data.record.replies,10,expanded);Object.assign(data,{expandedThreads:expanded,replyThreads:view.threads,replyRootsRemaining:view.remaining,replyRootTotal:view.total});
   if(reviewKind==='replyAttachment')Object.assign(data,{replyImages:[journalFixturePhotos[0]],body:'补充一张今天拍到的照片，同一位置，可以对照确认一下。'});
  }
  if(path==='field/hub/index'&&data.screen==='library'){
   const motion=require(resolve(root,'.test-build/field/services/library-motion.js'));data.atlasCover='waterside';const index=Math.max(0,data.atlas.index.findIndex(item=>item.id===data.atlasActive));data.atlasRailStyle=motion.libraryIndicator(index,index,true,true);
   if(reviewKind==='libraryMotion')Object.assign(data,{guideShelf:'recent',atlasTabStyle:delivery0489?motion.libraryJellyStyle(motion.libraryJelly(0,2,3,0)):motion.libraryIndicator(0,2),...(delivery0489?{atlasTabMotion:'atlas-jelly-h-a'}:{})});
   if(reviewKind==='libraryRailMotion'||reviewKind==='librarySettled')Object.assign(data,{atlasActive:data.atlas.index[Math.min(2,data.atlas.index.length-1)]?.id,atlasRailStyle:delivery0489&&reviewKind==='libraryRailMotion'?motion.libraryJellyStyle(motion.libraryJelly(0,Math.min(2,data.atlas.index.length-1),data.atlas.index.length,0),true):motion.libraryIndicator(0,2,true,reviewKind==='librarySettled'),...(delivery0489&&reviewKind==='libraryRailMotion'?{atlasRailMotion:'atlas-jelly-v-a'}:{})});
  }
  if(!actionReplay&&path==='travel/trip/index'&&!kind.startsWith('tripLocation')&&!kind.startsWith('tripCandidate'))Object.assign(data,{place:'北京市海淀区 · 颐和园东宫门',regionLabel:'北京市海淀区 · 颐和园东宫门'});
 }
 // Optional focused projection executes the production help handler and themed dialog renderer.
 if(delivery0463&&process.env.BIRD_DELIVERY_HELP==='1'&&kind==='finderDensity'){
  const dialogs=require(resolve(root,'.test-build/services/app-dialogs.js'));let dialog;const host=dialogs.bindAppDialogs(value=>dialog=value);host.show();let definition;global.Component=value=>definition=value;const file=resolve(root,'.test-build/travel/components/bird-finder/index.js');delete require.cache[require.resolve(file)];require(file);definition.methods.explainMode.call({data:{mode:'density'}});context.overlay={...defaults('components/field-overlay/index',true),visible:true,dialog};host.hide();
 }
 if(delivery0462){
  const metrics=projectedMetrics(width,projectedActualHeight);
  if(path==='travel/components/field-map/index'){
   if(kind==='mapBFiltersOpen'&&data.compact)data.filtersExpanded=true;
   if(!actionReplay)Object.assign(data,model.mapPanes(width,height-metrics.headerHeight-66-projectedInsets(width,height).safeBottom,!!data.filtersExpanded),{headerHeight:metrics.headerHeight});if(kind==='mapBSearch')data.searchHeight=model.speciesResultsHeight(data.matches.length,false,model.speciesResultsSpace(data.mapHeight,data.toolbarHeight,data.tiny));
   if(kind==='mapBRecords'&&!data.wide)Object.assign(data,model.recordPane(data.sheetHeight,data.sheetHeaderHeight,data.selected.length,false,false));
   if(context.finder)context.finder.height=data.mapHeight;}
  if('hubHeaderHeight' in data)data.hubHeaderHeight=metrics.headerHeight;
  if(context.overlay?.note?.expanded&&!delivery096Kinds.includes(kind)){const service=require(resolve(root,'.test-build/services/floating-note.js')),overlay=context.overlay,view={width,height,top:metrics.headerHeight,bottom:90+projectedSafeBottom,compactBottom:projectedSafeBottom,keyboard:overlay.keyboardOpen?(projectedProfile.ime||Math.min(300,height*.4)):0},b=service.noteBounds(view,true,{width:overlay.noteWidth,height:overlay.noteHeight});Object.assign(overlay,{x:Math.max(b.minX,Math.min(b.maxX,overlay.x)),y:Math.max(b.minY,Math.min(b.maxY,overlay.y)),noteWidth:b.width,noteHeight:b.height,panelBodyHeight:Math.max(0,b.height-146),panelTextHeight:Math.max(64,b.height-204),panelMaxY:b.maxY});}
 }
 if(delivery0489&&delivery089Kinds.includes(kind)&&path!==(kind.startsWith('picker')?'field/picker/index':'field/cloud-vault/index'))throw Error('Incorrect whole-app fixture route '+kind+' '+path);
 // Static fixtures choose their mode directly instead of executing Page handlers.
 // Derive the matching resting indicator with the production helper; action traces keep their real transition state.
 if(!actionReplay&&!captureReplay){
  const elastic=require(resolve(root,'.test-build/services/elastic-tabs.js')).elasticTabStyle;
  if(['photoAssistant','photoRetry','photoClear'].includes(reviewKind))Object.assign(data,{aiCreation:true,aiPhotos:[0,1,2,3].map(i=>({id:'p'+i,src:process.env.BIRD_BUNDLED_PHOTOS?journalFixturePhotos[i]:'/assets/samples/field-'+i%2+'.png',label:'照片 '+(i+1),selected:reviewKind!=='photoClear'})),aiPhotoCount:reviewKind==='photoClear'?0:4,sheetHeights:{journal0:Math.max(170,height*.68)},aiRetry:reviewKind==='photoRetry',aiScroll:reviewKind==='photoRetry'?'ai-validation':'',error:reviewKind==='photoRetry'?'这次生成的内容未通过检查。原稿和所选照片都已保留，可简化排版重试。反馈编号 journal-abc12345-photo1':''});
  if(path==='journal/editor/index'&&data.ai){const index=data.aiMode==='adjust'?1:0;data.aiModeIndicatorStyle=elastic(index,index,2,true);}
  if(path==='journal/editor/index'&&data.selected?.type==='text'){const index=require(resolve(root,'.test-build/journal/editor/index.js')).textPositionIndex(data.selected.flowPosition),align=Math.max(0,['left','center','right'].indexOf(data.textFormat?.textAlign||'left'));data.textPositionIndicatorStyle=elastic(index,index,5,true);data.textAlignIndicatorStyle=elastic(align,align,3,true);}
  if(path==='pages/identify/index'){
   const mode=data.mode==='wait'?1:0,source=data.importKind==='audio'?1:0,scope=['media','audio','both'].indexOf(data.importMode);
   Object.assign(data,{modeIndicatorStyle:elastic(mode,mode,2,true),sourceIndicatorStyle:elastic(source,source,2,true),scopeIndicatorStyle:elastic(Math.max(0,scope),Math.max(0,scope),3,true)});
   const parts=require(resolve(root,'.test-build/services/media-review.js')).fileNameParts;
   if(data.assets)data.assets=data.assets.map(a=>({...a,...parts(a.name||'')}));
  }
 }
 if(path==='journal/storage/index'&&data.previewImage){
  const src=data.previewImage,file=src.startsWith('file:')?fileURLToPath(src):resolve(root,'miniprogram','.'+src),bytes=readFileSync(file),dimensions=require(resolve(root,'.test-build/services/photo-metadata.js')).parsePhotoMetadata(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)).camera.resolution?.match(/(\d+) × (\d+)/);if(!dimensions)throw Error('Missing storage fixture dimensions');const p=projectPage(path,data,width,height,'resize');p._active=true;p.previewPhotoLoaded?.({currentTarget:{dataset:{path:src}},detail:{width:Number(dimensions[1]),height:Number(dimensions[2])}});data=p.data;
 }
 // Match bindTheme on the live page even for older fixtures that omit theme fields.
 Object.assign(data,projectedTheme());
 if(context.overlay)Object.assign(context.overlay,projectedTheme());
 if(kind==='notesKeyboard')data.reviewKeyboard=projectedProfile.ime||Math.min(300,height*.4);
 if(kind==='dialogKeyboard'||kind==='notesKeyboard')context.visibleHeight=height-data.reviewKeyboard;
 // Keep the in-flight drag. The resting bounds above intentionally clamp ordinary notes.
 if(context.overlay&&['notesDragging','notesMagnet'].includes(kind)){
  context.overlay.dragging=true;
  context.overlay.x=-context.overlay.noteWidth*(kind==='notesDragging'?.12:.26);
 }
 if(!actionReplay&&path==='personal/settings/index'){
  const format=definitionCache.get(path).cacheSizeLabel;
  data.cacheInfo={files:30,entries:30,kilobytes:15494};
  data.cacheSize=format(data.cacheInfo.kilobytes);data.guideSize=format(data.guideCacheInfo?.kilobytes||0);data.avatarSize=format(data.displayCacheInfo?.kilobytes||0);
 }
 // Changed-content states used for the cross-route interaction review.
 if(!actionReplay&&context.finder&&path==='travel/components/field-map/index'){
   const f=context.finder;
   projectPage('travel/components/bird-finder/index',f,width,height,'fit',true);
   if(reviewKind==='finderFolded'||reviewKind==='finderMap')Object.assign(f,{originLabel:'地图中心',topFolded:true,resultsFolded:reviewKind==='finderMap'});
 }
 if(reviewKind==='journalUndo')data.undoJournalKey='fixture';
 if(reviewKind==='journalConfirm'){
   Object.assign(data,{paperPhase:'hidden',paperVisualId:data.deckCurrent?.id,paperDragStyle:'opacity:0',uiOverlayOpen:true});
   const overlay={...defaults('components/field-overlay/index',true),...projectedTheme(),visible:true,dialog:{kind:'modal',id:10,danger:true,showCancel:true,title:'删除手帐？',content:'「湖边的一天」将移入回收站，可稍后恢复。',cancelText:'取消',confirmText:'删除'}};
   context.overlay=projectPage('components/field-overlay/index',overlay,width,height,'fitDialog',true).data;
 }
 if(reviewKind==='identifyScrub')Object.assign(data,{rulerDragging:true,zoom:3.6,zoomText:'3.6',zoomShift:-Math.log2(3.6)*data.zoomOctave});
 if(reviewKind==='chatReactions'||reviewKind==='groupReactions'){
   const {messagePopover,chatReactions}=require(resolve(root,'.test-build/field/services/chat-ui.js'));
   const pose=messagePopover(null,width,height,data.socialHeaderHeight,false,false);
   Object.assign(data,{messageMenuOpen:true,messageMenuMode:'actions',messageActionId:'1',chatFeatures:{...data.chatFeatures,reactions:true,replies:true},reactionChoices:chatReactions,messageMenuStyle:'left:'+pose.left+'px;top:'+pose.top+'px;width:'+pose.width+'px'});
 }
 if(reviewKind==='draftsMultiple'){data.draftCount=3;data.draftRows=[...data.draftRows,{...data.draftRows[0],id:'other'},{...data.draftRows[0],id:'third'}];}
 if(reviewKind==='draftsText')Object.assign(data.draftRows[0],{cover:'',count:0,excerpt:'傍晚，沼泽边的树梢上停着一只猛禽。'});
 if(reviewKind==='forumPending')Object.assign(data.remotePosts[0],{status:'pending',restricted:true,heldImages:2,image:'',gallery:[],poll:null});
 if(reviewKind==='forumLoading')Object.assign(data,{feedLoading:true,remotePosts:[]});
 if(reviewKind==='feedFlip'||reviewKind==='feedFlipped'){
   const first=data.remotePosts[0];Object.assign(first,{memberId:'peer',anonymous:false,gallery:[{image:journalFixturePhotos[0]}],flipHeight:Math.round((width-54)*.75),photoInfo:metadata.photoInfo({focalLength:'300 mm',aperture:'f/4',shutter:'1/500 s',iso:'400'})});
   context.photoBack=reviewKind==='feedFlipped';
 }
 if(reviewKind==='replyPicture'){
    data.record.pinnedReply=null;
    const child=data.replyThreads[0].children[0];Object.assign(child,{gallery:[{image:'/assets/companion/warbler.png'}],mediaCount:1});
 }
 if(reviewKind==='publish')Object.assign(data,{anonymous:false,shareProfile:true});
 if(reviewKind==='composeHint')Object.assign(data,{body:'',composeHint:'请写一点帖子内容再继续。'});
 if(reviewKind==='composeWide'||reviewKind==='composeTall'){
   const src=reviewKind==='composeTall'?'/assets/samples/live-scene.png':'/assets/samples/field-1.png';
   data.attachments[0].path=src;data.image=src;
 }
 if(!actionReplay&&path==='field/social/index'&&process.env.BIRD_LAYOUT_ALERTS==='unread')data.unreadMessages=true;
 const rootComponent=delivery0489&&JSON.parse(read(path+'.json')).component===true;
 const cssKey=path+'|'+width;if(!styleCache.has(cssKey))styleCache.set(cssKey,['app.wxss','components/app-header/index.wxss','custom-tab-bar/index.wxss','components/profile-avatar/index.wxss','field/group-avatar/index.wxss','components/art-icon/index.wxss','components/elastic-rail/index.wxss','components/profile-cover/index.wxss','components/profile-works/index.wxss',path+'.wxss','styles/writing-feedback.wxss','components/choice-sheet/index.wxss','components/time-sheet/index.wxss','components/date-calendar/index.wxss','components/species-search/index.wxss','components/guide-card/index.wxss','components/photo-card/index.wxss','components/photo-editor/index.wxss','journal/color-picker/index.wxss','components/speech-note/index.wxss','field/chat-dictation/index.wxss','field/avatar-crop/index.wxss','components/bird-crop/index.wxss','travel/components/map-inspector/index.wxss'].filter(path=>!process.env.BIRD_ISOLATED_COMPONENTS||path!=='app.wxss').map(stylePath=>{if(((stylePath.startsWith('components/')||/^(field\/(group-avatar|chat-dictation|avatar-crop)|journal\/color-picker)\//.test(stylePath))&&stylePath!==path+'.wxss')||(rootComponent&&stylePath===path+'.wxss'))return componentStyles(stylePath);if(stylePath==='custom-tab-bar/index.wxss'&&delivery0489)return componentStyles(stylePath);if(stylePath==='custom-tab-bar/index.wxss')return readStyles(stylePath).replace(/([^{}]+)\{/g,(_m,selectors)=>selectors.trim().startsWith('@')?selectors+'{':selectors.split(',').map(x=>/^(from|to|[0-9.% ,]+)$/.test(x.trim())?x:'.projection-custom-tab-bar '+x.trim()).join(',')+'{');const css=readStyles(stylePath);return delivery0489?projectionStyles(css):css;}).join('\n').replace(/(^|[}\n])\s*page\s*\{/g,'$1body{').replace(/:host/g,'.component-host').replace(/([^{}]+)\{/g,(_m,sel)=>sel.replace(/(?<![.\w-])(page|view|text|image|scroll-view|map|picker|canvas|slider)(?=[\s:>+~,.#\[]|$)/g,tag=>({page:'body',view:'div',text:'span',image:'img','scroll-view':'wx-scroll-view',map:'wx-map',picker:'wx-picker',canvas:'wx-canvas',slider:'wx-slider'})[tag])+'{').replace(/(-?[0-9.]+)rpx/g,(_m,n)=>Number(n)*width/750+'px'));const css=styleCache.get(cssKey)+'\n'+componentStyles('journal/journal-ink/index.wxss')+'\n'+componentStyles('components/walkthrough-overlay/index.wxss')+'\n'+componentStyles('components/book-link/index.wxss')+'\n'+componentStyles('travel/components/finder-insight/index.wxss')+'\n'+componentStyles('journal/assistant/index.wxss')+'\n'+componentStyles('journal/mixer/index.wxss')+'\n'+componentStyles('journal/movie-panel/index.wxss')+'\n'+componentStyles('field/components/post-clip-player/index.wxss')+'\n'+componentStyles('journal/media-player/index.wxss')+((identification0457||floating0458||notes0459)?'\n'+componentStyles('components/field-overlay/index.wxss'):'')+(followup0452?'\n'+componentStyles('travel/components/bird-finder/index.wxss'):'')+(repairReview?'\n'+componentStyles('journal/page-view/index.wxss')+'\n'+componentStyles('journal/page-background/index.wxss'):'');
 if(captureReplay){data=structuredClone(captureReplay.data);tab=captureReplay.tab!==false;}
 const header=(actionReplay&&rootComponent)||read(path+'.wxml').includes('<app-header')||path.startsWith('pages/')||['field/social/index','field/notes/index','field/backup/index','field/cloud-vault/index'].includes(path)?'':children(template('components/app-header/index').children,{...projectedTheme(),...projectedMetrics(width,projectedActualHeight),portrait:'',variant:mapReview?'map':'',title:context.headerTitle|| (kind==='publish'?'发布观察':kind==='threadedPost'?'帖子详情':kind==='bookmarks'?'我的收藏':['birdLibrary','birdSaved'].includes(kind)?'鸟种资料库':['externalGallery','externalTimeline'].includes(kind)?'外部社区鸟讯':kind==='growth'?'徽章与成长':kind.startsWith('trip')?'观鸟出行顾问':'羽迹'),back:!tab},context);
 if(['journalShare','journalShareSquare','journalShareLandscape','journalShareGesture'].includes(kind)&&data.view==='home')Object.assign(data,{shareId:data.deckCurrent?.id||data.libraryRows?.[data.deckIndex]?.id});
 if(path==='field/notes/index'){const p=projectPage(path,data,width,height,'resizeWorkspace');data=p.data;data.headerHeight=data.workspaceTop;}
 if(process.env.BIRD_LAYOUT_FONTS_READY==='1'&&context.journalDocuments&&data.deckThumbnails){
   // Exercise the page template's actual reader layers. Simulate completed shard registration only.
   const fonts=require(resolve(root,'.test-build/services/journal-fonts.js')),before=fonts.prepareJournalFonts;
   const cover=require(resolve(root,'.test-build/services/journal-cover.js'));
   try{
     fonts.prepareJournalFonts=async()=>true;context.overlayIds=new Set();data.deckLetters={};
     for(const [id,d] of Object.entries(context.journalDocuments)){
       const labels=await cover.previewLetters(cover.journalCoverDocument(d),data);
       if(labels.length){data.deckLetters[id]=labels;context.overlayIds.add(id);}
     }
     if(data.shareBitmap){
       data.shareLetters=await cover.previewLetters(context.journalDocument,data);
       context.shareOverlay=!!data.shareLetters.length;
     }
   }finally{fonts.prepareJournalFonts=before}
 }
 if(process.env.BIRD_LAYOUT_ALERTS==='unread'&&path==='pages/community/index')data.messageAttention=true;
 if(delivery0481){for(const [key,component] of [['mixerState','mixer'],['movieState','movie-panel']])if(context[key])context[key]=projectPage('journal/'+component+'/index',context[key],width,height,'fit',true).data;}
 const body=(header?'<div class="component-host projection-app-header">'+header+'</div>':'')+(rootComponent?'<div class="component-host projection-'+path.split('/').at(-2)+'">'+children(template(path).children,data,context)+'</div>':children(template(path).children,data,context))+(tab?'<div class="component-host projection-custom-tab-bar">'+children(template('custom-tab-bar/index').children,{...projectedTheme(),...projectedInsets(width,projectedActualHeight),tabs,profileAttention:kind==='personalHome'||process.env.BIRD_LAYOUT_ALERTS==='unread',forumAttention:process.env.BIRD_LAYOUT_ALERTS==='unread',selected:path==='pages/identify/index'?2:path==='pages/profile/index'?4:path==='pages/community/index'?3:kind.startsWith('journal')?1:['cameraIdle','cameraCapture','cameraBurst','cameraExpired','cameraAudio','cameraTools'].includes(kind)?2:['discovery','forum','forumMine','forumBookmarks','forumEmpty','forumError'].includes(kind)?3:['profile','settings','places'].includes(kind)?4:0,hidden:navigation.navigationFocused(data)},context)+'</div>':'');
 const measure=`<script>const composePhotoHeight=${require(resolve(root,'.test-build/services/post-media.js')).composePhotoHeight.toString()};const inboxFit=${require(resolve(root,'.test-build/field/services/messaging-layout.js')).inboxGroupLayout.toString()};const deckLayout=${journalWorkspace.journalDeckLayout.toString()};const journalDeckGeometry=${journalWorkspace.journalDeckGeometry.toString()};const deckPose=${journalWorkspace.journalDeckPose.toString()};const numbers_1={round2:n=>Math.round(n*100)/100};const fog=${paperGesture.paperCloudOpacity.toString()};const sharePose=${paperGesture.paperSharePose.toString()};const cloudBounds=${paperGesture.paperCloudBounds.toString()};const deletePose=${paperGesture.paperDeletePose.toString()};const size=${nativeSheet.sheetBodyHeight.toString()};const sheetBodyHeight=size;const assistantSize=${nativeSheet.assistantSheetHeight.toString()};const groupSize=${nativeSheet.groupSheetHeight.toString()};function fit(){
 const consoleBox=document.querySelector('.capture-console'),toolBody=consoleBox?.querySelector('.capture-tools-content'),foot=consoleBox?.querySelector('.capture-footer-content');
 if(toolBody&&foot){
  const workspace=(${require(resolve(root,'.test-build/services/capture-workspace.js')).captureWorkspace.toString()})(innerWidth,${Number(data.height)||height},{tools:toolBody.getBoundingClientRect().height+2,footer:foot.getBoundingClientRect().height});
  consoleBox.style.height=workspace.capturePanelHeight+'px';toolBody.parentElement.style.height=workspace.captureToolsHeight+'px';foot.parentElement.style.height=workspace.captureFooterHeight+'px';
 }
 const stage=document.querySelector('.compose-media-stage'),swipe=stage?.querySelector('.compose-media-swiper'),image=swipe?.querySelector('img');if(stage&&swipe&&image?.naturalWidth){const h=composePhotoHeight(stage.clientWidth,image.naturalHeight,image.naturalWidth,innerHeight-(document.querySelector(".forum-scroll")?.getBoundingClientRect().top||0));if(h!==null)swipe.style.height=h+'px';}const dialog=document.querySelector('.app-dialog'),content=dialog?.querySelector('.dialog-body-content'),body=dialog?.querySelector('.dialog-body');if(dialog&&content&&body){const available=${Number(context.overlay?.dialogMaxHeight)||0};if(available){const heading=dialog.querySelector('.dialog-heading'),footer=dialog.querySelector('.dialog-actions,.dialog-sheet-cancel'),compact=dialog.classList.contains('dialog-compact'),sheet=dialog.classList.contains('app-sheet'),safe=${Number(context.overlay?.dialogSafe)||0},padding=dialog.classList.contains('dialog-keyboard')?24:sheet?(compact?52:66)+safe:compact?40:74;body.style.height=Math.max(0,Math.min(content.scrollHeight,available-heading.getBoundingClientRect().height-(footer?.getBoundingClientRect().height||0)-padding))+'px';}}if(${Number(data.reviewKeyboard)||0}){const sheet=document.querySelector('.ai-sheet');if(sheet)sheet.style.bottom='${Number(data.reviewKeyboard)||0}px';if(!document.querySelector('.projection-keyboard')){const zone=document.createElement('div');zone.className='projection-keyboard';zone.textContent='键盘占位 · 布局检查';zone.style.cssText='position:fixed;bottom:0;left:0;right:0;height:${Number(data.reviewKeyboard)||0}px;box-sizing:border-box;padding:14px;background:#d6ded7;color:#203d30;font:12px sans-serif;z-index:9999;';document.body.append(zone);}}const contents=document.querySelector('.received-contents-scroll'),contentsTarget=document.getElementById(${JSON.stringify(data.contentsTarget||'')});if(contents&&contentsTarget)contents.scrollTop+=contentsTarget.getBoundingClientRect().top-contents.getBoundingClientRect().top;const lists=document.querySelector('.social-inbox .inbox-lists');if(lists){const compact=lists.classList.contains('inbox-one-list'),v=inboxFit(Math.max(0,lists.clientHeight-8-${data.socialBottomInset||0}),${data.groups?.length||0},${data.conversationRowHeight||68},compact);if(lists.closest('.inbox-wide')){const g=lists.querySelector('.inbox-group-section>.conversation-list-window');if(g){g.style.height=(Math.max(1,Math.floor((lists.clientHeight-8-${data.socialBottomInset||0}-44)/${data.conversationRowHeight||68}))*${data.conversationRowHeight||68})+'px';g.style.flex='none';}}else if(!compact)lists.style.gridTemplateRows=(${!!data.groupsCollapsed}?44:v.sectionHeight)+'px minmax(0,1fr)';else{const g=lists.querySelector('.inbox-group-section>.conversation-list-window');if(g)g.style.height=v.viewportHeight+'px';}}const index=document.querySelector('.thread-index'),section=document.querySelector('.index-groups');if(index&&section){const v=inboxFit(Math.max(0,index.clientHeight-106-(document.querySelector('.index-error')?.getBoundingClientRect().height||0)-(document.querySelector('.index-error')?6:0)),${data.groups?.length||0},${data.conversationRowHeight||68});section.style.height=(${!!data.groupsCollapsed}?44:v.sectionHeight)+'px';}const scroller=document.querySelector('.canvas-scroll');if(scroller){scroller.scrollTop=${data.focusY||0};scroller.scrollLeft=${data.focusX||0};}const speech=document.querySelector('.chat-speech-scroll');if(speech&&${data.speechScrollTop||0})speech.scrollTop=${data.speechScrollTop||0};const thread=document.querySelector('.thread-messages'),target=document.getElementById(${JSON.stringify(data.chatScrollTarget||'')});if(thread&&target)thread.scrollTop+=target.getBoundingClientRect().bottom-thread.getBoundingClientRect().bottom;const frame=document.querySelector('.journal-deck-frame'),deck=document.querySelector('.journal-deck');if(frame&&deck&&!${kind.startsWith('journalReplay')}){const box=frame.getBoundingClientRect(),metrics=deckLayout(box.width,box.height,${JSON.stringify(data.deckCurrent?.ratio||'3:4')});deck.style.perspective=metrics.deckPerspective+'px';deck.style.height=metrics.deckHeight+'px';deck.style.width=metrics.deckLaneWidth+'px';for(const [i,item]of [...frame.querySelectorAll('.deck-item')].entries()){const pageRatio=${JSON.stringify(data.deckSlots?.map(row=>row.ratio)||[])}[i],paperHeight=pageRatio==='1:1'?metrics.deckPaperWidth:pageRatio==='4:3'?metrics.deckPaperWidth*.75:metrics.deckPreviewHeight;item.style.cssText='left:50%;width:'+metrics.deckPaperWidth+'px;height:'+paperHeight+'px;margin-left:-'+metrics.deckPaperWidth/2+'px;top:'+(metrics.deckHeight-paperHeight)/2+'px;'+deckPose(i-${Math.min(2,data.deckIndex||0)},0,metrics.deckPitch);item.querySelector('.deck-cover').style.height=paperHeight+'px';}for(const fallback of frame.querySelectorAll('.deck-fallback-page')){fallback.style.transform='translate(-50%,-50%) scale('+Math.max(fallback.parentElement.clientWidth/fallback.offsetWidth,fallback.parentElement.clientHeight/fallback.offsetHeight)+')';}for(const image of frame.querySelectorAll('.projection-journal-page')){const parent=image.parentElement;image.style.transform='scale('+Math.min(parent.clientWidth/image.offsetWidth,parent.clientHeight/image.offsetHeight)+')';}const card=frame.querySelector('.paper-armed');if(card&&${JSON.stringify(kind)}==='journalDelete'){card.style.transform='none';const rect=card.getBoundingClientRect(),bin=document.querySelector('.paper-bin')?.getBoundingClientRect(),origin=rect.top+rect.height*.6;card.style.cssText=deletePose(1,bin?bin.left+bin.width/2-rect.left-rect.width/2:0,bin?bin.top+12-origin:0,rect.width,rect.height);}if(card&&['journalUp','journalUpEarly'].includes(${JSON.stringify(kind)})){card.style.transform='none';const rect=card.getBoundingClientRect(),bounds=cloudBounds(${data.headerHeight||88},document.querySelector('.library-heading')?.getBoundingClientRect().bottom||0,document.querySelector('.library-shelf-links')?.getBoundingClientRect().bottom||0,rect.top,${!!data.homeTiny}),progress=${kind==='journalUp'?1:.2},share=sharePose(progress,rect.top+rect.height*.6,rect.width,rect.height,bounds.top,bounds.bottom);card.style.cssText=share.style;const cloud=document.querySelector('.paper-cloud');if(cloud){cloud.style.top=bounds.top+'px';cloud.style.height=bounds.height+'px';cloud.style.opacity=share.fog;cloud.querySelector('.cloud-whisper').style.opacity=Math.max(0,2*share.fog-1);const heading=document.querySelector('.library-heading');heading.style.opacity=Math.max(0,1-2*share.fog);heading.classList.toggle('shelf-under-cloud',share.fog>=.5);const links=document.querySelector('.library-shelf-links'),mist=document.querySelector('.library-mist');links.style.opacity=heading.style.opacity;links.classList.toggle('shelf-under-cloud',share.fog>=.5);mist.style.opacity=share.fog;}}}for(const image of document.querySelectorAll('.projection-journal-page')){const parent=image.parentElement;image.style.transform='scale('+Math.min(parent.clientWidth/image.offsetWidth,parent.clientHeight/image.offsetHeight)+')';}for(const b of document.querySelectorAll('.sheet-measure')){const id=b.getAttribute('data-sheet-id');const h=[...document.querySelectorAll('.sheet-header-fixed')].find(h=>h.getAttribute('data-sheet-id')===id);b.parentElement.style.height=(id==='community2'?size(b.scrollHeight,(h?.getBoundingClientRect().height||72)+(document.querySelector('.sheet-footer-fixed')?.getBoundingClientRect().height||0),innerHeight,${projectedStatusHeight},.78,12):id==='socialSettings'&&b.closest('.group-sheet')?groupSize(h?.getBoundingClientRect().height||72,innerHeight-${Number(data.reviewKeyboard)||0},${Number(profileWindow?.statusBarHeight)||24}):id==='journal0'&&${!!data.aiCreation}&&!${Number(data.reviewKeyboard)||0}?size(b.scrollHeight,h?.getBoundingClientRect().height||72,innerHeight,${Number(profileWindow?.statusBarHeight)||24},.86,16):id==='journal0'?assistantSize(b.scrollHeight,h?.getBoundingClientRect().height||72,innerHeight-${Number(data.reviewKeyboard)||0},24,${Number(data.reviewKeyboard)||0}>0):size(b.scrollHeight,h?.getBoundingClientRect().height||72,innerHeight-${Number(data.reviewKeyboard)||0},24,${data.cropOpen ? 'id==="journal2"?.82:innerHeight<420?.62:.52' : 'innerHeight<420?.62:.52'},12))+'px';}}function scrollNativeTargets(){for(const view of document.querySelectorAll('wx-scroll-view[scroll-into-view]')){const id=view.getAttribute('scroll-into-view'),target=[...view.querySelectorAll('[id]')].find(n=>n.id===id);if(target)view.scrollTop+=target.getBoundingClientRect().top-view.getBoundingClientRect().top;}}window.onload=()=>{fit();scrollNativeTargets();};document.fonts.ready.then(()=>{fit();scrollNativeTargets();});</script>`;
 const nativeBar=JSON.parse(read(path+'.json')).navigationBarBackgroundColor;
 const nativeBarStyle=/^#[0-9a-fA-F]{6}$/.test(nativeBar||'')?'.header.header-map{background:'+nativeBar+'}':'';
 const fontDir=resolve(process.env.BIRD_LAYOUT_FONT_DIR||resolve(out,'fonts'));mkdirSync(fontDir,{recursive:true});
 const fontCss=(cachedReviewFonts??=verifyJournalFontAssets(root)).flatMap(font=>font.parts.map(part=>{const file=resolve(fontDir,part.family+'.otf');if(!existsSync(file))writeFileSync(file,part.decoded);return '@font-face{font-family:'+part.family+';src:url("file://'+file+'");font-weight:400}';})).join('');
 const capsule=process.env.BIRD_LAYOUT_CAPSULE==='1'?'<div class="qa-capsule" aria-label="微信胶囊位置示意" style="position:fixed;z-index:2147483647;pointer-events:none;right:8px;top:'+projectedCapsule(width).top+'px;width:88px;height:'+(projectedProfile.capsuleHeight??32)+'px;border:1px solid #81938977;border-radius:18px;background:#f9fcf9ee;color:#273d32;display:flex;align-items:center;justify-content:space-evenly;font:12px sans-serif">••• <span style="font-size:18px">⊙</span></div>':'';
 const html='<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="bird-source-route" content="'+path+'"><meta name="bird-projection-window" content="'+width+'x'+(context.windowHeight??height)+'"><meta name="bird-visible-height" content="'+(context.visibleHeight??context.windowHeight??height)+'"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+fontCss+reset+(notes0459?'img{width:320px;height:240px}':'')+'\n'+css.replace(/env\(safe-area-inset-bottom\)/g,projectedSafeBottom+'px').replace(/env\(safe-area-inset-left\)/g,(profileWindow?.safeLeft||0)+'px').replace(/env\(safe-area-inset-right\)/g,(profileWindow?.safeRight||0)+'px')+nativeBarStyle+'\n.projection-pin{position:absolute;width:38px;height:38px;border:2px solid '+require(resolve(root,'.test-build/services/map-style.js')).mapPalette(projectedTheme().uiTheme).outline+';border-radius:50%;display:flex;align-items:center;justify-content:center;transform:translate(-50%,-50%);color:'+(require(resolve(root,'.test-build/services/map-style.js')).mapPalette(projectedTheme().uiTheme).count)+';font:600 15px sans-serif;box-shadow:0 1px 4px #1233}.projection-map-label{position:absolute;left:18px;top:56%;font:11px sans-serif;color:#5f786a}.projection-credit{position:absolute;left:auto;right:8px;bottom:4px;padding:2px 4px;background:#ffffffd9;color:#526c5f;font:9px sans-serif}\nhtml{width:'+width+'px;height:'+(context.windowHeight??height)+'px}body{width:'+width+'px;min-height:'+(context.windowHeight??height)+'px;'+(context.pageStyle||projectedTheme().uiPageStyle)+'}.tab-shell{padding-bottom:'+(profileWindow?.safeBottom||0)+'px}.sheet-scroll{overflow-y:auto}.projection-banner{display:none}.editor-controls{overflow-y:auto}</style><body>'+capsule+body+((kind==='chatKeyboard'||kind==='groupKeyboard')?'<div style="position:fixed;left:0;right:0;bottom:0;top:'+context.visibleHeight+'px;background:#ced7d4;z-index:9000;color:#365249;text-align:center;padding-top:16px;font-size:13px">键盘占位 · 布局检查</div>':'')+(context.tourSelector?'<script type="application/json" id="tour-source-target">'+JSON.stringify({selector:context.tourSelector,fallback:context.tourFallback,reveal:context.tourReveal})+'</script>':'')+measure+'</body></html>';
 const hostRoute=path==='travel/components/field-map/index'?'pages/home/index':path;if(delivery0496&&!(actionReplay&&rootComponent&&process.env.BIRD_LAYOUT_ISOLATED_COMPONENT==='1')&&(!declaredSourceRoutes.has(hostRoute)||(kind==='journalDeck'&&hostRoute!=='pages/journal/index')))throw Error('Source projection does not match a registered route: '+kind+' '+path);
 const filename=reviewKind+'-'+(profileWindow?profileWindow.id+'-':'')+width+'x'+height+'.html';if(profileWindow)mapManifest.push({filename,state:reviewKind,...profileWindow});routeManifest.push({filename,state:reviewKind,path,hostRoute,tab,width,height,windowHeight:context.windowHeight??height,visibleHeight:context.visibleHeight??context.windowHeight??height,theme:projectedTheme().uiTheme});
 if(process.env.BIRD_CAPTURE_DATA_OUT)writeFileSync(resolve(out,filename.replace('.html','.data.json')),JSON.stringify({data,document:context.journalDocument,documents:context.journalDocuments}));
 writeFileSync(resolve(out,filename),html.replaceAll('"/personal/assets/','"file://'+resolve(root,'miniprogram/personal/assets')+'/').replaceAll('"/travel/assets/','"file://'+resolve(root,'miniprogram/travel/assets')+'/').replaceAll('"/calendar-art/assets/','"file://'+resolve(root,'miniprogram/calendar-art/assets')+'/').replaceAll('"/journal/assets/','"file://'+resolve(root,'miniprogram/journal/assets')+'/').replaceAll('"/field/assets/','"file://'+resolve(root,'miniprogram/field/assets')+'/').replaceAll('"/assets/','"file://'+resolve(root,'miniprogram/assets')+'/').replaceAll('url("/assets/','url("file://'+resolve(root,'miniprogram/assets')+'/'));
}
if(mapDestinations||journalReview||studioReview||personalReview||visualReview)writeFileSync(resolve(out,journalReview?'journal-review-manifest.json':studioReview?'studio-review-manifest.json':personalReview?'personal-review-manifest.json':visualReview?'visual-review-manifest.json':'map-review-manifest.json'),JSON.stringify(mapManifest,null,2));
if(process.env.BIRD_LAYOUT_ROUTE_MANIFEST)writeFileSync(resolve(out,'source-routes.json'),JSON.stringify(routeManifest,null,2));
console.log(out);
