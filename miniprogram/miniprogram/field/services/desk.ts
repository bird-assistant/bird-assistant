import {Plan,Work,streamPlan} from './local-backup';
import {SyncHash} from './media-sha256';
import {sealBox} from './box';
import {protectedDirectory} from '../../services/protected-local-data';

const hex=(b:Uint8Array)=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
const parse=(s:string)=>new Uint8Array(s.match(/../g)!.map(v=>parseInt(v,16)));
export function pairing(qr:string){
  const match=/^YUJI1\|([0-9.]{7,15})\|([1-9]\d{3,4})\|([a-f0-9]{64})$/.exec(qr);
  if(!match)throw Error('请扫描电脑接收工具显示的一次性二维码。');
  const ip=match[1],port=Number(match[2]),parts=ip.split('.');
  if(parts.length!==4||parts.some(p=>!/^([1-9]\d{0,2}|0)$/.test(p)||Number(p)>255)||
     !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)||port<1024||port>65535)
    throw Error('仅支持本地私有网络。请核对自己电脑的地址。');
  return {ip,url:'http://'+ip+':'+port+'/yuji',key:parse(match[3])};
}
const unreachable='未收到电脑确认。请检查两端是否在同一私人 Wi-Fi，允许电脑接收连接。原稿保留，重新启动接收工具后再扫码。';
const post=(url:string,data:ArrayBuffer)=>new Promise<ArrayBuffer>((resolve,reject)=>{
  wx.request({url,data,method:'POST',header:{'content-type':'application/octet-stream'},
    responseType:'arraybuffer',dataType:'other',timeout:18000,
    success:r=>r.statusCode===200&&r.data instanceof ArrayBuffer?resolve(r.data):reject(Error(unreachable)),
    fail:()=>reject(Error(unreachable))});
});
export async function sendToDesk(peer:ReturnType<typeof pairing>,plans:Plan[],work:Work,update:(n:number,msg:string)=>void){
  const origin=protectedDirectory(),prefix=await new Promise<Uint8Array>((resolve,reject)=>{
    wx.getRandomValues({length:8,success:r=>resolve(new Uint8Array(r.randomValues)),fail:()=>reject(Error('暂时无法安全连接，请更新微信。'))});
  });
  if(prefix.length!==8||!plans.length||plans.length>512)throw Error('请减少所选资料后重试。');
  const active=()=>{if(protectedDirectory()!==origin||work.current&&!work.current())throw Error('传输已停止，原件保留。');};
  let seq=0,done=0;
  const total=plans.reduce((n,x)=>n+x.bytes,0);
  async function frame(tag:number,body:Uint8Array){
    active();
    const nonce=new Uint8Array(12);nonce.set(prefix);new DataView(nonce.buffer).setUint32(8,seq++);
    const plain=new Uint8Array(body.length+1);plain[0]=tag;plain.set(body,1);
    const wire=new Uint8Array(plain.length+28);wire.set(nonce);wire.set(sealBox(peer.key,nonce).encrypt(plain),12);
    // A retry resends the same ciphertext. Replies use the disjoint upper half.
    const send=()=>post(peer.url,wire.buffer);
    let reply:ArrayBuffer;
    try{reply=await send();}catch{active();reply=await send();}
    active();nonce[8]|=128;
    try{return sealBox(peer.key,nonce).decrypt(new Uint8Array(reply)) as Uint8Array;}
    catch{throw Error('电脑回执未通过验证。请保留原件并重新配对。');}
  }
  try{
    const start=new Uint8Array(4);new DataView(start.buffer).setUint32(0,plans.length);
    await frame(0,start);
    for(let i=0;i<plans.length;i++){
      const p=plans[i],digest=new SyncHash(),label='第 '+(i+1)+' / '+plans.length+' 份';
      const length=new Uint8Array(4);new DataView(length.buffer).setUint32(0,p.bytes);
      await frame(1,length);
      await streamPlan(p,work,async b=>{
        digest.update(b);await frame(2,b);done+=b.length;
        update(Math.min(99,Math.floor(done/total*100)),label+' · 已发送 '+(done/1048576).toFixed(1)+' MiB');
      });
      update(99*done/total,label+' · 电脑正在核对原件');
      const sha=digest.hex();
      if(hex(await frame(3,parse(sha)))!==sha)throw Error('电脑与手机的副本不一致，请保留原件。');
    }
    await frame(4,new Uint8Array(0));active();
    update(100,'电脑已核验 '+plans.length+' 份文件 · '+plans.reduce((n,v)=>n+v.count,0)+' 份手帐。请另存并在安卓核对。');
  }finally{peer.key.fill(0);}
}
