const cache=new Map()
export function clearImages(){cache.clear()}
export function loadCanvasImage(canvas,src){
  if(/^\/assets\/icons\//.test(src)){
    const tile=document.createElement('canvas')
    tile.width=tile.height=80
    const ctx=tile.getContext('2d')
    ctx.fillStyle='#214c3b'
    const path=src.endsWith('/sound.png')?'M10 32 L24 32 L42 16 L42 64 L24 48 L10 48 Z M49 28 Q65 40 49 52 L53 57 Q75 40 53 23 Z M58 18 Q83 40 58 62 L63 67 Q93 40 63 13 Z':'M22 8 L71 40 L22 72 Z'
    ctx.fill(new Path2D(path))
    return Promise.resolve(tile)
  }
  const path=src.startsWith('/journal/assets/')?'art-'+src.split('/').pop():src
  if(!/^reader\/[a-f0-9-]{36}\/media-[0-9]{1,3}\.(jpg|png|webp|gif|bmp|heic|heif)$/.test(path)&&!/^(local\/)?[a-z0-9-]+\.(jpg|png|webp)$/.test(path))return Promise.reject(Error('无法读取图片'))
  let task=cache.get(path)
  if(task)cache.delete(path)
  else task=new Promise((resolve,reject)=>{
    const image=new Image()
    image.onload=()=>resolve(image)
    image.onerror=()=>{cache.delete(path);reject(Error('找不到图片，请更换素材'))}
    image.src=path
  })
  cache.set(path,task)
  while(cache.size>8)cache.delete(cache.keys().next().value)
  return task
}
