/** Stable IDs shared by profile, account editor, conversations and member cards. */
export const birdPortraits=[
  {id:'bird-whiteeye',name:'绣眼'}, {id:'bird-snowtit',name:'银喉长尾山雀'},
  {id:'bird-kingfisher',name:'翠鸟'}, {id:'bird-sparrow',name:'麻雀'},
  {id:'bird-swallow',name:'家燕'}, {id:'bird-owlet',name:'小角鸮'},
  {id:'bird-egret',name:'白鹭'}, {id:'bird-robin',name:'知更鸟'},
  {id:'bird-magpie',name:'红嘴蓝鹊'}, {id:'bird-bluetail',name:'蓝尾鸲'},
  {id:'bird-mandarin',name:'鸳鸯'}, {id:'bird-barnowl',name:'睡梦仓鸮'},
  {id:'bird-greattit',name:'大山雀'}, {id:'bird-duckling',name:'小鸭'},
  {id:'bird-crane',name:'丹顶鹤'}, {id:'bird-hoopoe',name:'戴胜'}
];
export const classicPortraits=[
  {id:'owl',name:'夜枭'}, {id:'finch',name:'林雀'}, {id:'leaf',name:'绿叶'},
  {id:'mountain',name:'山岚'}, {id:'water',name:'湖光'}, {id:'letter',name:'昵称首字'}
];
export const profilePortraits=[...birdPortraits,...classicPortraits];
export function portraitPath(id:string){
  return '/assets/avatars/'+id+(birdPortraits.some(item=>item.id===id)?'.jpg':'.png');
}

export const profileFrames=[
  {id:'whiteeye',name:'绣眼'}, {id:'egret',name:'白鹭'}, {id:'robin',name:'知更鸟'},
  {id:'kingfisher',name:'翠鸟'}, {id:'swallow',name:'飞燕'}, {id:'finch',name:'金翅雀'}
];
