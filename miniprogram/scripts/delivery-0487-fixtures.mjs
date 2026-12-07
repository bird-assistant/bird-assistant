// Actual production controllers/templates with controlled display data; native acceptance is separate.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {notesFixture} from './notes-workspace-0460-fixtures.mjs';
const ts=createRequire(import.meta.url)('typescript');
export const delivery087Kinds=['lookDefault','lookKingfisher','lookLongtail','lookLeft','lookExpanded','lookPinned','lookLocal','lookError','lookUnloaded','lookBusy','lookLong','lookPressed','lookApplyConsent','lookDiscardConsent','lookEnableConsent','lookDisableConsent','lookRecoverConsent','lookDefaultsConsent','lookExitConsent','lookCreditConsent','lookProfileSettings','lookProfileCalendar','lookProfilePinned','lookNotes','lookGuide','lookFloatWarblerRight','lookFloatKingfisherLeft','lookFloatLongtailFree','lookFloatLongtailOpen','lookFloatDragging'];
function options(method,host,module){const path='personal/appearance/index.ts',source=ts.createSourceFile(path,readFileSync(new URL('../miniprogram/'+path,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);let value;function visit(n){if(ts.isMethodDeclaration(n)&&n.name.getText(source)===method){const find=c=>{if(ts.isCallExpression(c)&&c.expression.getText(source)==='showAppModal')value=c.arguments[0];ts.forEachChild(c,find);};find(n);}ts.forEachChild(n,visit);}visit(source);if(!value)throw Error('Missing production confirmation '+method);return Function('current','photo','return ('+value.getText(source)+')').call(host,host.data.enabled,module('services/calendar-photo-catalog').calendarPhotos[0]);}
export function delivery087Fixture(kind,defaults,module,width,height,profile,project,personal){
 if(kind==='lookGuide'){const path='field/help/index';return {path,data:project(path,{...defaults(path),article:module('field/services/usage-guide').guideArticle('appearance')},width,height,'resize').data};}
 if(kind.startsWith('lookProfile')){const r=personal(kind==='lookProfileSettings'?'personalSettings':'personalCalendarSigned',width,height);if(kind==='lookProfilePinned')r.data.calendarSpotlight={...module('services/calendar-photo-catalog').calendarPhotos[0],pinned:true};return r;}
 if(kind==='lookNotes'||kind.startsWith('lookFloat')){const mapped=kind.endsWith('Open')?'notesOpen':kind.endsWith('Left')?'notesLeft':kind.endsWith('Free')||kind.endsWith('Dragging')?'notesSquare':kind==='lookNotes'?'notesOff':'notesRight',r=notesFixture(mapped,width,height,defaults,defaults('personal/appearance/index'));r.data.companionSource='/personal/assets/longtail.png';if(r.overlay){r.overlay.birdSource=kind.includes('Kingfisher')?'/personal/assets/kingfisher.png':kind.includes('Warbler')?'/assets/companion/warbler.png':'/personal/assets/longtail.png';r.overlay.birdMotion=!kind.endsWith('Dragging');r.overlay.dragging=kind.endsWith('Dragging');}return r;}
 const path='personal/appearance/index',p=project(path,{...defaults(path),ready:true,birdReady:{warbler:true,kingfisher:true,longtail:true},photoReady:true,dirty:true},width,height,'resize');p._active=true;p._baseline={version:1,bird:'warbler',motion:false,calendar:'auto',photo:''};
 if(['lookKingfisher','lookLeft','lookBusy','lookLong','lookPressed','lookApplyConsent'].includes(kind))Object.assign(p.data,{bird:'kingfisher',motion:true});
 if(['lookLongtail','lookExpanded'].includes(kind))p.data.bird='longtail';
 if(kind==='lookLeft')p.data.previewSide='left';
 if(kind==='lookExpanded')p.data.previewExpanded=true;
 if(['lookPinned','lookCreditConsent'].includes(kind))Object.assign(p.data,{calendar:'pinned',photo:'snowy-owl'});
 if(kind==='lookLocal')p.data.calendar='local';
 if(kind==='lookDisableConsent')p.data.enabled=true;
 if(kind==='lookError')p.data.error='外观设置尚未确认保存；请重新打开核对，原有笔记和开关保留。';
 if(kind==='lookUnloaded')Object.assign(p.data,{photoReady:false,birdReady:{warbler:false,kingfisher:false,longtail:false},photoNotice:'内置影像尚未加载；仍可设置小鸟，固定照片会在图片准备好后开放。'});
 if(kind==='lookBusy')p.data.busy=true;
 if(kind==='lookLong')p.data.notice='其他页面已更改外观；请重新载入核对后再应用。'.repeat(8);
 p.preview();
 let overlay;if(kind.endsWith('Consent')){const method=({lookApplyConsent:'apply',lookDiscardConsent:'discard',lookEnableConsent:'toggleEnabled',lookDisableConsent:'toggleEnabled',lookRecoverConsent:'recover',lookDefaultsConsent:'defaults',lookExitConsent:'back',lookCreditConsent:'credit'})[kind],dialogs=module('services/app-dialogs');let dialog;const host=dialogs.bindAppDialogs(v=>{if(v)dialog=v;});host.show();void dialogs.showAppModal(options(method,p,module));host.hide();overlay=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false},dialog,dialogValue:''},width,height,'fitDialog',true).data;}
 return {path,data:p.data,overlay};
}
