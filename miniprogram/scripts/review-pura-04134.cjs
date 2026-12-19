// After npm run verify. Needs Playwright outside the device package.
const fs=require('node:fs'),zlib=require('node:zlib'),{chromium}=require('playwright');
const {build,environment,host}=require('../tests/helpers/received-books.cjs');
const {journalFontCatalog,journalFontRuns}=build('services/journal-font-catalog');
const {journalThumbnail}=build('services/journal-thumbnail');
const names=['mandarin-water','white-kingfisher','snowy-owl','common-kingfisher'];
const out='docs/testing/04134';
const src=file=>'data:image/'+(file.endsWith('png')?'png':'jpeg')+';base64,'+fs.readFileSync('miniprogram'+file,'base64');
const fonts=new Set();
function card(style,ratio,n){
 const p=host('journal/editor');
 p._catalog=names.slice(0,n).map((name,i)=>({id:'a'+i,src:'/calendar-art/assets/'+name+'.jpg',width:i%3?3072:4096,height:i%3?4096:3072,label:'',source:'album',selected:true,persisted:true,sample:false}));
 p.setData({style,ratio,assets:p._catalog,title:'冬日来客',setupSubtitle:'十二月的观鸟笔记'});
 const d=p.starterDocument(true),v=journalThumbnail(d,320*d.height/d.width),paper=p.starterPaper();
 const background=paper?'url('+src('/'+paper.package+'/assets/'+paper.variant.file)+') center/cover':v.background;
 let html='<article style="height:'+v.height+'px;background:'+background+'">';
 for(const e of v.elements){
   html+="<div class='part' style='"+e.style+';'+(e.photoStyle||'')+"'>";
   if(e.type==='text')for(const r of e.rows){
     const kind=r.style.includes('YujiBrush')?'brush':r.style.includes('YujiHand')?'hand':r.style.includes('YujiSong')?'serif':'sans';
     let chars='';
     for(const run of journalFontRuns(kind,r.text)||[{text:r.text,family:'sans-serif'}]){
       if(kind!=='sans')fonts.add(run.family.split(',')[0].replace(/"/g,''));
       chars+="<span style='font-family:"+run.family+"'>"+run.text+'</span>';
     }
     html+="<div class='row' style='"+r.style+"'>"+chars+'</div>';
   }
   else if(e.src)html+='<img src="'+src(e.src)+'" style="object-fit:'+(e.type==='photo'?'cover':'contain')+'">';
   html+='</div>';
 }
 return html+'</article>';
}
(async()=>{
 environment();fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1380,height:720}});
  for(const [ratio,key] of [['3:4','portrait'],['1:1','square'],['4:3','landscape']]){
   const cards=['nature','magazine','minimal'].map(s=>[1,2,3,4].map(n=>card(s,ratio,n)).join('')).join('');
   let face='';
   for(const f of Object.values(journalFontCatalog))for(let i=0;i<f.parts;i++){
    const family=f.family+'S'+i;if(!fonts.has(family))continue;
    const font=zlib.brotliDecompressSync(fs.readFileSync('miniprogram/'+f.root+'/assets/'+f.family.toLowerCase()+'.part-'+String(i).padStart(2,'0')+'.br'));
    face+='@font-face{font-family:'+family+';src:url(data:font/ttf;base64,'+font.toString('base64')+')}';
   }
   await page.setContent('<style>'+face+'body{margin:0;background:#c7cfc9;padding:20px;display:grid;grid-template-columns:repeat(4,320px);gap:20px}article{position:relative;overflow:hidden;box-shadow:0 2px 6px #0002}.part{position:absolute}img{width:100%;height:100%;display:block}.row{position:absolute;left:0;white-space:pre}</style>'+cards);
   await page.evaluate(()=>document.fonts.ready);
   const metrics=await page.evaluate(()=>[document.fonts.size,Array.from(document.images).filter(i=>!i.naturalWidth).length,Array.from(document.querySelectorAll('.row')).filter(e=>e.scrollWidth>e.clientWidth+1).length]);
   console.log(key,metrics);
   await page.screenshot({path:out+'/'+key+'.jpg',fullPage:true,quality:82});
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
