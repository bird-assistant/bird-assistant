export function calendarSpotlight(month:string){
  const november=month.slice(5,7)==='11';
  return november?{image:'/assets/spotlights/november-hyde-park.jpg',title:'十一月 · 水岸秋色',caption:'海德公园，2018年11月',credit:'Garry Knight · CC BY 2.0',source:'https://commons.wikimedia.org/wiki/File:Hyde_Park_Autumn_2018_-_09_(32220701448).jpg',license:'https://creativecommons.org/licenses/by/2.0/'}:
    {image:'/assets/covers/woodland.jpg',title:'把相遇，留在日历里',caption:'羽迹风景背景',credit:'内置风景',source:'',license:''};
}
