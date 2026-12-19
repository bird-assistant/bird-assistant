import {journalFontRuns,journalFontStack} from './journal-font-catalog';
import {journalFontReady} from './journal-fonts';
/** Shared font stacks keep editable pages, thumbnails and canvas exports in agreement. */
export const journalFonts=[
  {id:'serif',name:'书页宋体',family:journalFontStack('serif')+','+'"Songti SC","Noto Serif CJK SC",serif'},
  {id:'sans',name:'简洁黑体',family:'"PingFang SC","Microsoft YaHei",sans-serif'},
  {id:'hand',name:'手写笔记',family:journalFontStack('hand')+','+'KaiTi,"STKaiti",serif'},
  {id:'brush',name:'墨韵手书',family:journalFontStack('brush')+','+'KaiTi,"STKaiti",serif'},
  {id:'running',name:'志莽行书',family:journalFontStack('running')+',KaiTi,serif'},
  {id:'cursive',name:'流江毛草',family:journalFontStack('cursive')+',KaiTi,serif'},
  {id:'fangsong',name:'书页宋体',family:journalFontStack('serif')+',"Songti SC",serif'},
  {id:'mono',name:'等宽英文',family:'"Courier New",monospace'},
];
/** Legacy IDs remain readable; the picker includes five independently bundled Chinese faces. */
export function journalDisplayRuns(id:string,text:string){
  return journalFontRuns(id,text)??[{text,family:journalFontFamily(id)}];
}
export const journalSelectableFonts=journalFonts.filter(f=>f.id!=='fangsong').map(face=>({...face,runs:journalDisplayRuns(face.id,face.name)}));
export const journalTextColors=['#243d30','#285b49','#52654e','#8b7659','#a45c45','#365c79','#696080','#222222','#767676','#ffffff','#b2944f','#617e80'];
export const journalDecorations=[
  {id:'tit',name:'山雀',width:416,height:323},
  {id:'egret',name:'白鹭',width:399,height:416},
  {id:'swallow',name:'家燕',width:380,height:416},
  {id:'feather',name:'松鸦羽',width:370,height:416},
  {id:'stamp',name:'飞燕邮戳',width:416,height:311},
  {id:'postmark',name:'翠鸟邮票',width:405,height:416},
  {id:'compass',name:'指南针',width:330,height:416},
  {id:'label',name:'标本签',width:416,height:171},
  {id:'sprig',name:'柳枝',width:379,height:416},
  {id:'grass',name:'芦苇',width:369,height:416},
  {id:'branch',name:'果枝',width:416,height:324},
  {id:'fern',name:'蕨叶',width:389,height:416},
  {id:'leaf',name:'栎叶',width:383,height:416},
  {id:'ginkgo',name:'银杏',width:416,height:410},
  {id:'blossom',name:'梅枝',width:393,height:416},
  {id:'flower',name:'雏菊',width:399,height:370},
  {id:'sun',name:'朝阳',width:440,height:211},
  {id:'moon',name:'弯月',width:360,height:393},
  {id:'cloudlet',name:'层云',width:452,height:178},
  {id:'star',name:'星夜迁飞',width:392,height:299},
  {id:'waves',name:'水纹',width:416,height:149},
  {id:'butterfly',name:'凤蝶',width:416,height:303},
  {id:'tape',name:'竹纹胶带',width:416,height:112},
  {id:'frame',name:'柳叶框',width:411,height:384},
];
export function ornamentSource(type:string){
  return journalDecorations.some(item=>item.id===type)?'/journal/assets/decorations/'+type+'.png':'';
}
export function journalFontFamily(id:string){return journalFonts.find(f=>f.id===id)?.family||journalFonts[0].family;}
export function journalLineStyle(row:{y:number;size:number;bold:boolean;italic:boolean;underline:boolean;color:string;font:string;textAlign:string},scale=1){
  const px=row.size*scale, factor=Math.max(1,16/Math.max(.01,px));
  return `top:${row.y*scale}px;width:${factor*100}%;text-align:${row.textAlign};font-size:${px*factor}px;line-height:1.4;-webkit-text-size-adjust:none;font-weight:${row.bold?700:400};font-family:${journalFontFamily(row.font)};color:${row.color};-webkit-text-stroke:${row.bold?'.025em':'0'} currentColor;text-decoration:${row.underline?'underline':'none'};transform:scale(${1/factor})${row.italic?' skewX(-10deg)':''};transform-origin:left top`;
}

/** Never combine partially registered shards with system glyphs during loading. */
export function journalFallbackFamily(id:string){
 return id==='sans'?'"PingFang SC","Microsoft YaHei",sans-serif':id==='mono'?'"Courier New",monospace':id==='serif'||id==='fangsong'?'"Songti SC","Noto Serif CJK SC",serif':'KaiTi,"STKaiti",serif';
}
/** Explicit WebView runs use the same shard selection as Canvas. */
export function journalLineView(row:Parameters<typeof journalLineStyle>[0]&{text:string},scale=1,owner?:object){
 const ready=journalFontReady(row.font,'webview',owner),runs=ready?journalFontRuns(row.font,row.text):null;
 return {text:row.text,style:journalLineStyle(row,scale),runs:(runs||[{text:row.text,family:ready?journalFontFamily(row.font):journalFallbackFamily(row.font)}]).map(run=>({...run,style:'font-family:'+run.family}))};
}
