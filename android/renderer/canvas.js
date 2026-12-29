const cache=new Map()
export function clearImages(){cache.clear();warming.clear()}
// Fetch the first few prints while fonts and paper textures prepare.
// Keep the same source allowlist, eight-entry cache and normal paint order.
const warming=new Set()
export function warmJournal(canvas,d){
  const files=new Set()
  if(d.backgroundImage)files.add(d.backgroundImage.src)
  for(const item of d.elements){
    if(files.size>=3)break
    if(item.type==='photo')files.add(item.src)
  }
  for(const src of files){
    if(!src||warming.size>=3)break
    const job=loadCanvasImage(canvas,src)
    if(!warming.has(job)){
      warming.add(job)
      const release=()=>warming.delete(job)
      job.then(release,release)
    }
  }
}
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
    image.onerror=()=>{if(cache.get(path)===task)cache.delete(path);reject(Error('找不到图片，请更换素材'))}
    image.src=path
  })
  cache.set(path,task)
  while(cache.size>8)cache.delete(cache.keys().next().value)
  return task
}
