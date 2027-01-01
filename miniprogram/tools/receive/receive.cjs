'use strict';
// Local-only, one-time receiver. The browser UI binds only to loopback.
// No client-supplied file names, paths, commands or executable content.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path');
const {randomBytes,createCipheriv,createDecipheriv,createHash}=require('node:crypto');
const check=x=>{if(!x)throw Error('Unverified transfer')};
const hash=b=>createHash('sha256').update(b).digest();
function verifyFile(file){
 const fd=fs.openSync(file,'r'),sha=createHash('sha256');
 try{
  const read=n=>{const b=Buffer.alloc(n);let i=0;while(i<n){const k=fs.readSync(fd,b,i,n-i,null);check(k);i+=k}sha.update(b);return b};
  function part(n,keep){
   let h=2166136261,bytes;
   while(n){const b=read(keep?n:Math.min(n,262144));if(keep)bytes=b;
    for(let i=0;i<b.length;i++)h=Math.imul(h^b[i],16777619)>>>0;n-=b.length}
   check(h===read(4).readUInt32LE());return bytes;
  }
  check(read(8).toString()==='BIRDBK01');
  const len=read(4).readUInt32LE();check(len>0&&len<=6291456);
  const m=JSON.parse(part(len,true).toString('utf8'));
  check(m.kind==='bird-assistant-local-backup'&&Array.isArray(m.journals)&&Array.isArray(m.media)&&m.media.length<=4096);
  for(const item of m.media){check(Number.isSafeInteger(item.size)&&item.size>0&&item.size<=224*1048576);part(item.size,false)}
  check(!fs.readSync(fd,Buffer.alloc(1),0,1,null));
  return {sha:sha.digest(),journals:m.journals.length,media:m.media.length};
 }finally{fs.closeSync(fd)}
}
function receiver(folder,key){
 let seq=0,session,last,ack,fd=null,file='',left=0,sum=0;
 const state={total:0,parts:[],books:0,bytes:0,complete:false,stopped:false};
 const stop=()=>{state.stopped=true;if(fd!==null){fs.closeSync(fd);fd=null}key.fill(0)};
 function consume(packet){
  check(!state.stopped&&packet.length>=29&&packet.length<=262173);
  const nonce=packet.subarray(0,12),index=nonce.readUInt32BE(8);
  if(index===seq-1&&last&&hash(packet).equals(last))return ack;
  check(!state.complete&&index===seq&&index<100000&&(!session||session.equals(nonce.subarray(0,8))));
  const decipher=createDecipheriv('chacha20-poly1305',key,nonce,{authTagLength:16});
  decipher.setAuthTag(packet.subarray(-16));
  const plain=Buffer.concat([decipher.update(packet.subarray(12,-16)),decipher.final()]);
  const data=plain.subarray(1),op=plain[0];
  let reply=Buffer.from([op]);
  try{
   if(op===0){
    check(!seq&&data.length===4);const total=data.readUInt32BE();check(total>0&&total<=512);
    session=Buffer.from(nonce.subarray(0,8));state.total=total;
   }else if(op===1){
    check(fd===null&&state.parts.length<state.total&&data.length===4);
    left=data.readUInt32BE();sum+=left;check(left>16&&left<231*1048576&&sum<=1024*1048576);
    file=path.join(folder,'Yuji-'+String(state.parts.length+1).padStart(3,'0')+'-of-'+state.total+'.birdbackup');
    fd=fs.openSync(file+'.partial','wx',0o600);
   }else if(op===2){
    check(fd!==null&&data.length>0&&data.length<=left);
    check(fs.writeSync(fd,data)===data.length);left-=data.length;state.bytes+=data.length;
   }else if(op===3){
    check(fd!==null&&left===0);fs.fsyncSync(fd);fs.closeSync(fd);fd=null;
    const info=verifyFile(file+'.partial');check(info.sha.equals(data)&&!fs.existsSync(file));
    fs.renameSync(file+'.partial',file);reply=info.sha;state.books+=info.journals;
    state.parts.push({file:path.basename(file),sha256:info.sha.toString('hex'),journals:info.journals,media:info.media});
   }else{
    check(op===4&&seq&&fd===null&&state.total===state.parts.length&&!data.length);
    fs.writeFileSync(path.join(folder,'verified.json'),JSON.stringify({journals:state.books,files:state.parts},null,2),{flag:'wx',mode:0o600});
    state.complete=true;
   }
   const iv=Buffer.from(nonce);iv[8]|=128;
   const cipher=createCipheriv('chacha20-poly1305',key,iv,{authTagLength:16});
   ack=Buffer.concat([cipher.update(reply),cipher.final(),cipher.getAuthTag()]);
   last=hash(packet);seq++;return ack;
  }catch(e){stop();throw e}
 }
 const server=http.createServer((req,res)=>{
  if(req.method!=='POST'||req.url!=='/yuji'||(req.headers.origin&&req.headers.origin!=='https://servicewechat.com')||String(req.headers['content-type']).split(';')[0].trim().toLowerCase()!=='application/octet-stream'){
   res.writeHead(403).end();return;
  }
  let n=0;const buf=[];
  req.on('error',()=>{});req.on('data',b=>{n+=b.length;if(n>262173)req.destroy();else buf.push(b)});
  req.on('end',()=>{
   try{const answer=consume(Buffer.concat(buf));res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'});res.end(answer)}
   catch{res.writeHead(409).end()}
  });
 });
 server.maxConnections=8;server.requestTimeout=20000;server.headersTimeout=12000;
 return {server,state,stop,consume};
}
module.exports={receiver,verifyFile};
if(require.main===module){
 const interfaces=Object.values(os.networkInterfaces()).flat().filter(v=>v&&v.family==='IPv4'&&!v.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(v.address));
 if(!interfaces.length)throw Error('Connect your computer to a private Wi-Fi network first.');
 const QR=require('./qr.cjs'),key=randomBytes(32),urlKey=randomBytes(16).toString('hex');
 const folder=fs.mkdtempSync(path.join(__dirname,'Yuji-'));
 const {server,state,stop}=receiver(folder,key);
 const codes=[];
 const ui=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY');
  if(req.headers.host!=='127.0.0.1:'+ui.address().port||req.url!=='/'+urlKey){res.writeHead(404).end();return}
  res.setHeader('content-type','text/html;charset=utf-8');
  const heading=state.complete?'备份已核验':state.stopped?'连接已停止':state.total?'正在接收原件':'在羽迹中扫码';
  const note=state.complete?'打开下方目录，逐份导入安卓。核对原件前保留微信资料。':state.stopped?'请重新启动接收工具，用新的二维码重试。':state.total?'请保持手机亮屏，留在传输页。':'同一私人 Wi-Fi · 体验版 → 我的 → 迁移到安卓 → 选择资料并导出 → 扫码传到电脑';
  const stats=state.parts.map(p=>'<p>✓ '+p.file+'　'+p.journals+' 份手帐 · '+p.media+' 份素材</p>').join('');
  const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  res.end('<!doctype html><meta charset="utf-8">'+(state.complete||state.stopped?'':'<meta http-equiv="refresh" content="'+(state.total?2:5)+'">')+
   '<title>羽迹 · 手帐接收</title><style>body{background:#f3f5ee;color:#183d34;font:16px/1.7 system-ui;text-align:center}main{margin:5vh auto;padding:34px;max-width:810px;background:white;border-radius:25px;box-shadow:0 10px 50px #153d3412}h1{margin:10px}b{color:#376653}small{display:block;overflow-wrap:anywhere}figure{display:inline-block;margin:15px}svg{width:290px}</style>'+
   '<main><b>羽 迹　 /　私人手帐</b><h1>'+heading+'</h1>'+note+
   (!state.total&&!state.stopped?'<div>'+codes.join('')+'</div><small>只扫自己电脑上的码。多张时选择与手机同一网段的地址。请勿分享二维码。</small>':
   '<h2>'+state.parts.length+' / '+state.total+' 份文件　·　'+state.books+' 份手帐　·　'+(state.bytes/1048576).toFixed(1)+' MiB</h2>'+stats)+
   '<hr><small>'+esc(folder)+'</small><small>传输已加密，保存的文件含私人原件，请妥善保管。请保留终端窗口，完成后可关闭。</small></main>');
 });
 const quit=()=>{stop();server.close();ui.close()};
 process.once('SIGINT',quit);
 server.listen(0,'0.0.0.0',()=>{
  for(const nic of interfaces){
   const q=new QR(-1,0);q.addData('YUJI1|'+nic.address+'|'+server.address().port+'|'+key.toString('hex'));q.make();
   let svg='<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" viewBox="-4 -4 '+(q.modules.length+8)+' '+(q.modules.length+8)+'">';
   q.modules.forEach((row,y)=>row.forEach((b,x)=>{if(b)svg+='<rect x="'+x+'" y="'+y+'" width="1" height="1"/>'}));
   codes.push('<figure>'+svg+'</svg><figcaption>'+nic.address+'</figcaption></figure>');
  }
  ui.listen(0,'127.0.0.1',()=>{
   const url='http://127.0.0.1:'+ui.address().port+'/'+urlKey;
   console.log('Open locally: '+url+'\nSave to: '+folder+'\nKeep this window open. Ctrl+C to close.');
   if(process.platform==='win32')require('node:child_process').spawn('explorer.exe',[url],{stdio:'ignore'}).on('error',()=>{});
  });
 });
 setTimeout(quit,30*60000).unref();
}
