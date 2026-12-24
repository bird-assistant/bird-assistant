import {showAppActionSheet,showAppModal} from '../../services/app-dialogs';
import {beijingDateTime} from '../../services/observation-context';
import {privateSpace,userRoot} from '../../services/local-space';
import {localRepository,Observation} from '../../services/repository';

// Never take a file path from button data. Only a saved, current-library observation
// can name a source. Legacy store handles belong to the original library only.
function readable(row:Observation){
 const path=row.imagePath,root=userRoot();
 if(!privateSpace()||!root||row.mediaKind!=='audio'||row.sample||typeof path!=='string'||!row.id)return false;
 const own=path.startsWith(root+'/')&&/^asset-[\da-z]+-[\da-z]+(?:\.[\da-z]{1,6})?$/i.test(path.slice(root.length+1));
 const legacy=root===wx.env.USER_DATA_PATH&&/^(?:wxfile|https?):\/\/store[\/_][\w-][\w.-]*$/.test(path);
 return own||legacy;
}
const label=(r:Observation)=>Array.from((r.birdName==='待鉴定'?'现场录音':r.birdName)||'观察录音').slice(0,18).join('');
function filename(row:Observation){
 const name=row.mediaName;
 return typeof name==='string'&&!/[\\/\x00-\x1f]/.test(name)?name:'';
}
function detail(row:Observation){
 const when=row.observedAt?beijingDateTime(row.observedAt).slice(0,16):
   row.observedDate||'保存于 '+beijingDateTime(row.createdAt).slice(0,16);
 return [when,Array.from(filename(row).replace(/\.[^.]+$/,'')).slice(0,24).join('')].filter(Boolean).join(' · ');
}
function rows(){
 return localRepository().list().filter(readable);
}
export function selectedRecording(id:string){
 const row=rows().find(r=>r.id===id);
 if(!row)throw Error('这条录音已变化，请重新选择。');
 return {path:row.imagePath,name:label(row),extension:filename(row).match(/\.(\w+)$/)?.[1].toLowerCase()||''};
}
export async function audioSource(current:()=>boolean){
 // Keep all three choices in the initial viewport on short phones.
 const short=wx.getWindowInfo().windowHeight<850;
 const choice=await showAppActionSheet({
  title:'导入音频',content:short?'':'最长 5 分钟，文件不超过 24 MB。',
  itemList:['观察录音','微信文件','手机录音机导入说明'],
  descriptions:short?[]:['从本机已保存的观察中选一段声音','从聊天或文件传输助手选择音频文件','查看手机录音机的导入步骤']
 });
 if(!current()||choice.tapIndex<0)return null;
 if(choice.tapIndex===1)return '';
 if(choice.tapIndex===2){
  const answer=await showAppModal({title:'从手机录音机导入',
   content:'先在录音机中选中录音，点「分享」，作为文件发到微信文件传输助手。回到这里，点「选微信文件」。\n\n支持 MP3、M4A、AAC、WAV 和 OGG，最长 5 分钟、最大 24 MB。微信语音气泡不能直接导入。若不想转发，可用「现场录音」。',
   confirmText:'选微信文件',cancelText:'知道了'});
  return current()&&answer.confirm?'':null;
 }
 const list=rows();
 if(!list.length){
  await showAppModal({title:'还没有可用的观察录音',content:'在「识别」里录下鸟鸣，复核并保存为观察。也可以回到编辑器，点「现场录音」直接录进这一页。',showCancel:false,confirmText:'知道了'});
  return null;
 }
 // Bound the amount of data sent across the bridge even for long field histories.
 let start=0;
 while(current()){
  const group=list.slice(start,start+6),names=group.map(label);
  const details=group.map(detail);
  if(start)names.push('上一组');
  if(start+6<list.length)names.push('下一组');
  const {tapIndex}=await showAppActionSheet({title:'观察录音',content:'选中后会复制到手帐，原录音仍留在观察里。',itemList:names,descriptions:details});
  if(!current()||tapIndex<0||tapIndex>=names.length)return null;
  const row=group[tapIndex];
  if(row){
   if(selectedRecording(row.id).path!==row.imagePath)throw Error('所选录音已变化，请重新选择。');
   return row.id;
  }
  start+=names[tapIndex]==='上一组'?-6:6;
 }
 return null;
}
