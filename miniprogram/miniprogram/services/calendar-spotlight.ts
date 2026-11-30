const months=['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
const scenes=['woodland','woodland','waterside','woodland','woodland','waterside','waterside','waterside','woodland','woodland','november','november'] as const;
const hyde={image:'/assets/spotlights/november-hyde-park.jpg',caption:'海德公园，2018年11月',credit:'Garry Knight · CC BY 2.0',source:'https://commons.wikimedia.org/wiki/File:Hyde_Park_Autumn_2018_-_09_(32220701448).jpg',license:'https://creativecommons.org/licenses/by/2.0/'};
/** A local image exists for every month/year. Reused photographs keep their real capture date. */
export function calendarSpotlight(month:string,fallback=false){
  const parsed=Number(month.slice(5,7)),index=Number.isInteger(parsed)&&parsed>=1&&parsed<=12?parsed-1:0;
  const scene=fallback?'november':scenes[index];
  return scene==='november'?{...hyde,title:months[index]+(index===10?' · 水岸秋色':' · 观鸟日历')}:
    {image:'/assets/covers/'+scene+'.jpg',title:months[index]+' · 观鸟日历',caption:scene==='waterside'?'内置水岸影像':'内置林间影像',credit:'羽迹内置封面',source:'',license:''};
}
