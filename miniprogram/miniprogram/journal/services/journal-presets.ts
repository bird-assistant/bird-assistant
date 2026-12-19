import {withJournalQuotaRecovery} from '../../services/journal-output-storage';
import {journalPresets} from './journal-presets-data';
import {newJournalBackground} from '../../services/journal-background';
import {downloadJournalPaper,previewRemotePaper} from '../../services/journal-remote-assets';
const jobs=new Map<string,Promise<ReturnType<typeof newJournalBackground>>>();
export function journalPresetOptions(ratio:string){const key=(['3:4','1:1','4:3'].includes(ratio)?ratio:'3:4') as '3:4'|'1:1'|'4:3';return journalPresets.map(p=>({...p,variant:p.variants[key],thumb:'/journal/assets/papers/'+p.variants[key].file}));}
let lastPaper:{name:string;result:Promise<string>}|undefined;
export function previewPaper(preset:ReturnType<typeof journalPresetOptions>[number]){
  const name=preset.variant.file;
  if(lastPaper?.name===name)return lastPaper.result;
  const result=loadPreview(preset);
  lastPaper={name,result};
  result.catch(()=>{if(lastPaper?.result===result)lastPaper=undefined;});
  return result;
}
async function loadPreview(preset:ReturnType<typeof journalPresetOptions>[number]){
  return previewRemotePaper(preset.variant.file);
}
export async function prepareJournalPreset(id:string,ratio:string){
  if(!['3:4','1:1','4:3'].includes(ratio))throw new Error('请选择支持的手帐比例。');
  const preset=journalPresetOptions(ratio).find(p=>p.id===id);if(!preset)throw new Error('请选择现有纸笺。');
  const key=preset.variant.file,old=jobs.get(key);if(old)return old;
  const job=(async()=>{const fs=wx.getFileSystemManager(),folder=wx.env.USER_DATA_PATH+'/journal-presets-v1',path=folder+'/'+key;
    const background=()=>newJournalBackground(path,ratio==='4:3'?1200:900,ratio==='3:4'?1200:900,true);
    try{if((fs.statSync(path) as WechatMiniprogram.Stats).size===preset.variant.bytes)return background();}catch{}
    await withJournalQuotaRecovery(()=>downloadJournalPaper(key,folder));
    return background();
  })();jobs.set(key,job);try{return await job;}finally{jobs.delete(key);}
}
