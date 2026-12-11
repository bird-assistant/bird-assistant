/** JPEG SOF dimensions. PDF exports require RGB; camera exports may also accept grayscale. */
export function jpegDimensions(bytes:Uint8Array,allowGrayscale=false){
  if(bytes.length<4||bytes[0]!==255||bytes[1]!==216)throw new Error('一页成品图无法读取，整本导出未完成。');
  let i=2;while(i+3<bytes.length){
    if(bytes[i++]!==255)throw new Error('成品图格式不完整。');while(bytes[i]===255)i++;const marker=bytes[i++];
    if(marker===217||marker===218)break;if(marker===1||(marker>=208&&marker<=215))continue;
    const length=(bytes[i]<<8)|bytes[i+1];if(length<2||i+length>bytes.length)break;
    if([192,193,194].includes(marker)){const height=(bytes[i+3]<<8)|bytes[i+4],width=(bytes[i+5]<<8)|bytes[i+6],components=bytes[i+7];if(length>=8&&width>0&&height>0&&(components===3||allowGrayscale&&components===1))return {width,height};break;}i+=length;
  }
  throw new Error('成品图尺寸无法校验，整本导出未完成。');
}
