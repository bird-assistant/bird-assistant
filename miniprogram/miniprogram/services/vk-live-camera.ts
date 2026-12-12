import {encodeCameraFrame,EncodedCameraFrame,warmCameraEncoder} from './canvas-readback';
import {beginChunkedWorkerEncode,ChunkedEncodeSession,isIosCameraHost} from './jpeg-worker';
const STRIPS=8;
const VS='attribute vec2 a_position;attribute vec2 a_texCoord;uniform mat3 displayTransform;uniform float u_zoom;uniform float u_flipY;varying vec2 v_texCoord;void main(){vec3 p=displayTransform*vec3(a_position,0.0);gl_Position=vec4(p.x*u_zoom,p.y*u_zoom*u_flipY,p.z,1.0);v_texCoord=a_texCoord;}';
const FS='precision highp float;uniform sampler2D y_texture;uniform sampler2D uv_texture;varying vec2 v_texCoord;void main(){float Y=texture2D(y_texture,v_texCoord).r;vec4 uv=texture2D(uv_texture,v_texCoord);float U=uv.r-0.5;float V=uv.a-0.5;gl_FragColor=vec4(Y+1.402*V,Y-0.344*U-0.714*V,Y+1.772*U,1.0);}';
export interface VkLiveTarget {maxSide:number;accept:(encoded:EncodedCameraFrame,motionSig?:number[])=>boolean;}
export interface VkPhotoCapture {image:ArrayBuffer;width:number;height:number;}
type Waiter={resolve:(p:VkPhotoCapture)=>void;reject:(e:Error)=>void;};
type VaoExt={createVertexArrayOES:()=>unknown;bindVertexArrayOES:(v:unknown)=>void;deleteVertexArrayOES?:(v:unknown)=>void;};
type Gl=WechatMiniprogram.CanvasRenderingContext.WebGLRenderingContext;
type GlProg=ReturnType<Gl['createProgram']>;type GlBuf=ReturnType<Gl['createBuffer']>;type GlUni=ReturnType<Gl['getUniformLocation']>;type GlFbo=ReturnType<Gl['createFramebuffer']>;type GlTex=ReturnType<Gl['createTexture']>;
type VkFrameC=WechatMiniprogram.VKFrame&{getCameraTexture:(g:Gl,f?:string)=>WechatMiniprogram.YUVTextureRes;};
type Job={kind:'live'|'photo';state:'pending_fbo'|'reading'|'encoding';w:number;h:number;q:number;si:number;ts:number;rps:number;maxMs:number;target?:VkLiveTarget;waiter?:Waiter;ws:ChunkedEncodeSession|null;fb:Uint8Array|null;};

export function canUseVkLiveCamera():boolean{return isIosCameraHost()&&typeof wx!=='undefined'&&typeof wx.createVKSession==='function';}
function capSize(cw:number,ch:number,maxS:number){const vw=Math.max(1,cw),vh=Math.max(1,ch),s=Math.min(1,maxS/Math.max(vw,vh));return {w:Math.max(16,Math.round(vw*s)&~3),h:Math.max(16,Math.round(Math.round(vh*s)/STRIPS)*STRIPS)};}
function hasPix(b:Uint8Array){const l=b.byteLength;if(l<64)return false;const s=Math.max(4,Math.floor(l/64)&~3);for(let i=0;i<l-3;i+=s)if(b[i]||b[i+1]||b[i+2])return true;return false;}
function motionSig(b:Uint8Array){const s:number[]=[],mp=Math.max(0,b.byteLength/4-1);for(let i=0;i<64;i++){const p=Math.floor(i*mp/63)*4;s.push(((b[p]||0)*3+(b[p+1]||0)*6+(b[p+2]||0))/10);}return s;}
function dpr(){try{const d=wx.getWindowInfo?.()?.pixelRatio??wx.getSystemInfoSync?.()?.pixelRatio??2;return Number.isFinite(d)?Math.min(2,Math.max(1,d)):2;}catch{return 2;}}

export class VkLiveCamera {
 private gl:Gl|null=null;private sess:WechatMiniprogram.VKSession|null=null;
 private prog:GlProg=null;private pBuf:GlBuf=null;private tBuf:GlBuf=null;private vao:unknown=null;private ext:VaoExt|null=null;
 private pLoc=-1;private tLoc=-1;private dtLoc:GlUni=null;private zLoc:GlUni=null;private fLoc:GlUni=null;
 private fbo:GlFbo=null;private fTex:GlTex=null;private fW=0;private fH=0;private sBuf:Uint8Array|null=null;
 private raf=0;private sTimer?:ReturnType<typeof setTimeout>;private rTimer?:ReturnType<typeof setTimeout>;
 private att=0;private ver:'v1'|'v2'='v1';private stopped=false;private ready=false;private zoom=1;private ratio=2;
 private waiter:Waiter|null=null;private job:Job|null=null;
 private stats={frames:0,captures:0,photos:0,maxReadMs:0,maxEncodeMs:0,width:0,height:0,captureWidth:0,captureHeight:0,vkVersion:'v1',fallbackReason:''};

 constructor(private canvas:WechatMiniprogram.Canvas,private vW:number,private vH:number,private fbCanvas:WechatMiniprogram.Canvas|null,
  private getTarget:()=>VkLiveTarget|null,private onReady:()=>void,private onFallback:(r:string)=>void){}
 diagnostics(){return {...this.stats};}
 setZoom(v:number){if(Number.isFinite(v))this.zoom=Math.max(1,Math.min(5,v));}
 resize(w:number,h:number){if(!this.stopped&&w>0&&h>0){this.vW=w;this.vH=h;this.sizeCanvas();}}
 capturePhoto():Promise<VkPhotoCapture>{
  if(this.stopped||!this.sess)return Promise.reject(Error('取景已停止'));
  if(this.waiter||this.job?.kind==='photo')return Promise.reject(Error('正在保存上一张照片'));
  return new Promise((resolve,reject)=>{this.waiter={resolve,reject};});
 }
 start(){
  if(this.stopped)return;this.ratio=dpr();this.sizeCanvas();warmCameraEncoder();
  const gc=this.canvas.getContext as (t:string,o?:object)=>Gl|null;
  const gl=gc.call(this.canvas,'webgl',{antialias:false,alpha:false,depth:false,stencil:false,preserveDrawingBuffer:false})||gc.call(this.canvas,'webgl');
  if(!gl){this.fail('webgl-unavailable');return;}this.gl=gl;
  if(!this.initGl(gl)){this.fail('shader-init-failed');return;}
  this.sTimer=setTimeout(()=>{if(!this.stopped&&!this.ready)this.fail('vk-start-timeout');},4500);
  this.boot('v1');
 }
 private boot(v:'v1'|'v2'){
  const gl=this.gl;if(this.stopped||!gl)return;this.ver=v;this.stats.vkVersion=v;
  let s:WechatMiniprogram.VKSession;
  try{s=wx.createVKSession({track:{plane:{mode:v==='v2'?3:1}},version:v,gl});}
  catch{if(v==='v1'){this.boot('v2');return;}this.fail('vk-create-failed');return;}
  this.sess=s;this.launch(s);
 }
 private launch(s:WechatMiniprogram.VKSession){
  if(this.stopped||this.sess!==s)return;
  const retryV2=()=>{this.sess=null;try{s.destroy();}catch{}this.boot('v2');};
  try{
   s.start((err?:unknown)=>{
    if(this.stopped||this.sess!==s)return;
    if(err){
     if(++this.att===1&&this.ver==='v1'){this.rTimer=setTimeout(()=>{this.rTimer=undefined;this.launch(s);},180);return;}
     if(this.ver==='v1'){retryV2();return;}
     this.fail('vk-start-error');return;
    }
    s.on?.('resize',()=>{if(!this.stopped)this.sizeCanvas();});
    const tick=()=>{if(!this.stopped&&this.sess===s){this.raf=s.requestAnimationFrame(tick);this.step(s);}};
    this.raf=s.requestAnimationFrame(tick);
   });
  }catch{if(this.ver==='v1')retryV2();else this.fail('vk-start-throw');}
 }
 private sizeCanvas(){
  const w=Math.max(2,Math.round(this.vW*this.ratio)),h=Math.max(2,Math.round(this.vH*this.ratio));
  this.canvas.width=w;this.canvas.height=h;this.stats.width=w;this.stats.height=h;
 }
 private initGl(gl:Gl):boolean{
  try{
   const sh=(t:number,src:string)=>{const o=gl.createShader(t);if(!o)return null;gl.shaderSource(o,src);gl.compileShader(o);if(gl.getShaderParameter&&gl.getShaderParameter(o,gl.COMPILE_STATUS)===false){gl.deleteShader(o);return null;}return o;};
   const vs=sh(gl.VERTEX_SHADER,VS),fs=sh(gl.FRAGMENT_SHADER,FS);if(!vs||!fs){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);return false;}
   const pr=gl.createProgram();if(!pr){gl.deleteShader(vs);gl.deleteShader(fs);return false;}
   gl.attachShader(pr,vs);gl.attachShader(pr,fs);gl.deleteShader(vs);gl.deleteShader(fs);gl.linkProgram(pr);
   if(gl.getProgramParameter&&gl.getProgramParameter(pr,gl.LINK_STATUS)===false){gl.deleteProgram(pr);return false;}
   this.prog=pr;gl.useProgram(pr);
   gl.uniform1i(gl.getUniformLocation(pr,'y_texture'),5);gl.uniform1i(gl.getUniformLocation(pr,'uv_texture'),6);
   this.dtLoc=gl.getUniformLocation(pr,'displayTransform');this.zLoc=gl.getUniformLocation(pr,'u_zoom');this.fLoc=gl.getUniformLocation(pr,'u_flipY');
   this.pLoc=gl.getAttribLocation(pr,'a_position');this.tLoc=gl.getAttribLocation(pr,'a_texCoord');
   const ext=(gl.getExtension?.('OES_vertex_array_object') as VaoExt|null)||null;this.ext=ext;
   if(ext){this.vao=ext.createVertexArrayOES();ext.bindVertexArrayOES(this.vao);}
   const mk=(loc:number,arr:number[])=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(loc);return b;};
   this.pBuf=mk(this.pLoc,[1,1,-1,1,1,-1,-1,-1]);this.tBuf=mk(this.tLoc,[1,1,0,1,1,0,0,0]);
   if(ext)ext.bindVertexArrayOES(null);
   return true;
  }catch{return false;}
 }
 private ensureFbo(gl:Gl,w:number,h:number):boolean{
  if(this.fbo&&this.fTex&&this.fW===w&&this.fH===h)return true;
  this.dropFbo(gl);
  const fb=gl.createFramebuffer(),tx=gl.createTexture();
  if(!fb||!tx){if(fb)gl.deleteFramebuffer(fb);if(tx)gl.deleteTexture(tx);return false;}
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tx);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tx,0);
  const ok=!gl.checkFramebufferStatus||gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(!ok){gl.deleteFramebuffer(fb);gl.deleteTexture(tx);return false;}
  this.fbo=fb;this.fTex=tx;this.fW=w;this.fH=h;return true;
 }
 private dropFbo(gl:Gl){if(this.fbo){try{gl.deleteFramebuffer(this.fbo);}catch{}this.fbo=null;}if(this.fTex){try{gl.deleteTexture(this.fTex);}catch{}this.fTex=null;}this.fW=this.fH=0;}
 private draw(gl:Gl,yt:GlTex,ut:GlTex,dt:Float32Array,flip:number){
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.useProgram(this.prog);
  if(this.ext&&this.vao)this.ext.bindVertexArrayOES(this.vao);
  else{gl.bindBuffer(gl.ARRAY_BUFFER,this.pBuf);gl.vertexAttribPointer(this.pLoc,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(this.pLoc);gl.bindBuffer(gl.ARRAY_BUFFER,this.tBuf);gl.vertexAttribPointer(this.tLoc,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(this.tLoc);}
  gl.uniformMatrix3fv(this.dtLoc,false,dt);gl.uniform1f(this.zLoc,this.zoom);gl.uniform1f(this.fLoc,flip);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.activeTexture(gl.TEXTURE0+5);gl.bindTexture(gl.TEXTURE_2D,yt);gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,ut);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  if(this.ext)this.ext.bindVertexArrayOES(null);
 }
 private startJob(gl:Gl,yt:GlTex,ut:GlTex,dt:Float32Array,kind:'live'|'photo',maxS:number,q:number,target?:VkLiveTarget,waiter?:Waiter){
  const {w,h}=capSize(this.canvas.width,this.canvas.height,maxS);
  if(!this.ensureFbo(gl,w,h)){waiter?.reject(Error('当前取景画面暂不可用，请重试'));return;}
  try{gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.viewport(0,0,w,h);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);this.draw(gl,yt,ut,dt,-1);gl.flush?.();}
  finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);}
  this.stats.captureWidth=w;this.stats.captureHeight=h;
  const rps=Math.max(1,Math.ceil(h/STRIPS)),ws=beginChunkedWorkerEncode({width:w,height:h,quality:q,needMotion:kind==='live'},()=>!this.stopped);
  const job:Job={kind,state:'pending_fbo',w,h,q,si:0,ts:Math.ceil(h/rps),rps,maxMs:0,target,waiter,ws,fb:ws?null:new Uint8Array(w*h*4)};
  this.job=job;
  if(ws)void ws.result.then(res=>{
   if(this.stopped||this.job!==job)return;this.job=null;this.stats.maxEncodeMs=Math.max(this.stats.maxEncodeMs,res.encodeMs);
   if(res.skipped||!res.image){if(job.kind==='photo')job.waiter?.reject(Error('当前取景画面暂不可用，请重试'));return;}
   if(job.kind==='photo'){this.stats.photos++;job.waiter?.resolve({image:res.image,width:res.width,height:res.height});}
   else{this.stats.captures++;job.target?.accept({image:res.image,width:res.width,height:res.height,prepareMs:job.maxMs,encodeMs:res.encodeMs,native:true,encoder:'vk-webgl-pipelined'},res.motionSig);}
  },err=>{if(this.job===job)this.job=null;if(job.kind==='photo')job.waiter?.reject(err instanceof Error?err:Error('照片保存失败，请重试'));});
 }
 private readStrip(gl:Gl){
  const job=this.job;if(!job||job.state!=='reading')return;
  const y0=job.si*job.rps,rows=Math.min(job.rps,job.h-y0),bytes=job.w*rows*4,off=y0*job.w*4,fin=job.si>=job.ts-1;
  if(!this.sBuf||this.sBuf.byteLength<bytes)this.sBuf=new Uint8Array(bytes);
  const view=this.sBuf.byteLength===bytes?this.sBuf:this.sBuf.subarray(0,bytes),t0=Date.now();
  try{gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.pixelStorei(gl.PACK_ALIGNMENT,4);gl.readPixels(0,y0,job.w,rows,gl.RGBA,gl.UNSIGNED_BYTE,view);}
  catch{this.abort('读取取景画面失败');return;}
  finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);}
  const ms=Math.max(0,Date.now()-t0);job.maxMs=Math.max(job.maxMs,ms);this.stats.maxReadMs=Math.max(this.stats.maxReadMs,ms);job.si++;
  if(job.ws){if(!job.ws.pushStrip(off,this.sBuf.slice(0,bytes).buffer,fin)){this.abort('取景画面编码失败');return;}if(fin)job.state='encoding';return;}
  if(job.fb){
   job.fb.set(view,off);if(!fin)return;job.state='encoding';
   if(!hasPix(job.fb)||!this.fbCanvas){this.job=null;if(job.kind==='photo')job.waiter?.reject(Error('当前取景画面暂不可用，请重试'));return;}
   const msig=job.kind==='live'?motionSig(job.fb):undefined,st=Date.now(),fo={width:job.w,height:job.h,data:job.fb.buffer} as WechatMiniprogram.OnCameraFrameCallbackResult;
   const ok=(e:EncodedCameraFrame)=>{if(this.stopped||this.job!==job)return;this.job=null;const em=Math.max(0,Date.now()-st);this.stats.maxEncodeMs=Math.max(this.stats.maxEncodeMs,em);if(job.kind==='photo'){this.stats.photos++;job.waiter?.resolve({image:e.image,width:e.width,height:e.height});}else{this.stats.captures++;job.target?.accept({...e,prepareMs:job.maxMs,encodeMs:em,encoder:'vk-canvas-pipelined'},msig);}};
   try{const enc=encodeCameraFrame(this.fbCanvas,fo,job.q,Math.max(job.w,job.h),()=>!this.stopped);if(enc instanceof Promise)void enc.then(ok,e=>{if(this.job===job)this.job=null;if(job.kind==='photo')job.waiter?.reject(e instanceof Error?e:Error('照片保存失败'));});else if(enc)ok(enc);else{this.job=null;if(job.kind==='photo')job.waiter?.reject(Error('照片保存失败'));}}
   catch(e){this.job=null;if(job.kind==='photo')job.waiter?.reject(e instanceof Error?e:Error('照片保存失败'));}
  }
 }
 private abort(r:string){const j=this.job;this.job=null;if(!j)return;j.ws?.abort();if(j.kind==='photo')j.waiter?.reject(Error(r));}
 private step(s:WechatMiniprogram.VKSession){
  const gl=this.gl;if(!gl||!this.prog)return;
  const f=s.getVKFrame(this.canvas.width,this.canvas.height) as VkFrameC|null;if(!f)return;
  let tx:WechatMiniprogram.YUVTextureRes|null=null;try{tx=f.getCameraTexture(gl,'yuv');}catch{try{tx=f.getCameraTexture(gl);}catch{return;}}
  const dt=f.getDisplayTransform();if(!tx?.yTexture||!tx?.uvTexture||!dt)return;
  if(this.job?.state==='reading')this.readStrip(gl);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
  this.draw(gl,tx.yTexture,tx.uvTexture,dt,1);this.stats.frames++;
  if(!this.ready){this.ready=true;if(this.sTimer){clearTimeout(this.sTimer);this.sTimer=undefined;}if(this.rTimer){clearTimeout(this.rTimer);this.rTimer=undefined;}this.onReady();}
  if(this.job){if(this.job.state==='pending_fbo')this.job.state='reading';return;}
  if(this.waiter){const w=this.waiter;this.waiter=null;this.startJob(gl,tx.yTexture,tx.uvTexture,dt,'photo',1280,.92,undefined,w);return;}
  const tgt=this.getTarget();if(tgt)this.startJob(gl,tx.yTexture,tx.uvTexture,dt,'live',Math.min(640,tgt.maxSide),.86,tgt);
 }
 private fail(r:string){if(this.stopped)return;this.stats.fallbackReason=r;this.stop();this.onFallback(r);}
 stop(){
  if(!this.stopped&&(this.stats.frames||this.stats.fallbackReason))try{wx.setStorageSync?.('bird-assistant.vk-camera-diagnostic.v1',{at:new Date().toISOString(),...this.stats});}catch{}
  this.stopped=true;if(this.sTimer){clearTimeout(this.sTimer);this.sTimer=undefined;}if(this.rTimer){clearTimeout(this.rTimer);this.rTimer=undefined;}
  this.abort('取景已停止');if(this.waiter){const w=this.waiter;this.waiter=null;w.reject(Error('取景已停止'));}
  const s=this.sess;this.sess=null;if(s){if(this.raf){try{s.cancelAnimationFrame(this.raf);}catch{}this.raf=0;}try{s.destroy();}catch{}}
  const gl=this.gl;this.gl=null;this.sBuf=null;
  if(gl){this.dropFbo(gl);if(this.pBuf){try{gl.deleteBuffer(this.pBuf);}catch{}this.pBuf=null;}if(this.tBuf){try{gl.deleteBuffer(this.tBuf);}catch{}this.tBuf=null;}if(this.vao&&this.ext?.deleteVertexArrayOES)try{this.ext.deleteVertexArrayOES(this.vao);}catch{}this.vao=null;this.ext=null;if(this.prog){try{gl.deleteProgram(this.prog);}catch{}this.prog=null;}}
 }
}
