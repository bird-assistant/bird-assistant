import {journalFontRuns} from './journal-font-catalog'
import {textLayout} from './journal-model'
const loads=new Map()
export function journalFontReady(id){return document.fonts.check('16px '+id)}
export async function prepareJournalFonts(d){
  const used=new Set()
  for(const el of d.elements)if(el.type==='text'){
    for(const r of textLayout(el,d).rows)for(const run of journalFontRuns(r.font,r.text)||[])
      used.add(run.family.split('"')[1])
  }
  await Promise.all([...used].map(name=>{
    if(!loads.has(name)){
      const face=new FontFace(name,'url("font-'+name.toLowerCase()+'.ttf")')
      loads.set(name,face.load().then(font=>document.fonts.add(font)).catch(e=>{loads.delete(name);throw e}))
    }
    return loads.get(name)
  }))
  return true
}
