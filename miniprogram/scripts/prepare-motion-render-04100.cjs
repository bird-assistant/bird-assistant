// Decode a recorded real API event with the compiled production LiveVision reader.
// Only the socket/session bridges are controlled; no species candidate is invented.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const arg=name=>process.argv[process.argv.indexOf(name)+1];
if(!process.argv.includes('--event')||!process.argv.includes('--out'))throw Error('Use --event event.json --out frame.json');
const event=JSON.parse(fs.readFileSync(arg('--event'),'utf8'));
const network=require(path.join(root,'.test-build/services/vision-network.js'));
network.sessionRequest=async()=>({});let receive,result;
global.wx={connectSocket:()=>({onMessage:f=>receive=f,onClose(){},onError(){},close(){}})};
const {LiveVision}=require(path.join(root,'.test-build/services/vision-live.js'));
const live=new LiveVision({}, {},()=>'quick',()=>{},frame=>result=frame,message=>{throw Error(message);},true);
try{
 live.connection={origin:'http://127.0.0.1:18001',header:{}};live.path='/api/v1/vision/sessions/'+event.session_id;live.listen();
 receive({data:JSON.stringify({type:'vision.session.started',session_id:event.session_id})});
 live.pending={id:event.frame_id,capturedAt:event.captured_at,image:new ArrayBuffer(0)};
 receive({data:JSON.stringify(event)});
 if(!result)throw Error('The production reader did not accept this recorded event');
 fs.writeFileSync(arg('--out'),JSON.stringify({...result,image:undefined},null,2)+'\n');
 console.log(result.tracks.map(t=>({id:t.id,appearance:t.appearance,label:t.label})));
}finally{live.stop();}
