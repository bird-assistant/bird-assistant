import {companionData} from './assets/companion-data';
import {nativeDeadline} from '../services/native-deadline';
/** Reproducible art cache only. Never reads or modifies notes, observations or original media. */
const jobs:Partial<Record<'kingfisher'|'longtail',Promise<string>>>={};
export function prepareSprite(id:'kingfisher'|'longtail'){if(!['kingfisher','longtail'].includes(id))return Promise.reject(Error('小鸟样式不可用。'));if(jobs[id])return jobs[id]!;const job=copySprite(id).finally(()=>{if(jobs[id]===job)delete jobs[id];});jobs[id]=job;return job;}
async function copySprite(id:'kingfisher'|'longtail'){
 const art=companionData[id];if(!art)throw Error('小鸟样式不可用。');const fs=wx.getFileSystemManager(),folder=wx.env.USER_DATA_PATH+'/bird-assistant-appearance',path=folder+'/'+id+'-'+art.hash+'.png';
 const matches=()=>{try{const s=fs.statSync(path) as WechatMiniprogram.Stats;return s.isFile()&&s.size===art.bytes&&fs.readFileSync(path,'base64')===art.data;}catch{return false;}};
 if(matches())return path;try{fs.mkdirSync(folder,true);}catch{}
 const pending=path+'.'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.pending';let accepting=true;
 try{await nativeDeadline<void>((success,fail)=>fs.writeFile({filePath:pending,data:art.data,encoding:'base64',success:()=>{if(accepting)success();else try{fs.unlinkSync(pending);}catch{}},fail}),10000,'小鸟图片尚未完整保留。','companion-art-write');if(fs.readFileSync(pending,'base64')!==art.data)throw Error('copy');fs.renameSync(pending,path);if(!matches())throw Error('readback');return path;}catch{throw Error('小鸟图片尚未完整保存，原有样式保留。');}finally{accepting=false;try{fs.unlinkSync(pending);}catch{}}
}
