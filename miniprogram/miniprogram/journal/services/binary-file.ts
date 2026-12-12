/** Native bridge ArrayBuffers may belong to another JS realm; instanceof is not a byte check. */
export function binaryBytes(value:unknown):Uint8Array|null{
 if(value==null||typeof value!=='object')return null;
 try{
  if(ArrayBuffer.isView(value)){const view=value as ArrayBufferView;return new Uint8Array(view.buffer,view.byteOffset,view.byteLength);}
  if(Object.prototype.toString.call(value)==='[object ArrayBuffer]')return new Uint8Array(value as ArrayBuffer);
 }catch{}
 return null;
}
export function readBinaryFile(path:string,maximum=24*1024*1024){
 const fs=wx.getFileSystemManager();let bytes:Uint8Array|null=null;try{bytes=binaryBytes(fs.readFileSync(path));}catch{/* Some native bridges support only the encoded read path. */}
 if(!bytes){const encoded=fs.readFileSync(path,'base64');if(typeof encoded!=='string'||encoded.length>Math.ceil(maximum/3)*4||typeof wx.base64ToArrayBuffer!=='function')throw new Error('成品图二进制读取未完成，请重试。');bytes=binaryBytes(wx.base64ToArrayBuffer(encoded));}
 if(!bytes||!bytes.byteLength||bytes.byteLength>maximum)throw new Error('成品图大小无效，原件仍保留。');
 return bytes;
}
