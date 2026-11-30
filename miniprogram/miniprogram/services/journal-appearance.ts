/** Shared font stacks keep editable pages, thumbnails and canvas exports in agreement. */
export const journalFonts=[
  {id:'serif',name:'书页宋体',family:'"Songti SC","Noto Serif CJK SC",serif'},
  {id:'sans',name:'简洁黑体',family:'"PingFang SC","Microsoft YaHei",sans-serif'},
  {id:'hand',name:'手写楷体',family:'KaiTi,"STKaiti",serif'},
  {id:'brush',name:'行书笔记',family:'"STXingkai",KaiTi,"STKaiti",serif'},
  {id:'fangsong',name:'仿宋札记',family:'FangSong,"STFangsong",serif'},
  {id:'mono',name:'等宽记录',family:'"Courier New",monospace'},
];
export const journalTextColors=['#243d30','#285b49','#52654e','#8b7659','#a45c45','#365c79','#696080','#222222','#767676','#ffffff','#b2944f','#617e80'];
export const journalDecorations=[
  {id:'leaf',name:'叶子'},{id:'sprig',name:'枝叶'},{id:'fern',name:'蕨叶'},{id:'ginkgo',name:'银杏'},
  {id:'flower',name:'小花'},{id:'blossom',name:'花枝'},{id:'grass',name:'芦苇'},{id:'branch',name:'林间枝条'},
  {id:'feather',name:'羽毛'},{id:'butterfly',name:'蝴蝶'},{id:'stamp',name:'邮戳'},{id:'postmark',name:'远行邮记'},
  {id:'tape',name:'纸胶带'},{id:'frame',name:'相框线'},{id:'label',name:'标本签'},{id:'cloudlet',name:'云朵'},
  {id:'sun',name:'日光'},{id:'moon',name:'月相'},{id:'star',name:'星星'},{id:'waves',name:'水纹'},{id:'compass',name:'方位'},
];
export function journalFontFamily(id:string){return journalFonts.find(f=>f.id===id)?.family||journalFonts[0].family;}
