import {journalPresets} from './journal-presets-data';
import {newJournalBackground} from './journal-background';
import {nativeDeadline} from './native-deadline';
const jobs=new Map<string,Promise<ReturnType<typeof newJournalBackground>>>();
export function journalPresetOptions(ratio:string){const key=(['3:4','1:1','4:3'].includes(ratio)?ratio:'3:4') as '3:4'|'1:1'|'4:3';return journalPresets.map(p=>({...p,variant:p.variants[key],thumb:'/journal/assets/papers/'+p.variants[key].file}));}
async function loadPaperPackage(name:string){
  if(typeof require.async!=='function')throw new Error('当前微信暂不能读取纸笺素材，请更新后重试；已有手帐仍保留。');
  const loaded=name==='paper-art-a'?require.async('../paper-art-a/ready.js'):name==='paper-art-b'?require.async('../paper-art-b/ready.js'):require.async('../paper-art-c/ready.js');
  await nativeDeadline<void>((resolve,reject)=>loaded.then(()=>resolve(),reject),15000,'纸笺素材准备超时，可重试。','journal-paper-package');
}
/** Copy an immutable bundled original once so a cold journal deck needs no art package. */
export async function prepareJournalPreset(id:string,ratio:string){
  if(!['3:4','1:1','4:3'].includes(ratio))throw new Error('请选择支持的手帐比例。');
  const preset=journalPresetOptions(ratio).find(p=>p.id===id);if(!preset)throw new Error('请选择现有纸笺。');
  const key=preset.variant.file,old=jobs.get(key);if(old)return old;
  const job=(async()=>{const fs=wx.getFileSystemManager(),folder=wx.env.USER_DATA_PATH+'/journal-presets-v1',path=folder+'/'+key;
    const background=()=>newJournalBackground(path,ratio==='4:3'?1200:900,ratio==='3:4'?1200:900,true);
    try{if((fs.statSync(path) as WechatMiniprogram.Stats).size===preset.variant.bytes)return background();}catch{}
    await loadPaperPackage(preset.package);try{fs.mkdirSync(folder,true);}catch{}
    const temporary=path+'.pending';let listening=true;
    try{await nativeDeadline<void>((resolve,reject)=>fs.copyFile({srcPath:preset.package+'/assets/'+key,destPath:temporary,success:()=>{if(listening)resolve();else try{fs.unlinkSync(temporary);}catch{}},fail:reject}),12000,'纸笺原件保存超时，可重试。','journal-paper-copy');
      if((fs.statSync(temporary) as WechatMiniprogram.Stats).size!==preset.variant.bytes)throw new Error('纸笺原件未完整保存，可重试。');
      try{fs.unlinkSync(path);}catch{}fs.renameSync(temporary,path);return background();
    }finally{listening=false;try{fs.unlinkSync(temporary);}catch{}}
  })();jobs.set(key,job);try{return await job;}finally{jobs.delete(key);}
}
