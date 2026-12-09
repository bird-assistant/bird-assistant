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
  {id:'leaf',name:'叶子'},{id:'sprig',name:'枝叶'},{id:'fern',name:'蕨叶'},{id:'ginkgo',name:'银杏'},
  {id:'flower',name:'小花'},{id:'blossom',name:'花枝'},{id:'grass',name:'芦苇'},{id:'branch',name:'林间枝条'},
  {id:'feather',name:'羽毛'},{id:'butterfly',name:'蝴蝶'},{id:'stamp',name:'邮戳'},{id:'postmark',name:'远行邮记'},
  {id:'tape',name:'纸胶带'},{id:'frame',name:'相框线'},{id:'label',name:'标本签'},{id:'cloudlet',name:'云朵'},
  {id:'sun',name:'日光'},{id:'moon',name:'月相'},{id:'star',name:'星星'},{id:'waves',name:'水纹'},{id:'compass',name:'方位'},
];
export function journalFontFamily(id:string){return journalFonts.find(f=>f.id===id)?.family||journalFonts[0].family;}
export function journalLineStyle(row:{y:number;size:number;bold:boolean;italic:boolean;underline:boolean;color:string;font:string;textAlign:string},scale=1){
  return `top:${row.y*scale}px;width:100%;text-align:${row.textAlign};font-size:${row.size*scale}px;font-weight:${row.bold?700:400};font-family:${journalFontFamily(row.font)};color:${row.color};-webkit-text-stroke:${row.bold?'.025em':'0'} currentColor;text-decoration:${row.underline?'underline':'none'};transform:${row.italic?'skewX(-10deg)':'none'};transform-origin:50% 50%`;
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
