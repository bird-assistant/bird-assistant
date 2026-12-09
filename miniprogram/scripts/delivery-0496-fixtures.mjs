import {delivery070Fixture} from './delivery-0470-fixtures.mjs';
import {delivery072Fixture} from './delivery-0472-fixtures.mjs';
import {delivery082Fixture} from './delivery-0482-fixtures.mjs';
import {delivery083Fixture} from './delivery-0483-fixtures.mjs';
import {delivery085Fixture} from './delivery-0485-fixtures.mjs';
import {delivery086Fixture} from './delivery-0486-fixtures.mjs';
const forms={Help:[delivery082Fixture,'helpHome','_keyboard'],Ask:[delivery082Fixture,'askPick','_keyboard'],Web:[delivery083Fixture,'webReader','keyboard'],Discussion:[delivery070Fixture,'bookDiscussionEdit','keyboardChanged'],Post:[delivery072Fixture,'clipPostAudio','keyboardChanged'],Studio:[delivery085Fixture,'studioPost','keyboardChanged'],Encounter:[delivery086Fixture,'encounterTargets','keyboard']};
export const delivery096Kinds=['compatNearbyOpening','compatNearbyError','compatDevice','compatDeviceLong',...Object.keys(forms).flatMap(k=>['Overlay','Resize','LateFocus'].map(m=>'compat'+k+m)),'compatDialogOverlay','compatDialogResize','compatSheet','compatNotesOverlay','compatNotesResize'];
export function delivery096Fixture(kind,defaults,module,width,height,profile,project,personal){
 const call=(fn,k)=>fn(k,defaults,module,width,height,profile,project,personal),keyboard=Math.min(300,Math.round(height*.4));
 if(kind.startsWith('compatNearby')){const path='field/nearby/index',data={...defaults(path),busy:kind.endsWith('Opening'),error:kind.endsWith('Error')?'地图暂时没打开。可以重试，也可以先返回上一页。':''};return {path,data:project(path,data,width,height,'resize').data};}
 if(kind==='compatDevice'||kind==='compatDeviceLong'){
  const f=call(delivery082Fixture,'helpHome');f.data.deviceOpen=true;f.data.deviceInfo=module('field/services/display-report').displayReport(f.data.uiTheme);
  if(kind==='compatDeviceLong'){f.data.deviceInfo.device.model='受控长机型名称示意 · '.repeat(7);f.data.deviceNotice='复制未完成，显示信息仍保留。可以稍后重试，不会自动发送。';}
  return f;
 }
 for(const [name,[fn,base,handler]]of Object.entries(forms))if(['Overlay','Resize','LateFocus'].some(s=>kind==='compat'+name+s)){
  const f=call(fn,base),replay={height:keyboard,mode:kind.endsWith('Overlay')?'overlay':'resize',order:kind.endsWith('LateFocus')?'late-focus':'focus-first',handler};
  const p=project(f.path,f.data,width,height,'resize',false,replay);
  return {...f,data:p.data,...p.projectionWindow};
 }
 const help=call(delivery082Fixture,'helpHome'),mode=kind.endsWith('Resize')?'resize':'overlay';
 if(kind==='compatSheet'){
  const d={id:96,kind:'sheet',title:'选择要查看的资料',content:'原件、发送与本机副本分别保留。',options:['查看这份原件','查看已保存副本','返回继续编辑'],editable:false,showCancel:true,thumbnails:[],descriptions:['只读查看，不改变原记录','先核对文件，再决定下一步','保留当前文字与选择'],icons:['photo','folder','pen']};
  const p=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:false,note:{enabled:false},dialog:d},width,height,'fitDialog',true);
  return {...help,overlay:p.data};
 }
 const isNotes=kind.startsWith('compatNotes'),dialog=isNotes?null:{id:96,kind:'modal',title:'给这次相遇起个名字',content:'',options:[],editable:true,value:'水岸的一次相遇',placeholder:'保留自己的标题',confirmText:'保存',cancelText:'取消',showCancel:true,danger:false,thumbnails:[],descriptions:[],icons:[]};
 const background=project(help.path,help.data,width,height,'resize',false,{height:keyboard,mode,handler:'_keyboard'}),p=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:false,note:{enabled:false},dialog,dialogValue:dialog?.value||''},width,height,'fitDialog',true,{height:keyboard,mode,handler:'keyboardChanged'});
 const overlay=p.data;overlay.visible=true;
 if(isNotes){
  const view=p.viewport(),b=module('services/floating-note').noteBounds(view,true,{width:Math.min(330,width-24),height:400});
  Object.assign(overlay,{note:{enabled:true,expanded:true,docked:false,title:'水岸随记',titleHint:'标题（可选）',body:'先把看见的细节记下来，拿不准的鸟名以后再核对。',savedId:''},x:b.minX,y:b.minY,noteWidth:b.width,noteHeight:b.height,panelBodyHeight:Math.max(0,b.height-146),panelTextHeight:Math.max(64,b.height-204),panelMaxY:b.maxY,birdSource:'/assets/companion/warbler.png'});
 }
 return {...help,data:background.data,overlay,...p.projectionWindow};
}

