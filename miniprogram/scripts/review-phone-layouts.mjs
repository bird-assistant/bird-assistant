// Local source projection for layout review. This does not emulate native WeChat components.
// Run npm test first. Output contains original sample illustrations, never chat screenshots.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {assertWxmlSyntax} from './wxml-syntax.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const refPrefix=process.env.BIRD_LAYOUT_REF?execFileSync('git',['rev-parse','--show-prefix'],{cwd:root,encoding:'utf8'}).trim()+'miniprogram/':'';
const model=(()=>{if(!process.env.BIRD_LAYOUT_REF)return require(resolve(root,'.test-build/services/map-presentation.js'));const source=execFileSync('git',['show',process.env.BIRD_LAYOUT_REF+':'+refPrefix+'services/map-presentation.ts'],{cwd:resolve(root,'..'),encoding:'utf8'}),ts=require('typescript'),exports={};new Function('exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports);return exports;})();
const guide=require(resolve(root,'.test-build/services/field-guide.js'));
const forum=require(resolve(root,'.test-build/services/forum.js'));
const zoom=require(resolve(root,'.test-build/services/camera-zoom.js'));
const paperGesture=require(resolve(root,'.test-build/services/paper-gesture.js'));
const details=require(resolve(root,'.test-build/services/photo-details.js'));
const metadata=require(resolve(root,'.test-build/services/photo-info.js'));
const definitionCache=new Map();
function defaults(path,component=false){if(!definitionCache.has(path)){let definition;global[component?'Component':'Page']=v=>definition=v;const file=resolve(root,'.test-build',path+'.js');delete require.cache[require.resolve(file)];require(file);definitionCache.set(path,definition);}return structuredClone(definitionCache.get(path).data);}
// Execute the real fit methods so a fixture cannot quietly use a different photo size.
function fittedPhoto(path,width,height=0,ratio=.75,cap=340){
 const component=path.startsWith('components/'),data=defaults(path,component),definition=definitionCache.get(path);
 const host={data:{...data,mapDetail:true,paneWidth:width,paneHeight:height,compact:false,photoMaxHeight:cap,_width:width,_iw:ratio*1000,_ih:1000},_photoSize:{width:ratio*1000,height:1000},setData(values){Object.assign(this.data,values);}};
 const previous=global.wx;global.wx={...previous,getWindowInfo:()=>({windowWidth:width})};
 try{(component?definition.methods[path==='components/guide-card/index'?'fitPhoto':'fit']:definition.fitRecordPhoto).call(host);}finally{global.wx=previous;}
 return {photoWidth:host.data.photoWidth,photoHeight:host.data.photoHeight};
}
global.wx={canIUse:()=>false};
const camera=defaults('pages/identify/index'),feed=defaults('pages/community/index'),profile=defaults('pages/profile/index'),trip=defaults('field/trip/index'),journal=defaults('pages/journal/index');
const initials=require(resolve(root,'.test-build/services/profile-initials.js'));
const advice=require(resolve(root,'.test-build/field/services/trip-advice.js'));
const journalReview=process.argv.includes('--journal-review'),studioReview=process.argv.includes('--studio-review');
const journalWorkspace=require(resolve(root,'.test-build/services/journal-workspace.js'));
const mapDestinations=process.argv.includes('--map-destinations');
const mapReview=process.argv.includes('--map-review')||mapDestinations,visualReview=process.argv.includes('--visual-review'),captureReview=process.argv.includes('--capture-review'),engineering=process.argv.includes('--engineering-review'),cacheFix=process.argv.includes('--cache-fix'),followup=process.argv.includes('--followup')||process.argv.includes('--workbench')||visualReview||mapReview||cacheFix||engineering||captureReview||journalReview||studioReview,workbench=process.argv.includes('--workbench');
const out=resolve(process.env.BIRD_LAYOUT_OUT||resolve(root,'..','..','layout-0415'));mkdirSync(out,{recursive:true});
const sources=new Map(),styleCache=new Map();const read=path=>{if(!sources.has(path))sources.set(path,process.env.BIRD_LAYOUT_REF?execFileSync('git',['show',process.env.BIRD_LAYOUT_REF+':'+refPrefix+path],{cwd:resolve(root,'..'),encoding:'utf8'}):readFileSync(resolve(root,'miniprogram',path),'utf8'));return sources.get(path);};
function readStyles(path){return read(path).replace(/@import\s+["']([^"']+)["']\s*;/g,(_m,child)=>readStyles(relativeStyle(path,child)));}
function relativeStyle(path,child){return resolve(dirname(resolve(root,'miniprogram',path)),child).slice(resolve(root,'miniprogram').length+1);}
// Native custom-component styles are isolated. Keep their generic .photo/.name
// selectors out of the surrounding page in this browser-only projection too.
function componentStyles(path){
 const scope='.projection-'+path.split('/')[1];
 return readStyles(path).replace(/([^{}]+)\{/g,(_m,selectors)=>selectors.trim().startsWith('@')?selectors+'{':selectors.split(',').map(selector=>selector.includes(':host')?selector.replaceAll(':host',scope):scope+' '+selector.trim()).join(',')+'{');
}
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const expr=(value,data)=>{try{return Function('data','with(data){return ('+value+')}')(data);}catch{return undefined;}};
const val=(value,data)=>value.replace(/{{([\s\S]*?)}}/g,(_m,e)=>String(expr(e,data)??''));
function parse(source){
  const root={tag:'block',attrs:{},children:[]},stack=[root];
  for(const match of source.matchAll(/<!--[\s\S]*?-->|<\/?[\w-]+\b(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+/g)){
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
  if(node.tag==='page-meta'){context.pageStyle=a['page-style']||'';return '';}
  if(a.slot==='refresher'&&!data.refreshing&&!data.pullProgress)return '';
  if(node.tag==='choice-sheet'||node.tag==='date-calendar'){
    const property=key=>{const raw=node.attrs[key];return raw?.startsWith('{{')?expr(raw.slice(2,-2),data):raw===''?true:raw;};
    if(!property('open'))return '';const path='components/'+node.tag+'/index',state={single:false,min:'',max:'',from:'',to:'',...defaults(path,true)};
    const values=Object.fromEntries(Object.keys(node.attrs).filter(key=>!key.startsWith('bind')).map(key=>[key,property(key)]));
    if(node.tag==='choice-sheet')return children(template(path).children,{...state,...values,bodyHeight:Math.min(Math.max(54,(values.options?.length||0)*(values.descriptions?.length?70:54)),values.maxBody||270,Math.max(54,context.viewportHeight-180-(values.subtitle?44:0)))},context);
    const month=(values.from||values.min||'2026-11-28').slice(0,7)+'-01',calendar=require(resolve(root,'.test-build/services/calendar.js'));
    return children(template(path).children,{...state,...values,month,label:month.slice(0,4)+'年 '+Number(month.slice(5,7))+'月',draftFrom:values.from||'',draftTo:values.to||'',bodyHeight:Math.min(390,Math.max(40,context.viewportHeight-(values.single?210:270))),cells:calendar.calendarCells(month,values.from,values.to,values.min,values.max)},context);
  }
  if(node.tag==='image'&&a.src==='projection:journal'){
    const doc=context.journalDocument||demoJournal,ratio=doc.width/doc.height,height=Math.min(196,((Math.min(context.viewportWidth,620)-10)*.84-42)/ratio),preview=thumbnail.journalThumbnail(doc,height);
    const parts=preview.elements.map(part=>'<div style="position:absolute;overflow:hidden;'+part.style+';color:'+part.color+'">'+(part.type==='photo'?'<img src="'+part.src+'" style="position:absolute;'+part.imageStyle+'">':part.type==='text'?part.rows.map(line=>'<span style="position:absolute;left:0;white-space:pre;'+line.style+'">'+escape(line.text)+'</span>').join(''):part.type==='tape'?'<div style="width:100%;height:100%;background:#b7be90;opacity:.65"></div>':'<img src="'+part.src+'" style="width:100%;height:100%">')+'</div>').join('');
    return '<div class="'+a.class+'" style="display:flex;align-items:center;justify-content:center"><div class="projection-journal-page" style="position:relative;overflow:hidden;flex:none;width:'+preview.width+'px;height:'+preview.height+'px;background:'+preview.background+'">'+(preview.paper?'<img src="'+preview.paper+'" style="position:absolute;width:100%;height:100%">':'')+parts+'</div></div>';
  }
  if(node.tag==='map-inspector'){
    const w=Number(a['pane-width']),h=Number(a['pane-height']),fit=fittedPhoto('components/map-inspector/index',w,h);
    return '<div class="component-host projection-map-inspector">'+children(template('components/map-inspector/index').children,{...defaults('components/map-inspector/index',true),screen:a.screen,recordId:a['record-id'],paneWidth:w,paneHeight:h,record:context.inspectorRecord,photo:context.inspectorRecord?.image||'',...fit},{...context,guideAvailable:w-40,columnWidth:w})+'</div>';
  }
  if(node.tag==='photo-card')return children(template('components/photo-card/index').children,{variant:a.variant||'',src:a.src,width:Number(a.width),height:Number(a.height),canSave:a['can-save']==='true',saving:false,fileInfo:data.photoInfo,manualInfo:data.manualPhotoInfo,resolution:'3200 × 2400 px',canFlip:!!data.photoInfo,flipped:!!context.photoBack},context);
  if(node.tag==='profile-cover'||node.tag==='profile-works'){
    const values={focus:25,showCoverButton:true};
    for(const [key,raw] of Object.entries(node.attrs)){
      const name=key.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
      values[name]=raw.startsWith('{{')&&raw.endsWith('}}')?expr(raw.slice(2,-2),data):raw===''?true:a[key];
    }
    return '<div class="component-host projection-'+node.tag+'">'+children(template('components/'+node.tag+'/index').children,values,context)+'</div>';
  }
  if(node.tag==='profile-avatar')return '<wx-profile-avatar class="component-host projection-profile-avatar" style="display:block;flex:none;width:'+(Number(a.size)||64)+'px;height:'+(Number(a.size)||64)+'px">'+children(template('components/profile-avatar/index').children,{name:a.name,size:Number(a.size)||64,initials:initials.profileInitials(a.name),letters:a.avatar==='letter'||a.avatar==='/assets/avatars/letter.png',path:a.avatar.includes('/')?a.avatar:'/assets/avatars/'+a.avatar+'.png'},context)+'</wx-profile-avatar>';
  if(node.tag==='photo-editor')return children(template('components/photo-editor/index').children,{open:true,fields:details.PHOTO_FIELDS,value:data.manualCamera||{}},context);
  if(node.tag==='slider'){const min=Number(a.min)||0,max=Number(a.max)||100,value=Number(a.value)||0,percent=Math.max(0,Math.min(100,(value-min)/Math.max(1,max-min)*100));return '<div class="projection-slider" style="display:block;position:relative;height:30px;margin:0 0 6px"><div style="position:absolute;left:8px;right:8px;top:14px;height:2px;background:#e0e8dd"></div><div style="position:absolute;left:8px;top:14px;width:calc((100% - 16px)*'+percent/100+');height:2px;background:#547e5d"></div><div style="position:absolute;left:calc(8px + (100% - 16px)*'+percent/100+');top:9px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:#547e5d"></div></div>';}
  if(node.tag==='block')return children(node.children,data,context);
  if(node.tag==='app-header')return children(template('components/app-header/index').children,{headerHeight:data.headerHeight||88,status:24,right:100,portrait:'',variant:a.variant||'',title:a.title||'羽迹',back:('back' in a)&&(a.back===''||a.back==='true')},context);
  if(node.tag==='guide-card'){
    const bird=context.guideBird||birds.find(b=>b.id===a['bird-id'])||birds[0],compact='compact'in a,width=context.columnWidth-26,maxH=compact?164:Number(a['photo-max-height'])||340;
    const sample=context.guidePhotoRatio?null:readFileSync(resolve(root,'miniprogram','.'+bird.src.replace(/^$/, '/assets/samples/field-0.png'))),ratio=context.guidePhotoRatio||(sample.readUInt32BE(16)/sample.readUInt32BE(20)),fit=fittedPhoto('components/guide-card/index',context.guideAvailable??width,0,ratio,maxH),h=fit.photoHeight;
    return children(template('components/guide-card/index').children,{...bird,bird,variant:a.variant||'',compact,hideHeading:'hide-heading'in a,photoOnly:'photo-only'in a,factsOnly:'facts-only'in a,loading:false,notice:'',photo:bird.guide.photo,src:bird.guide.photo?bird.src:'',photoLoaded:true,photoFailed:false,photoWidth:h*ratio,photoHeight:h,traits:guide.guideTraits.map(t=>({...t,value:bird.guide.fields.find(f=>f.key===t.key)?.value||'—'}))},context);
  }
  if(node.tag==='species-search')return children(template('components/species-search/index').children,{placeholder:a.placeholder,query:context.search?'鹤':'',matches:context.search?searchBirds:[],listHeight:context.search?Math.min(240,searchBirds.length*54):54,above:false,inlineResults:node.attrs['inline-results']!==undefined},context);
  if(node.tag==='scroll-view'){if('scroll-y'in a&&a['scroll-y']!=='false')a.style=(a.style||'')+';overflow-y:auto';if('scroll-x'in a&&a['scroll-x']!=='false')a.style=(a.style||'')+';overflow-x:auto';}
  const tag=({view:'div',text:'span',image:'img','scroll-view':'wx-scroll-view',map:'wx-map',picker:'wx-picker',canvas:'wx-canvas'})[node.tag]||node.tag;
  let attrs='';for(const [key,v]of Object.entries(a)){if(key.startsWith('wx:')||/^(bind|catch)/.test(key)||['mode','focus','auto-height','scroll-x','scroll-y'].includes(key))continue;
    if(['disabled','readonly'].includes(key)){if(v==='true')attrs+=' '+key;continue;}if(tag==='img'&&key==='style')continue;if(['input','textarea'].includes(tag)&&key==='value'&&tag==='textarea')continue;
    attrs+=' '+key+'="'+escape(v)+'"';}
  if(tag==='img')return '<img'+attrs+' style="'+escape((a.style||'')+';object-fit:'+(a.mode==='aspectFill'?'cover':'contain'))+'">';
  if(tag==='input')return '<input'+attrs+'>';
  let inside=children(node.children,data,context);if(tag==='textarea')inside=escape(a.value||'');
  if(node.tag==='map')inside=(context.mapMarkers||[]).map(m=>'<div class="projection-pin" style="left:'+m.x+'%;top:'+m.y+'%;background:'+(m.private?'#467f88':'#285b49')+'">'+m.count+'</div>').join('')+'<div class="projection-map-label">示意底图 · 非地图服务截图</div><div class="projection-credit">腾讯地图 · 原生署名区域示意</div>';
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
const reset='wx-scroll-view,wx-map,wx-picker,wx-canvas,swiper,swiper-item{display:block}swiper{overflow:hidden}swiper-item{height:100%}html,body{margin:0}body{font-family:"Noto Sans CJK SC","Microsoft YaHei",sans-serif}div{box-sizing:border-box}button{font:inherit;border:0;cursor:default}input,textarea{font:inherit;outline:0}img{box-sizing:border-box}span{box-sizing:border-box}textarea{resize:none} .projection-credit{position:absolute;left:4px;bottom:3px;font-size:10px;background:#ffffffcc;color:#667466}.projection-map-label{position:absolute;top:35%;left:15%;font-size:11px;color:#7c8c73}.native{top:0;bottom:0;left:0;right:0;background:#e9efdf url("/assets/map-preview.png") center/cover} .comparison-scroll{overflow-x:auto}.record-scroll,.results-scroll,.search-scroll{overflow-y:auto}.guide-mark{font-size:13px;line-height:1.8;margin-bottom:12px}.projection-banner{position:fixed;z-index:999;top:2px;left:8px;font-size:9px;color:#7b8974;pointer-events:none}';

const catalogPhoto=resolve(root,'../backend/config/catalog/guide_images/avibase-E1714A09.jpg'),mapPhoto=existsSync(catalogPhoto)?catalogPhoto:resolve(root,'miniprogram/assets/samples/field-0.png');
const mapFixturePhoto=existsSync(catalogPhoto)?{credit:'Georgy Vinogradov',license:'CC BY 4.0',sourceUrl:'https://www.inaturalist.org/photos/605652534',licenseUrl:'https://creativecommons.org/licenses/by/4.0/'}:photo;
const navigation=require(resolve(root,'.test-build/services/tabs.js'));
const nativeSheet=require(resolve(root,'.test-build/services/adaptive-sheets.js'));
const hub=defaults('field/hub/index'),social=defaults('field/social/index'),notebook=defaults('field/notes/index');
const catalogue=require(resolve(root,'.test-build/services/guide-shelf.js'));
const journalModel=require(resolve(root,'.test-build/services/journal-model.js')),thumbnail=require(resolve(root,'.test-build/services/journal-thumbnail.js'));
const journalFixturePhotos=['avibase-59353A05','avibase-E147E79E','avibase-E15BC0CB','avibase-E1714A09'].map(id=>'file://'+resolve(root,process.env.BIRD_REVIEW_PHOTOS||'docs/design/journal-0.4.27/fixtures',id+'.jpg'));
if(journalReview&&journalFixturePhotos.some(src=>!existsSync(fileURLToPath(src))))throw new Error('Missing credited journal review fixture photo');
const demoJournal=journalModel.makeJournal([0,1].map(i=>({id:'p'+i,src:journalReview?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'片段 '+(i+1),notes:'',sample:true,selected:true})), '湖边的一天');demoJournal.elements[1].text='一段留在纸上的观察记录，保留还拿不准的地方。';
const mapProfiles=mapDestinations?JSON.parse(readFileSync(resolve(root,process.env.BIRD_LAYOUT_PROFILES||'docs/testing/map-phone-windows.json'),'utf8')).profiles:[],mapManifest=[];
if(mapDestinations&&(!Array.isArray(mapProfiles)||mapProfiles.some(p=>!p.id||!Number.isFinite(p.width)||!Number.isFinite(p.height)||p.width<=0||p.height<=0)))throw new Error('Invalid map review profiles');
const profileSizes=(journalReview||studioReview)?JSON.parse(readFileSync(resolve(root,process.env.BIRD_LAYOUT_PROFILES||'docs/testing/device-profiles.json'),'utf8')).profiles.map(p=>[p.width,p.height,{...p,id:p.id||p.name.replace(/[^a-z0-9]+/gi,'-')} ]):mapDestinations?mapProfiles.map(p=>[p.width,p.height,p]):followup?JSON.parse(readFileSync(resolve(root,'docs/testing/device-profiles.json'),'utf8')).profiles.map(p=>[p.width,p.height]):[[320,568],[412,931],[768,1024]];
const followupKinds=['mapIdle','mapFilter','singleSighting','tripSetup','trip','tripControls','libraryFilter','libraryCalendar','journalDeck','journalArmed','journalDelete','journalUp','journalShare','journalShareSquare','journalShareLandscape','forum','forumMine','forumBookmarks','pollOpen','pollSearch','discovery','settings','drafts','inbox','groups','chat','friends','tripHistory','calendarDay','journalUpEarly'];
if(workbench)followupKinds.push('birdLibrary','birdSaved','externalGallery','externalTimeline','noteList','noteEdit','noteTrash','groupSettings','forward','threadedPost','growth');
if(cacheFix)followupKinds.splice(0,followupKinds.length,'journalCreate','journalCreateDates','journalDeck','libraryCalendar','settings','backup','backupReady','backupImport');
if(captureReview)followupKinds.splice(0,followupKinds.length,'editorPortrait','editorSquare','editorLandscape','editorSideText','editorCaption','externalGallery','externalTimeline','cameraCapture','cameraBurst','cameraExpired','profile','mapPerspective');
if(visualReview)followupKinds.splice(0,followupKinds.length,'mapIdle','singleSighting','journalDeck','forum','pollOpen','profile','friends','chat','chatEmpty','groupSettings','noteList','noteEdit','publish','review','import','threadedPost','birdLibrary','tripSetup');
if(engineering)followupKinds.splice(0,followupKinds.length,'mapIdle','mapFilter','singleSighting','noteList','noteEdit','noteTrash','noteFailure','cloudOff','cloudReady','cloudEmpty','cloudConflict','backupReady','journalCreateDates','journalDeck','journalShare','forum','pollSearch','tripControls');
if(mapReview)followupKinds.splice(0,followupKinds.length,'mapBHome','mapBRecords','mapBCollapsed','mapBScope','mapBDate','mapBSource','mapBSearch','mapBEmpty','mapBError','mapBLocating','mapBLongLabels','mapBFocus','mapBLoading','mapBPreviewCollapsed','mapBInspectorBird','mapBInspectorRecord');
if(mapDestinations)followupKinds.push('mapTripSetup','mapTripAdvice','mapTripHistory','mapTripTime','mapTripDate','mapTripOrigin','mapTripNoOrigin','mapTripLongOrigin','mapTripBusy','mapTripError','mapBird','mapBirdPlaces','mapBirdPosts','mapBirdEmpty','mapRecord','mapRecordMissing');
if(journalReview)followupKinds.splice(0,followupKinds.length,'journalDeck','journalArmed','journalDelete','journalUp','journalShare','journalShareSquare','journalShareLandscape','libraryFilter','libraryCalendar','journalEmpty','journalCreate','journalCreateDates','journalCreateSelected','journalSetup','journalSetupSquare','journalSetupLandscape','editorPortrait','editorSquare','editorLandscape','editorSideText','editorCaption','editorPhoto','editorDecor','editorCrop','editorLayers','editorTemplates','editorFocus','journalMore','journalAI','emptyHistory');
if(studioReview)followupKinds.splice(0,followupKinds.length,'forum','forumMine','forumBookmarks','forumEmpty','forumError','compose','composePhotos','postWriting','drafts','cameraIdle','cameraCapture','cameraBurst','cameraExpired','cameraAudio','cameraTools','import','review');
if(process.env.BIRD_LAYOUT_STATES){const requested=process.env.BIRD_LAYOUT_STATES.split(',');if(requested.some(k=>!followupKinds.includes(k)))throw new Error('Unknown review state');followupKinds.splice(0,followupKinds.length,...requested);}
for(const [width,height,profileWindow] of profileSizes)for(const kind of (followup?followupKinds:['journalAI','emptyHistory','bookmarks','singleSighting','cameraCapture','trip','import','mapIdle','mapLocating','discovery','forum','drafts','journalDeck','journalArmed','journalDelete','journalShare','profile','settings','places','inbox','groups','chat'])){
 let path,data,tab=false,context={columnWidth:width-38,viewportWidth:width,viewportHeight:height};
 if(kind.startsWith('mapTrip')){
  path='field/trip/index';context.headerTitle=kind==='mapTripHistory'?'观鸟咨询记录':'观鸟出行顾问';
  const brief={headline:'沿湖边慢慢走，再到林缘看看。',reasons:['起点附近有连续的水域与林缘。','留出时间安静观察，减少反复换点。'],watchFor:['留意水面、低枝和岸边的活动。'],preparation:['带望远镜、饮水和保暖外套。'],uncertainty:['公开历史记录用于选点，当天能否遇见仍需现场观察。']};
  data={...trip,regionLabel:'北京一带',point:{latitude:40,longitude:116.3},place:'当前地图中心',date:'2026-11-29',today:'2026-11-29',lastDay:'2026-12-05',hour:7,windowLabel:'11月29日 07:00—09:00',question:'',showHistory:kind==='mapTripHistory',historyRows:[{id:'consultation',question:'明早想看水鸟，哪里比较近？',place:'北京 · 荷清园附近',updated:'2026-11-28 21:30',date:'2026-11-29',conditions:'2小时 · 30公里 · 所有鸟种',excerpt:'先沿水岸观察，再走入林缘。历史鸟讯供参考，留出安静等待的时间。',turns:3}],sections:advice.adviceSections(brief),filterOpen:kind==='mapTripTime',filterTitle:'出发时间',filterOptions:trip.times,filterSelected:7,calendarOpen:kind==='mapTripDate',answer:kind==='mapTripAdvice'?{brief,model:'qwen-plus',referenceMap:[],visits:[],sources:[],communityCards:[],guideCards:[],stops:[{index:0,name:'荷清园附近的公开区域',km:2.4,count:9,latest:'2026-11-28',seasonal:4,birds:[]}],parks:[],stages:[{time:'07:00',action:'沿水岸观察水面的活动'},{time:'08:00',action:'到林缘寻找树枝间的动静'}],weatherCards:[{id:'forecast',area:'所选公开区域',available:true,source:'样本天气，仅用于布局',hours:[{hour:'07:00',temp:3,wind:2,rain:0}]}]}:null};

  if(kind==='mapTripOrigin')Object.assign(data,{filterOpen:true,filterTitle:'选择出发区域',filterOptions:['使用我的位置','在地图选点'],filterSelected:-1});
  if(kind==='mapTripNoOrigin')Object.assign(data,{point:null,place:'还未选择起点',regionLabel:''});
  if(kind==='mapTripLongOrigin')Object.assign(data,{place:'北京市海淀区靠近湖边的这段步道与林缘交汇处，西侧入口附近的公共区域',regionLabel:'北京 · 湖边与林缘交汇的公开区域',question:'想看看水鸟和林间小鸟，尽量少走路，留出安静等待的时间。'.repeat(3)});
  if(kind==='mapTripBusy')Object.assign(data,{busy:true,question:'想在湖边看看水鸟，尽量少走路。'});
  if(kind==='mapTripError')Object.assign(data,{error:'暂时无法生成建议，请稍后重试。已选起点和出行条件会保留。'}); }else if(kind.startsWith('mapBird')){
  path='field/hub/index';context.headerTitle='鸟种资料';context.guideAvailable=Math.min(680,width)-(width>=700?64:width<=350?32:40);context.guidePhotoRatio=existsSync(catalogPhoto)?.75:1;context.guideBird={...birds[0],src:'file://'+mapPhoto,guide:{...birds[0].guide,photo:mapFixturePhoto}};
  data={...hub,mapDetail:true,screen:'species',id:'duck',record:context.guideBird,tab:kind==='mapBirdPlaces'?'places':kind==='mapBirdPosts'?'posts':'identity',placePoint:{latitude:40,longitude:116.3},placeCount:2,recordCount:9,places:[{id:'area1',placeName:'荷清园附近公开区域',records:6,latest:'2026-11-28',distanceLabel:'约2.4公里'},{id:'area2',placeName:'林缘湿地附近公开区域',records:3,latest:'2026-11-27',distanceLabel:'约4.8公里'}],speciesPosts:[{id:'post1',publicName:'林间散步',title:'清晨湖边的鸳鸯，怎么分辨雌雄？',body:'先看看羽色和脸颊的条纹。',date:'2026-11-28'}]};
  if(kind==='mapBirdEmpty'){context.guideBird={...context.guideBird,src:'',guide:{...context.guideBird.guide,photo:null}};data.record=context.guideBird;data.placeCount=0;data.recordCount=0;}
 }else if(kind.startsWith('mapRecord')){
  path='field/hub/index';context.headerTitle='观察详情';data={...hub,mapDetail:true,screen:'record',id:'public_sample',photo:kind==='mapRecordMissing'?'':'file://'+mapPhoto,photoFailed:kind==='mapRecordMissing',...fittedPhoto('field/hub/index',width),record:{id:'public_sample',channel:'map',visibility:'public',speciesName:'鸳鸯',speciesId:'duck',source:'羽迹鸟友',publicName:'林间散步',date:'2026-11-28',placeName:'荷清园附近的公开区域',precisionLabel:'约10公里公开区域',body:'在树枝间停留了一会儿。保持距离，记下这次相遇。',displayLocation:{latitude:40,longitude:116.3},sourcePhoto:mapFixturePhoto},recordGallery:[],replyThreads:[]};
 }else if(kind.startsWith('mapB')){
  path='components/field-map/index';tab=true;const panes=model.mapPanes(width,height-88-66-(profileWindow?.safeBottom||0)),record={id:'pub_demo',speciesId:'avibase-E1714A09',speciesName:'鸳鸯',date:'2026-11-28',dateLabel:'11月28日',placeName:'荷清园',visibility:'public',precisionLabel:'公开区域',locationLabel:'公开区域',source:'羽迹鸟友',displayLocation:{latitude:40,longitude:116.3},thumb:'file://'+mapPhoto};
  const rows=[record,{...record,id:'pub_two',speciesName:'树麻雀',date:'2026-11-27',dateLabel:'11月27日',thumb:'',source:'iNaturalist · GBIF'},{...record,id:'obs_private',speciesName:'白鹡鸰',visibility:'private',thumb:'',source:'我的观察'}];
  data={...defaults(path,true),...panes,nativeActive:true,headerHeight:88,total:9,previewState:'ready',mapPreview:record,filterDescriptions:[],filterSubtitle:''};
  context.mapMarkers=[{x:46,y:48,count:5},{x:73,y:69,count:3},{x:27,y:64,count:1,private:true}];
  if(['mapBRecords','mapBCollapsed','mapBFocus'].includes(kind))Object.assign(data,{...(panes.wide?{sheetHeight:panes.sheetHeight,listHeight:panes.listHeight}:model.recordPane(panes.sheetHeight,panes.sheetHeaderHeight,rows.length,false)),listOpen:true,selected:rows,listTotal:9,listTitle:'本区域观察',recordOrder:'recent',sheetCollapsed:kind==='mapBCollapsed',focusedRecordId:kind==='mapBFocus'?record.id:'',recordFocusLocked:kind==='mapBFocus',focusLabel:kind==='mapBFocus'?'荷清园 · 公开区域，非精确拍摄点':''});
  if(kind==='mapBLoading')Object.assign(data,{loading:true,dirty:true,previewState:'loading',mapPreview:null});
  if(kind==='mapBPreviewCollapsed')Object.assign(data,{previewCollapsed:true});
  if(kind.startsWith('mapBInspector')){const screen=kind==='mapBInspectorBird'?'species':'record';Object.assign(data,{detailScreen:screen,detailId:screen==='species'?'duck':'pub_sample',detailStack:[{screen,id:screen==='species'?'duck':'pub_sample'}]});context.guidePhotoRatio=.75;context.guideBird={...birds[0],src:'file://'+mapPhoto,guide:{...birds[0].guide,photo:mapFixturePhoto}};context.inspectorRecord=screen==='species'?context.guideBird:{...record,image:'file://'+mapPhoto,publicName:'林间散步',body:'清晨沿湖边走了一会儿，记下这次相遇。'};}
  if(kind==='mapBSearch')Object.assign(data,{keyword:'鹤',searchActive:true,matches:searchBirds,searchHeight:model.speciesResultsHeight(searchBirds.length,false,model.speciesResultsSpace(panes.mapHeight,panes.toolbarHeight,panes.tiny),panes.tiny?36:44)});
  if(kind==='mapBEmpty')Object.assign(data,{total:0,previewState:'empty',mapPreview:null});
  if(kind==='mapBError')Object.assign(data,{previewState:'error',mapPreview:null,error:'地图记录加载失败，请重试。'});
  if(kind==='mapBLocating')data.locating=true;
  if(kind==='mapBLongLabels')Object.assign(data,{species:'long',speciesLabel:'棕头鸦雀 Sinosuthora webbiana',keyword:'棕头鸦雀 Sinosuthora webbiana',mapPreview:{...record,speciesName:'棕头鸦雀 Sinosuthora webbiana',placeName:'北京清华大学校园荷清园附近的公开观察区域'}});
  if(['mapBScope','mapBDate','mapBSource'].includes(kind)){const field=kind==='mapBScope'?'scope':kind==='mapBDate'?'period':'origin';Object.assign(data,{filterOpen:true,filterField:field,filterSelected:0,filterTitle:field==='scope'?'显示哪些观察':field==='period'?'观察日期':'记录来源',filterOptions:data[field==='scope'?'scopes':field==='period'?'periods':'origins'],filterSubtitle:field==='scope'?'绿色为公开鸟讯，青蓝色为仅自己可见的私人观察。':field==='period'?'按观察日期筛选当前地图区域。':'分别查看鸟友分享和外部公开鸟讯。',filterDescriptions:field==='scope'?['查看公开记录和自己的私人观察','只看审核通过的公开地图记录','私人位置仅自己可见，添加好友不会公开']:field==='origin'?['合并显示符合其他筛选条件的记录','来自羽迹用户的观察与公开分享','来自 iNaturalist 等外部来源']:[]});}
 }else if(kind.startsWith('editor')){
  path='pages/journal/index';const ratio=kind==='editorSquare'?'1:1':['editorLandscape','editorFocus'].includes(kind)?'4:3':'3:4';let doc=journalModel.makeJournal([0,1].map(i=>({id:'p'+i,src:journalReview?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'湖边的一次观察',sample:true,selected:true})), '大连 海鸥 暑假',ratio);
  let selectedId='';if(kind==='editorSideText'){const text=journalModel.element('text',{text:'风从湖面吹过。两只鸟在树枝上停了一会儿，颜色还看不清，先记下自己的观察。',fontSize:22,maxLines:0});doc.elements.push(text);doc=journalModel.positionJournalText(doc,text.id,'left-of-photos');selectedId=text.id;}if(kind==='editorCaption')selectedId=doc.elements.find(e=>e.photoId).id;if(['editorPhoto','editorCrop'].includes(kind))selectedId=doc.elements.find(e=>e.type==='photo').id;
  let definition;global.Page=v=>definition=v;const file=resolve(root,'.test-build/pages/journal/index.js');delete require.cache[require.resolve(file)];require(file);const p={data:structuredClone(definition.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const [key,value] of Object.entries(definition))if(key!=='data')p[key]=typeof value==='function'?value.bind(p):structuredClone(value);
  global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:44,safeArea:{bottom:height-24}}),getMenuButtonBoundingClientRect:()=>({left:width-96,top:50,bottom:82})};p.data.doc=doc;p.data.view='editor';p.data.headerTitle='编辑手帐';p.data.selectedId=selectedId;p.data.inspectorTab=kind==='editorDecor'?'decor':selectedId?'element':'page';p.resizeEditor();if(kind==='editorCrop')p.openCrop();if(kind==='editorLayers')p.openLayers();if(kind==='editorTemplates')p.chooseTemplate();if(kind==='editorFocus')p.toggleEditorFocus();data=p.data;
 }else if(['cloudOff','cloudReady','cloudEmpty','cloudConflict'].includes(kind)){
  path='field/cloud-vault/index';data={...defaults(path),ready:kind!=='cloudOff',known:kind==='cloudReady'||kind==='cloudEmpty',present:kind==='cloudReady',localCount:4,cloudCount:3,when:'2026-11-28 09:20',names:kind==='cloudReady'?['湖边的芦苇','林缘步道','校园西侧']:[],error:kind==='cloudConflict'?'云端副本已在另一台设备更新，请重新读取后决定。':''};
 }else if(['backup','backupReady','backupImport'].includes(kind)){
  path='field/backup/index';data={...defaults(path),rows:[{id:'one',title:'湖边的光，和枝头的鸟',chosen:true},{id:'two',title:'用来检查长标题截断的观察手帐名字与素材',chosen:false}],placeCount:4,selected:1,readyPath:kind==='backupReady'?'projection-only':'',readySize:'4.62 MiB',readyPhotos:3,importInfo:kind==='backupImport'?{places:4,journals:2,photos:3,date:'2026-11-28 08:20',size:'4.62 MiB'}:null};
 }else if(['journalCreate','journalCreateDates','journalCreateSelected'].includes(kind)){
  path='pages/journal/index';data={...journal,view:'picker',headerTitle:'新建手帐',source:'album',unknown:true,from:kind==='journalCreateDates'?'2026-11-01':'',to:kind==='journalCreateDates'?'2026-11-28':'',assets:[],picked:[],chosen:0,assetImageHeight:130};
   if(kind==='journalCreateSelected'){data.assets=[0,1,2,3].map(i=>({id:'p'+i,src:journalReview?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:['湖边相遇','枝头一瞥','清晨的风','林间停留'][i],selected:i<2,sample:true,date:'2026-11-29'}));data.picked=data.assets.slice(0,2);data.chosen=2;}
 }else if(kind.startsWith('journalSetup')){
  path='pages/journal/index';data={...journal,view:'setup',headerTitle:'风格与比例',ratio:kind==='journalSetupSquare'?'1:1':kind==='journalSetupLandscape'?'4:3':'3:4',title:'湖边的一天',assets:[0,1].map(i=>({id:'p'+i,src:journalReview?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'湖边相遇',selected:true,sample:true})),chosen:2};
 }else if(['birdLibrary','birdSaved'].includes(kind)){
  path='field/hub/index';
  const {atlasView}=require(resolve(root,'.test-build/field/services/recorded-atlas.js'));
  const summaries=birds.map(bird=>({...bird,order:bird.id==='duck'?'Anseriformes':'Gruiformes',records:3,credit:'',license:''}));
  const guideShelf=kind==='birdSaved'?'saved':'catalogue';
  data={...hub,screen:'library',guideShelf,atlas:atlasView(summaries,guideShelf,['duck'],'','Anatidae',30),atlasActive:'Anseriformes'};
 }else if(['externalGallery','externalTimeline'].includes(kind)){
  path='field/hub/index';const items=[0,1,2,3].map(i=>({id:'external_'+i,title:['湖边的水鸟观察','林缘的一次相遇','灰喜鹊停在枝头','这次观察没有附图'][i],image:i===3?'':'/assets/samples/field-'+i+'.png',placeName:'北京 · 约一公里公开网格',date:i<2?'2026-11-27':'2026-11-26',source:i%2?'Birda · GBIF':'iNaturalist · GBIF'})),explore=catalogue.externalExplore(items,'','',false);data={...hub,screen:'external',items,externalView:kind==='externalGallery'?'gallery':'timeline',externalShown:explore.shown,externalSources:explore.sources,externalDays:explore.days,externalNext:true};
 }else if(['noteList','noteEdit','noteTrash','noteFailure'].includes(kind)){
  path='field/notes/index';const notes=[{id:'note1',title:'湖边的风，比昨天轻一些',body:'一开始没有听见鸟鸣。沿着步道慢慢走，树枝深处才有细细的声响。拿不准的鸟名先留空，下次再看看。',excerpt:'一开始没有听见鸟鸣。沿着步道慢慢走，树枝深处才有细细的声响。',tags:['湖边','想再去'],pinned:true,revision:1,observationId:'local',linked:'湖边观察',when:'2026-11-28 06:20',deletedAt:''},{id:'note2',title:'想记住的辨识线索',body:'先看脸颊，再看头顶。',excerpt:'先看脸颊，再看头顶。',tags:['辨识'],when:'2026-11-27 17:40',deletedAt:''}];data={...notebook,...require(resolve(root,'.test-build/services/workspace-layout.js')).workspaceLayout(width,height,88),workspaceTop:88,listScroll:0,error:kind==='noteFailure'?'这篇笔记已在别处更改。当前文字仍保留，可以另存一份。':'',screen:kind==='noteList'?'list':'edit',trash:kind==='noteTrash',count:2,trashCount:1,rows:notes,tags:['湖边','辨识','想再去'],note:kind==='noteList'?null:{...notes[0],deletedAt:kind==='noteTrash'?'2026-11-28':''},tagText:'湖边，想再去',saved:'已保存在本机',linkedName:'湖边观察'};
 }else if(['groupSettings','forward'].includes(kind)){
  path='field/social/index';const members=[{id:'me',nickname:'林间散步',avatar:'finch',handle:'forest_walk'},{id:'peer',nickname:'清晨观鸟',avatar:'owl',handle:'morning_birds'},{id:'third',nickname:'湖边散步',avatar:'leaf',handle:'lake_walk'}];data={...social,active:true,ready:true,registered:true,self:'me',id:'group',pageTitle:kind==='forward'?'转发给鸟友':'校园观鸟小队',screen:kind==='forward'?'forward':'group',group:{name:'校园观鸟小队',owner:'me',members},settingsOpen:kind==='groupSettings',visibleMembers:members,account:{nickname:'林间散步',handle:'forest_walk'},prefs:{alias:'周末湖边小队',pinned:true,quiet:false},aliasDraft:'周末湖边小队',accepted:members.slice(1),groups:[{id:'group',name:'校园观鸟小队'}],invitees:[{id:'friend',nickname:'雨后听鸟'}],forwardShare:{id:'post_demo',title:'这两只鸟，你会看哪里来区分？'},forwardTarget:{id:'peer',kind:'chat',name:'清晨观鸟'}};
 }else if(kind==='threadedPost'){
  path='field/hub/index';const replies=[{id:'r1',publicName:'清晨观鸟',memberId:'peer',body:'先看看头顶和脸颊的颜色，也留意嘴的形状。',created:'2026-11-27T10:00:00Z'},...Array.from({length:5},(_,i)=>({id:'child'+i,parentId:'r1',publicName:i%2?'湖边散步':'林间散步',replyToName:'清晨观鸟',body:'这个角度的线索很有帮助，下次试着再观察一会儿。',created:'2026-11-27T10:0'+(i+1)+':00Z'}))];data={...hub,screen:'record',id:'post_demo',self:'me',record:{...posts[0],channel:'post',visibility:'public',features:{threadedReplies:true},replies,replyCount:6},replyThreads:forum.forumThreads(replies),body:'可以再看看翅膀上的花纹。',replyTarget:{id:'r1',name:'清晨观鸟'},replyDraftSaved:'未发送文字已保存在本机',photo:''};
 }else if(kind==='growth'){
  path='field/hub/index';data={...hub,screen:'growth',record:{points:29,observations:12,contributions:3,replies:1}};
 }else if(['journalDeck','journalArmed','journalDelete','journalUp','journalShare','journalShareSquare','journalShareLandscape','libraryFilter','libraryCalendar','calendarDay','journalUpEarly','journalEmpty','journalMore'].includes(kind)){
  path='pages/journal/index';tab=true;const rows=[0,1,2].map((i)=>({...demoJournal,id:'sample'+i,title:i?'林间手帐 '+i:demoJournal.title,createdLabel:'2026-11-27',updatedLabel:'2026-11-27 23:42',cover:'',thumbnail:'',revision:'sample'}));
  const ratio=kind==='journalShareSquare'?'1:1':kind==='journalShareLandscape'?'4:3':'3:4',doc=journalModel.makeJournal([0,1].map(i=>({id:'p'+i,src:journalReview?journalFixturePhotos[i%journalFixturePhotos.length]:'/assets/samples/field-'+i+'.png',label:'片段 '+(i+1),sample:true,selected:true})),demoJournal.title,ratio);context.journalDocument=doc;const previewWidth=Math.min(160,(width-82)*.46,height*.23*(doc.width/doc.height)),previewHeight=previewWidth/(doc.width/doc.height);
  data={...journal,homeHeight:Math.max(0,height-154),homeCompact:height-154<560,homeTiny:height-154<340,resumeRow:rows[1],view:'home',libraryRows:rows,deckIndex:1,deckSlots:rows.map((row,index)=>({...row,index,slot:index-1})),libraryTotal:3,deckThumbnails:{sample0:'projection:journal',sample1:'projection:journal',sample2:'projection:journal'},headerHeight:88,paperCloudHeight:310,paperVisualId:['journalArmed','journalDelete','journalUp','journalUpEarly'].includes(kind)?'sample1':'',paperPhase:['journalArmed','journalDelete','journalUp','journalUpEarly'].includes(kind)?'armed':'',paperArmedId:['journalArmed','journalDelete','journalUp','journalUpEarly'].includes(kind)?'sample1':'',paperDragStyle:kind==='journalDelete'?'transform:translateY(80px) rotate(2deg) scale(.54);opacity:.42':kind==='journalUp'?'transform:translateY(-70px) rotate(-2deg) scale(.56);opacity:1':'',paperFog:kind==='journalUp'?1:kind==='journalUpEarly'?.01:0,paperDragDown:kind==='journalDelete',paperDragUp:kind==='journalUp'||kind==='journalUpEarly',paperDragProgress:kind==='journalUp'?.9:kind==='journalUpEarly'?.2:0,paperDragAction:kind==='journalDelete'?'delete':kind==='journalUp'?'share':'',filterOpen:kind==='libraryFilter',filterTitle:'手帐排序',filterOptions:['最近修改','创建时间'],filterSelected:0,calendarOpen:kind==='libraryCalendar'||kind==='calendarDay',calendarFrom:'2026-11-03',calendarTo:kind==='calendarDay'?'2026-11-03':'2026-11-14',shareOpen:kind.startsWith('journalShare'),shareId:demoJournal.id,shareTitle:demoJournal.title,shareRatio:ratio,sharePreviewWidth:previewWidth,sharePreviewHeight:previewHeight,sharePreview:thumbnail.journalThumbnail(doc,previewHeight)};
 }else if(['mapIdle','mapLocating','mapFilter','mapPerspective'].includes(kind)){
  path='components/field-map/index';const panes=model.mapPanes(width,height-88-80);data={...defaults(path,true),...panes,nativeActive:true,headerHeight:88,rotate:kind==='mapPerspective'?36:0,skew:kind==='mapPerspective'?40:0,locating:kind==='mapLocating',filterOpen:kind==='mapFilter',filterTitle:'显示哪些观察',filterOptions:['公开与我的','公开鸟讯','我的标记'],filterSelected:0};tab=true;
 }else if(['discovery','forum','forumMine','forumBookmarks','forumEmpty','forumError','compose','composePhotos','postWriting','drafts'].includes(kind)){
  path='pages/community/index';tab=kind!=='drafts';data={...feed,view:kind==='drafts'?'drafts':'feed',moreOpen:kind==='discovery',feedTab:kind==='forumMine'?'mine':kind==='forumBookmarks'?'bookmarks':'all',feedTabIndex:kind==='forumMine'?1:kind==='forumBookmarks'?2:0,remotePosts:posts.map((post,index)=>index?post:{...post,poll:{total:12,result:null,candidates:[]}}),feedHeight:height-88-(kind==='drafts'?0:66),draftDeckHeight:Math.max(66,height-88-(height-88<340?80:138)),draftCompact:height-88<520,draftTiny:height-88<340,draftCount:1,draftRows:[{id:'draft',title:'这只鸟还没认出来，求大家帮忙看看',excerpt:'还不确定是什么鸟，想请鸟友帮忙鉴定。',created:'2026-11-27 09:27',modified:'2026-11-27 23:40',count:2,cover:'/assets/samples/field-0.png'}]};
 }else if(['profile','settings','places'].includes(kind)){
  path='pages/profile/index';tab=true;data={...profile,view:kind,pageTitle:kind==='settings'?'设置与缓存':kind==='places'?'收藏地点':'羽迹',name:'林间散步',communityActive:true,communityHandle:'forest_walk',communityName:'林间散步',communityAvatar:'/assets/avatars/finch.png',observationCount:23,speciesCount:8,favoriteCount:5,storageKB:736,cacheInfo:{files:14,kilobytes:486,entries:15,protectedFiles:0},writingStatus:'手机写作服务尚未上线，请维护者更新业务服务与写作路由。你的文字和照片仍保留，出行服务可独立使用。',savedPlaces:[{id:'park',name:'上海迪士尼乐园',address:'上海市浦东新区川沙镇',dateLabel:'2026-11-27 23:40'}]};
  if(kind==='profile'){
    data.identity='ready';data.handle='forest_walk';data.bio='在河岸和树林里，记下每一次相遇。';
    data.showcase={layout:{landscape:'woodland',theme:'forest',focus:25,tags:['湿地观鸟','鸟类摄影'],status:'正在观鸟'},coverImage:'',items:[{id:'water',title:'清晨，水岸的第一只鸟',date:'2026-11-27',image:'/assets/covers/waterside.jpg'}]};
    data.gallery=[{id:'field',name:'林间观察',path:'/assets/covers/woodland.jpg',kind:'photo'},{id:'water',name:'水岸观察',path:'/assets/covers/waterside.jpg',kind:'photo'}];
  }
 }else if(['inbox','groups','chat','chatEmpty','friends'].includes(kind)){
  path='field/social/index';data={...social,pageTitle:kind==='inbox'?'私信与通知':kind==='friends'?'我的鸟友':['chat','chatEmpty'].includes(kind)?'林间散步':'观鸟群聊',screen:kind==='chatEmpty'?'chat':kind,chatTop:88,chatHeight:height-88,active:true,ready:true,registered:true,self:'me',id:'peer',account:{nickname:'我',handle:'forest_reader',avatar:'owl'},member:{profile:{nickname:'林间散步',avatar:'finch'},canMessage:true},inbox:[{peer:'peer',profile:{nickname:'林间散步',avatar:'finch'},unread:3,body:'明天一起去湖边看看吗？',timeLabel:'2026-11-27 23:40'}],friendTab:'incoming',incoming:[{id:'friend',nickname:'清晨观鸟',handle:'morning_birds',avatar:'finch'},{id:'friend2',nickname:'林间散步',handle:'forest_walk',avatar:'leaf'}],groups:[{id:'group',name:'校园观鸟小队',unread:2}],activity:[{id:'reply',post:'post',nickname:'清晨观鸟',body:'可以先看看头顶和脸颊的颜色。',timeLabel:'2026-11-27 23:35'}],lines:[{id:'one',sender:'peer',body:'明天一起去湖边看看吗？',timeLabel:'23:40'},{id:'two',sender:'me',body:'好，我们先看看天气，再决定出发时间。',timeLabel:'23:41'}],text:'我带望远镜'};if(kind==='chatEmpty'){data.lines=[];data.text='';}
 }else if(kind==='journalAI'||kind==='emptyHistory'){
  path='pages/journal/index';data={...journal,ai:kind==='journalAI',aiHistoryOpen:kind==='emptyHistory',view:'editor',doc:structuredClone(demoJournal),prompt:'我在湖边观察了一会儿，想写得自然简短，保留自己拿不准的地方。',aiPhotos:[{id:'one',src:'/assets/samples/field-1.png',label:'照片 1（正中）',selected:true}],aiPhotoCount:1,aiTargetLabel:'新增文字框',aiSelectedAvailable:false,error:'手机写作服务尚未上线，原稿仍保留。'};
 }else if(['pollOpen','pollSearch'].includes(kind)){
  path='field/hub/index';context.search=kind==='pollSearch';data={...hub,screen:'record',id:'poll',pollOpen:true,pollSelection:'duck',pollSelectionName:'鸳鸯',record:{...posts[0],id:'poll',channel:'post',visibility:'public',poll:{total:12,mine:'duck',owner:true,result:null,candidates:[{id:'duck',name:'鸳鸯',votes:8},{id:'sparrow',name:'树麻雀',votes:4}]}},recordGallery:[],replyThreads:[]};
 }else if(kind==='bookmarks'){
  path='field/hub/index';data={...hub,screen:'bookmarks',items:[{id:'saved',title:'这两只鸟，你会看哪里来区分？',body:'在湖边观察了一会儿，想听听大家的辨识依据。这里保留对不确定鸟种的描述。',image:'/assets/samples/field-1.png',channel:'post',source:'羽迹社区',date:'2026-11-27'}]};
 }else if(kind==='singleSighting'){
  path='components/field-map/index';const panes=model.mapPanes(width,height-88-80);data={...defaults(path,true),...panes,...model.recordPane(panes.sheetHeight,panes.sheetHeaderHeight,1,false),nativeActive:true,headerHeight:88,listOpen:true,listTotal:1,recordOrder:'recent',selected:[{id:'duck',speciesName:'丑鸭',speciesId:'duck',placeName:'北京',date:'2017-02-20',source:'iNaturalist · GBIF'}]};tab=true;
 }else if(['cameraIdle','cameraCapture','cameraBurst','cameraExpired','cameraAudio','cameraTools'].includes(kind)){
  path='pages/identify/index';data={...camera,height:height-88-80,demo:true,cameraReady:true,mode:'wait',cameraShort:height<700,captureCard:{id:'photo',path:'/assets/samples/field-1.png',title:'照片已保存',pixels:'3072 × 4096 px',status:'正在识别这张原图 · 可继续拍摄'},bufferStatus:kind==='cameraExpired'?'已选出2张片段线索 · 可复核或丢弃':'已保留快门前线索 · 正在取样后5秒',captureBurst:kind==='cameraBurst',captureRemaining:3,bufferCount:kind==='cameraExpired'?2:0,paused:kind==='cameraExpired'};tab=true;
 }else if(kind==='publish'){
  path='field/hub/index';data={...hub,screen:'publish',photo:'/assets/samples/field-1.png',body:'湖边见到两只小鸟，想听听大家的判断。',title:'今天在清华园的一次发现',draft:{speciesName:'树麻雀',date:'2026-11-28',place:'荷清园',point:{latitude:40,longitude:116.3}},post:true,map:true,sharePhoto:true};
 }else if(kind==='review'){
  path='pages/identify/index';data={...camera,view:'review',pageVisible:true,imagePath:'/assets/samples/field-1.png',mediaKind:'photo',source:'album',currentId:'photo',birdName:'树麻雀',notes:'枝头停了一会儿，脸颊有黑斑。',assets:[{id:'photo',name:'湖边的观察照片',kind:'photo',path:'/assets/samples/field-1.png',included:true,status:'待复核'}],analysis:{state:'candidate',model:{name:'视觉候选',catalogVersion:'名录'},subjects:[{rank:1,state:'candidate',box:{x1:.12,y1:.15,x2:.85,y2:.9},candidates:[{rank:1,name:'树麻雀',speciesId:'sparrow',scoreText:'72%'}]}]}};
 }else if(kind==='import'){
  path='pages/identify/index';data={...camera,view:'import',importKind:'gallery',assets:[]};
 }else{
  path='field/trip/index';const brief={headline:'先沿湖边步道观察，再走入林缘。',reasons:['距出发地较近，水域和林缘可以连起来走。','留出时间安静观察，避免反复换点。'],watchFor:['留意水面和低枝的活动。','尚未确认鸟种时保留疑问。'],preparation:['带望远镜、保暖外套和水。'],uncertainty:['历史鸟讯只供参考，当天能否遇见仍需现场观察。']};data={...trip,showHistory:kind==='tripHistory',historyRows:[{id:'trip1',question:'周末在北京附近，想找能观察水鸟的地方',place:'当前地图中心 · 北京一带',updated:'2026-11-28 03:20',date:'2026-11-28',conditions:'2小时 · 30公里 · 所有鸟种',excerpt:'先沿湖边步道观察，再走入林缘，留出时间安静观察。',turns:3}],regionLabel:'北京一带',point:{latitude:40,longitude:116.3},place:'当前地图中心',date:'2026-11-27',windowLabel:'2026-11-27 09:00 至 11:00',filterOpen:kind==='tripControls',filterTitle:'出发时间',filterOptions:trip.times,filterSelected:7,sections:advice.adviceSections(brief),answer:kind==='tripSetup'?null:{brief,model:'qwen-plus',referenceMap:[],visits:[],sources:[],communityCards:[],guideCards:[],stops:[],parks:[],stages:[{time:'09:00',action:'沿湖边步道观察水面'},{time:'10:00',action:'进入林缘，留意树枝间的活动'}],weatherCards:[{id:'weather',area:'所选区域',available:true,hours:[{hour:'09:00',temp:3,wind:2,rain:0},{hour:'10:00',temp:5,wind:3,rain:0}]}]}};
 }
 if(path==='pages/community/index'||path==='pages/identify/index'){
   global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:24,safeArea:{bottom:height-(profileWindow?.safeBottom||0)}}),getMenuButtonBoundingClientRect:()=>({left:width-96,top:30,bottom:62})};
   if(path==='pages/community/index'){
     if(['compose','composePhotos','postWriting'].includes(kind)){data.view='compose';tab=false;Object.assign(data,{title:'湖边的一次相遇',body:'今天沿着湖边走了一会儿，想记下看见的颜色和停留的位置。还拿不准鸟种，准备和鸟友一起看看。',draftStatus:'已保存在本机'});if(kind!=='compose')data.attachments=[{id:'photo-one',kind:'photo',path:journalFixturePhotos[0],label:'湖边相遇'}];if(kind==='postWriting')Object.assign(data,{writingOpen:true,writingPhotos:[{id:'photo-one',path:journalFixturePhotos[0],label:'照片 1',selected:true}],writingPhotoCount:1});}
     if(kind==='forumEmpty')data.remotePosts=[];
     if(kind==='forumError'){data.remotePosts=[];data.error='讨论暂时未能加载，已有草稿仍保留。';}
     const def=definitionCache.get(path),p={data,setData(v){Object.assign(this.data,v);}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);p.resizeFeed();data=p.data;data.headerHeight=data.forumHeaderHeight;
     if(studioReview&&data.view==='feed')data.remotePosts=data.remotePosts.map((post,i)=>({...post,gallery:[{image:journalFixturePhotos[i%4],kind:'photo'}]}));
   }else{
     if(kind==='cameraIdle'){data.captureCard=null;data.bufferStatus='';data.mode='quick';}
     if(kind==='cameraAudio')Object.assign(data,{focus:'audio',clueCollapsed:false,captureCard:null,bufferStatus:''});
     if(kind==='cameraTools')Object.assign(data,{zoomOpen:true,clueCollapsed:false,expanded:true,help:true});
     const box=require(resolve(root,'.test-build/services/layout.js')).layout(data.view!=='live');data.headerHeight=box.headerHeight;
     Object.assign(data,require(resolve(root,'.test-build/services/capture-workspace.js')).captureWorkspace(box.width,box.height),{height:box.height,cameraShort:box.height<380});if(data.view==='live'&&!['cameraAudio','cameraTools'].includes(kind))Object.assign(data,{clueCollapsed:!data.captureSplit,expanded:data.captureSplit});
   }
 }
 if(path==='pages/journal/index'){
   const definition=definitionCache.get(path),p={data,setData(v){Object.assign(this.data,v);}};
   for(const [k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
   global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:width,windowHeight:height,screenHeight:height,statusBarHeight:24,pixelRatio:profileWindow?.dpr||2,safeArea:{bottom:height-(profileWindow?.safeBottom||0)}}),getMenuButtonBoundingClientRect:()=>({left:width-96,top:30,bottom:62})};
   if(data.view==='setup')p._catalog=data.assets;
   p.resizeEditor();
   if(data.view==='home'){
     if(kind==='journalEmpty'){data.libraryRows=[];data.libraryTotal=0;data.resumeRow=null;}
     p.projectDeck();clearTimeout(p._thumbTimer);
     if(kind==='journalMore')Object.assign(data,{filterOpen:true,filterField:'journalMore',filterTitle:'手帐操作',filterOptions:['分享手帐','重命名','删除手帐'],filterSelected:-1});
   }
   data=p.data;
 }
 if(path==='field/social/index'&&['chat','group'].includes(data.screen)){data.chatTop=88;data.chatHeight=height-88;}
 const cssKey=path+'|'+width;if(!styleCache.has(cssKey))styleCache.set(cssKey,['app.wxss','components/app-header/index.wxss','custom-tab-bar/index.wxss','components/profile-avatar/index.wxss','components/profile-cover/index.wxss','components/profile-works/index.wxss',path+'.wxss','styles/writing-feedback.wxss','components/choice-sheet/index.wxss','components/date-calendar/index.wxss','components/species-search/index.wxss','components/guide-card/index.wxss','components/photo-card/index.wxss','components/map-inspector/index.wxss'].map(path=>/^components\/profile-(avatar|cover|works)\//.test(path)?componentStyles(path):readStyles(path)).join('\n').replace(/(^|[}\n])\s*page\s*\{/g,'$1body{').replace(/:host/g,'.component-host').replace(/([^{}]+)\{/g,(_m,sel)=>sel.replace(/(?<![.\w-])(view|text|image|scroll-view|map|picker|canvas)(?=[\s:>+~,.#\[]|$)/g,tag=>({view:'div',text:'span',image:'img','scroll-view':'wx-scroll-view',map:'wx-map',picker:'wx-picker',canvas:'wx-canvas'})[tag])+'{').replace(/(-?[0-9.]+)rpx/g,(_m,n)=>Number(n)*width/750+'px'));const css=styleCache.get(cssKey);
 const header=path.startsWith('pages/')||['field/social/index','field/notes/index','field/backup/index','field/cloud-vault/index'].includes(path)?'':children(template('components/app-header/index').children,{headerHeight:88,status:24,right:100,portrait:'',variant:mapReview?'map':'',title:context.headerTitle|| (kind==='publish'?'发布观察':kind==='threadedPost'?'帖子详情':kind==='bookmarks'?'我的收藏':['birdLibrary','birdSaved'].includes(kind)?'鸟种资料库':['externalGallery','externalTimeline'].includes(kind)?'外部社区鸟讯':kind==='growth'?'徽章与成长':kind.startsWith('trip')?'观鸟出行顾问':'羽迹'),back:!tab},context);
 const body=header+children(template(path).children,data,context)+(tab?children(template('custom-tab-bar/index').children,{tabs,selected:kind.startsWith('journal')?1:['cameraIdle','cameraCapture','cameraBurst','cameraExpired','cameraAudio','cameraTools'].includes(kind)?2:['discovery','forum','forumMine','forumBookmarks','forumEmpty','forumError'].includes(kind)?3:['profile','settings','places'].includes(kind)?4:0,hidden:navigation.navigationFocused(data)},context):'');
 const measure=`<script>const deckLayout=${journalWorkspace.journalDeckLayout.toString()};const deckPose=${journalWorkspace.journalDeckPose.toString()};const numbers_1={round2:n=>Math.round(n*100)/100};const fog=${paperGesture.paperCloudOpacity.toString()};const size=${nativeSheet.sheetBodyHeight.toString()};function fit(){const scroller=document.querySelector('.canvas-scroll');if(scroller){scroller.scrollTop=${data.focusY||0};scroller.scrollLeft=${data.focusX||0};}const frame=document.querySelector('.journal-deck-frame'),deck=document.querySelector('.journal-deck');if(frame&&deck){const box=frame.getBoundingClientRect(),metrics=deckLayout(box.width,box.height,${JSON.stringify(data.deckCurrent?.ratio||'3:4')});deck.style.height=metrics.deckHeight+'px';deck.style.width=metrics.deckLaneWidth+'px';for(const [i,item]of [...frame.querySelectorAll('.deck-item')].entries()){item.style.cssText='left:50%;width:'+metrics.deckPaperWidth+'px;height:'+metrics.deckPreviewHeight+'px;margin-left:-'+metrics.deckPaperWidth/2+'px;top:'+(metrics.deckHeight-metrics.deckPreviewHeight)/2+'px;'+deckPose(i-${Math.min(1,data.deckIndex||0)},0,metrics.deckPitch);item.querySelector('.deck-cover').style.height=metrics.deckPreviewHeight+'px';}for(const image of frame.querySelectorAll('.projection-journal-page')){const parent=image.parentElement;image.style.transform='scale('+Math.min(parent.clientWidth/image.offsetWidth,parent.clientHeight/image.offsetHeight)+')';}const card=frame.querySelector('.paper-armed');if(card&&${JSON.stringify(kind)}==='journalDelete'){card.style.transform='none';const rect=card.getBoundingClientRect(),delta=Math.max(0,Math.min(116,innerHeight-124-rect.top-rect.height*.6));card.style.transform='translateY('+delta+'px) rotate(2deg) scale(.54)';card.style.opacity=.8;}if(card&&['journalUp','journalUpEarly'].includes(${JSON.stringify(kind)})){card.style.transform='none';const rect=card.getBoundingClientRect(),boundary=document.querySelector('.library-dates, .library-tools-button')?.getBoundingClientRect().bottom||200,progress=${kind==='journalUp'?.9:.2},origin=rect.top+rect.height*.6,dy=(boundary-36-origin)*progress;card.style.transform='translateY('+dy+'px) rotate(-2deg) scale('+(1-progress*.46)+')';card.style.opacity=1;const cloud=document.querySelector('.paper-cloud');if(cloud){const top=document.querySelector('.library-heading')?.getBoundingClientRect().bottom||88;cloud.style.top=top+'px';cloud.style.height=Math.max(24,boundary-top)+'px';cloud.style.opacity=fog(origin,rect.height,rect.width,boundary-36-origin,progress,boundary);}}}for(const b of document.querySelectorAll('.sheet-measure')){const id=b.getAttribute('data-sheet-id');const h=[...document.querySelectorAll('.sheet-header-fixed')].find(h=>h.getAttribute('data-sheet-id')===id);b.parentElement.style.height=size(b.scrollHeight,h?.getBoundingClientRect().height||72,innerHeight,24,id==='journalShare'?.94:.84,id==='journalShare'?16:56)+'px';}}window.onload=fit;document.fonts.ready.then(fit);</script>`;
 const nativeBar=JSON.parse(read(path+'.json')).navigationBarBackgroundColor;
 const nativeBarStyle=/^#[0-9a-fA-F]{6}$/.test(nativeBar||'')?'.header.header-map{background:'+nativeBar+'}':'';
 const html='<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+reset+'\n'+css+nativeBarStyle+'\n.projection-pin{position:absolute;width:34px;height:34px;border:2px solid white;border-radius:50%;display:flex;align-items:center;justify-content:center;transform:translate(-50%,-50%);color:white;font:600 15px sans-serif;box-shadow:0 1px 4px #1233}.projection-map-label{position:absolute;left:18px;top:56%;font:11px sans-serif;color:#5f786a}.projection-credit{position:absolute;left:auto;right:8px;bottom:4px;padding:2px 4px;background:#ffffffd9;color:#526c5f;font:9px sans-serif}\nhtml{width:'+width+'px;height:'+height+'px}body{width:'+width+'px;min-height:'+height+'px;'+(context.pageStyle||'')+'}.tab-shell{padding-bottom:'+(profileWindow?.safeBottom||0)+'px}.sheet-scroll{overflow-y:auto}.projection-banner{display:none}.editor-controls{overflow-y:auto}</style><body>'+body+measure+'</body></html>';
 const filename=kind+'-'+(profileWindow?profileWindow.id+'-':'')+width+'x'+height+'.html';if(profileWindow)mapManifest.push({filename,state:kind,...profileWindow});
 writeFileSync(resolve(out,filename),html.replaceAll('"/field/assets/','"file://'+resolve(root,'miniprogram/field/assets')+'/').replaceAll('"/assets/','"file://'+resolve(root,'miniprogram/assets')+'/').replaceAll('url("/assets/','url("file://'+resolve(root,'miniprogram/assets')+'/'));
}
if(mapDestinations||journalReview||studioReview)writeFileSync(resolve(out,journalReview?'journal-review-manifest.json':studioReview?'studio-review-manifest.json':'map-review-manifest.json'),JSON.stringify(mapManifest,null,2));
console.log(out);
