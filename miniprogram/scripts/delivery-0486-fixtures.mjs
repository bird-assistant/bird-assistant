// Production controllers/templates with controlled decision cases. No native or real-provider claim.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {identificationFixture} from './identification-0457-fixtures.mjs';
const require=createRequire(import.meta.url),ts=require('typescript'),fixture=require('../tests/helpers/encounter.cjs');
export const delivery086Kinds=['encounterEmpty','encounterTargets','encounterAgree','encounterConflict','encounterUnknown','encounterDuplicate','encounterAudio','encounterLegacy','encounterError','encounterUnavailable','encounterHistory','encounterLong','encounterKeyboard','encounterBusy','encounterPressed','encounterLinkConsent','encounterAnalyzeConsent','encounterOriginalConsent','encounterJSONConsent','encounterResetConsent','encounterBringBackConsent','encounterRemoveReportConsent','encounterCleanupConsent','encounterIdentify','encounterGuide'];
function options(method,host,chosen,kind){const path='encounter/review/index.ts',source=ts.createSourceFile(path,readFileSync(new URL('../miniprogram/'+path,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);let value;function visit(n){if(ts.isMethodDeclaration(n)&&n.name.getText(source)===method){const find=c=>{if(ts.isCallExpression(c)&&c.expression.getText(source)==='showAppModal')value=c.arguments[0];ts.forEachChild(c,find);};find(n);}ts.forEachChild(n,visit);}visit(source);if(!value)throw Error('Missing production confirmation '+method);return Function('chosen','kind','rows','amount','return ('+value.getText(source)+')').call(host,chosen,kind,[{bytes:3145728},{bytes:1048576}],n=>(n/1048576).toFixed(1)+' MiB');}
export function delivery086Fixture(kind,defaults,module,width,height,profile,project){
 if(kind==='encounterGuide'){const path='field/help/index',data={...defaults(path),article:module('field/services/usage-guide').guideArticle('encounter')};return {path,data:project(path,data,width,height,'resize').data};}
 if(kind==='encounterIdentify'){const r=identificationFixture('identifyReview',width,height,defaults,defaults('encounter/review/index'));return r;}
 const path='encounter/review/index',p=project(path,{...defaults(path),ready:true,title:'林缘与湖畔，先留下还没确认的线索',note:'两只鸟距离很近，第二帧可能选错目标。声音不一定来自框里的鸟。',account:'当前鸟友号 · 本机报告',fromIdentify:true},width,height,'resize');
 const sources=[fixture.source('one'),fixture.source('two'),fixture.source('sound','audio')];for(const s of sources){if(s.kind==='photo')s.path=new URL('../docs/design/identification-0.4.57/fixtures/pond.jpg',import.meta.url).href;s.name=s.kind==='audio'?'林缘留下的一声鸟鸣.wav':s.id==='one'?'清晨湖畔 · 原始照片.jpg':'第二张照片 · 逐帧核对.jpg';s.bytes=3145728;s.capturedAt=s.kind==='photo'?'2026-12-07T07:40:05+08:00':'';s.sessionId='controlled-fixture-session';}
 for(const s of sources)if(s.kind==='photo')s.result.subjects[0].box={x1:.05,y1:.22,x2:.43,y2:.63};
 sources[1].result.subjects.push({...structuredClone(sources[1].result.subjects[0]),rank:2,box:{x1:.7,y1:.46,x2:.92,y2:.63},candidates:[fixture.candidate('parus')]});
 for(const s of sources)for(const c of [...s.result.candidates,...s.result.subjects.flatMap(t=>t.candidates)]){const second=c.speciesId==='parus'||c.speciesId==='mandarin-duck';Object.assign(c,{speciesId:second?'mandarin-duck':'black-swan',name:second?'鸳鸯':'黑天鹅',scientificName:second?'Aix galericulata':'Cygnus atratus'});}
 if(kind==='encounterEmpty')sources.splice(0);
 if(kind==='encounterTargets'){sources[1].target=null;p.data.activeId='two';}
 if(kind==='encounterConflict')sources[1].target=2;
 if(kind==='encounterUnknown'){for(const s of sources){s.result=fixture.native(s.id,s.kind,[]);s.target=null;}}
 if(kind==='encounterDuplicate'){sources[1].originalSha=sources[0].originalSha;sources[1].uploadSha=sources[0].uploadSha;sources[1].binding.source_sha256=sources[0].uploadSha;}
 if(kind==='encounterAudio')p.data.activeId='sound';
 if(kind==='encounterLegacy'){sources[0].legacy=sources[0].result;sources[0].result=null;sources[0].binding=null;}
 if(kind==='encounterError'){sources[2].error='录音模型未就绪；原件与照片结果继续保留。';p.data.error='声音暂未完成，照片结果没有被替换。可以分别核对后重试。';}
 if(kind==='encounterLong'){p.data.title='沿着清晨与傍晚的湖畔慢慢走'.repeat(6);p.data.note='留住分歧与观察条件，不把共同候选当作已确认。\n'.repeat(80);sources[0].name='特别长的中英文原始文件名_The morning beside the lake_'.repeat(3)+'.jpg';}
 p._scope={owner:'bird_'+'a'.repeat(32),principal:fixture.principal,origin:'https://service.example.com',revision:0,connection:{origin:'https://service.example.com',header:{}}};p._sources=sources;p._active=true;p._nativeResults=Object.fromEntries(sources.map(s=>[s.id,s.result]));for(const s of sources)p._imageSizes[s.id]={width:1536,height:1024};p.data.linked=!['encounterEmpty','encounterTargets','encounterLegacy','encounterLinkConsent'].includes(kind);p.paint();
 if(kind==='encounterUnavailable')Object.assign(p.data,{ready:false,error:'当前识别服务尚未支持素材绑定；本机原件与旧报告保留，本次不上传。'});
 if(kind==='encounterHistory')Object.assign(p.data,{historyOpen:true,history:[{id:'local-report-one',title:'水岸的清晨 · 两帧照片与一份声音',date:'2026-12-07',count:3},{id:'local-report-two',title:'林间的一次相遇 · 保留分歧',date:'2026-12-06',count:2}],savedId:'local-report-one',retained:'9.0 MiB'});
 if(kind==='encounterKeyboard'){p.data.keyboard=Math.min(260,height*.4);p.resize();}
 if(kind==='encounterBusy')Object.assign(p.data,{busy:true,progress:'正在分析 2 / 3 · 第二张照片，其他线索分别保留'});
 let overlay;if(kind.endsWith('Consent')){p.data.busy=true;const method=({encounterLinkConsent:'link',encounterAnalyzeConsent:'analyze',encounterOriginalConsent:'share',encounterJSONConsent:'share',encounterResetConsent:'reset',encounterBringBackConsent:'bringBack',encounterRemoveReportConsent:'removeReport',encounterCleanupConsent:'cleanOriginals'})[kind],dialogs=module('services/app-dialogs');let dialog;const host=dialogs.bindAppDialogs(v=>{if(v)dialog=v;});host.show();void dialogs.showAppModal(options(method,p,sources,kind==='encounterJSONConsent'?'report':'original'));host.hide();overlay=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false},dialog,dialogValue:''},width,height,'fitDialog',true).data;}
 return {path,data:p.data,overlay};
}
