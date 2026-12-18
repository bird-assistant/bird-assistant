import {nativeDeadline} from '../../services/native-deadline';
import {Strip,Run,live,sequence,FPS} from './loop-frames';

// A full-canvas textured quad. Top-down decoder pixels need inverted texture Y in WebGL.
export function surface(width:number,height:number){
 const canvas=wx.createOffscreenCanvas({type:'webgl',width,height});
 const gl=canvas.getContext('webgl');
 if(!gl)throw Error('当前设备无法录制画布，请改用 GIF。');
 const program=gl.createProgram();
 function shader(type:number,text:string){
  const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('视频渲染不可用，请改用 GIF。');
  gl.attachShader(program,s);gl.deleteShader(s);
 }
 shader(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 uv;void main(){uv=p*vec2(.5,-.5)+.5;gl_Position=vec4(p,0.,1.);}');
 shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec2 uv;uniform sampler2D img;void main(){gl_FragColor=texture2D(img,uv);}');
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('视频合成不可用，请改用 GIF。');
 gl.useProgram(program);
 const pos=gl.getAttribLocation(program,'p'),buffer=gl.createBuffer(),texture=gl.createTexture();
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 gl.bindTexture(gl.TEXTURE_2D,texture);
 for(const flag of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,flag,gl.CLAMP_TO_EDGE);
 for(const flag of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,flag,gl.LINEAR);
 gl.viewport(0,0,width,height);
 return {canvas,draw(pixels:Uint8Array){
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.flush();
  if(gl.getError()!==gl.NO_ERROR)throw Error('视频帧绘制中断，请改用 GIF。');
 },dispose(){gl.deleteBuffer(buffer);gl.deleteTexture(texture);gl.deleteProgram(program);canvas.width=canvas.height=1;}};
}
export async function recordMovie(strip:Strip,bounce:boolean,run:Run){
 const {width,height,frames}=strip,ids=sequence(frames.length,bounce);
 const screen=surface(width,height);
 let recorder:WechatMiniprogram.MediaRecorder|undefined,removed=false;
 const dispose=()=>{
  if(removed)return;removed=true;
  try{void Promise.resolve(recorder?.destroy()).catch(()=>{});}catch{}
  try{screen.dispose();}catch{}
 };
 run.stop=dispose;
 try{
  const rec=recorder=wx.createMediaRecorder(screen.canvas,{width,height,fps:FPS,gop:FPS,videoBitsPerSecond:1500,duration:20});
  const phase=(name:'start'|'stop')=>nativeDeadline<string>((resolve,reject)=>{
   const event=(result?:{tempFilePath?:string})=>{rec.off(name,event);resolve(result?.tempFilePath||'');};
   rec.on(name,event);
   return Promise.resolve(rec[name]()).then(value=>{
    if(name==='start'||value?.tempFilePath)event(value);
   },reject);
  },8000,'视频合成超时，请改用 GIF。','loop-movie');
  await phase('start');
  for(const i of ids){
   live(run);
   await nativeDeadline<void>((resolve,reject)=>{
    let drawn=false,accepted=false;
    const work=rec.requestFrame(()=>{
     try{live(run);screen.draw(frames[i]);drawn=true;if(accepted)resolve();}catch(error){reject(error);}
    });
    return Promise.resolve(work).then(()=>{accepted=true;if(drawn)resolve();},reject);
   },2500,'合成视频帧超时，请改用 GIF。','loop-movie-frame');
  }
  live(run);
  const path=await phase('stop');
  if(!path)throw Error('未取得合成视频，请尝试 GIF。');
  return path;
 }finally{dispose();run.stop=undefined;}
}
