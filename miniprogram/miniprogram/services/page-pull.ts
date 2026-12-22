// Native pull gestures on non-feed pages share the feed's flock, timing and reduced motion.
const runs=new WeakMap<object,object>();
type Host={setData:(patch:any)=>void};
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
export function stopPagePull(page:Host){
  if(!runs.delete(page))return;
  page.setData({pagePull:false,pullLeaving:false});
  wx.stopPullDownRefresh?.();
}
export async function pagePull(page:Host,load:()=>Promise<unknown>,enabled=true){
  if(runs.has(page))return;
  if(!enabled){wx.stopPullDownRefresh?.();return;}
  const token={},start=Date.now();
  runs.set(page,token);
  page.setData({pagePull:true,pullLeaving:false});
  try{await load();}
  finally{
    const remaining=960-(Date.now()-start);
    if(remaining>0&&runs.get(page)===token)await pause(Math.min(960,remaining));
    if(runs.get(page)===token){
      page.setData({pullLeaving:true});
      await pause(100);
      if(runs.get(page)===token)stopPagePull(page);
    }
  }
}
