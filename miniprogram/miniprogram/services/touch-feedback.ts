// Discrete, user-triggered selections only. Unsupported hardware stays silent;
// never retry with a stronger vibration or let feedback affect the operation.
let last=-Infinity;
export function softHaptic(){
 const now=Date.now();if(now>=last&&now-last<450)return;
 if(typeof wx==='undefined'||typeof wx.vibrateShort!=='function')return;
 last=now;try{const pending=wx.vibrateShort({type:'light',fail:()=>{}}) as any;pending?.catch?.(()=>{});}catch{}
}
