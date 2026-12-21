// Run after npm test. This uses the compiled painter and packaged sprite in Chromium.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.join(__dirname,'..'),out=path.join(root,'.test-output/markers-04142');
fs.mkdirSync(out,{recursive:true});
const source=name=>fs.readFileSync(path.join(root,'.test-build',name+'.js'),'utf8');
const modules={'./marker-count':source('travel/services/marker-count'),'../../services/map-style':source('services/map-style'),icons:source('travel/services/map-icons')};
const png='data:image/png;base64,'+fs.readFileSync(path.join(root,'miniprogram/travel/assets/count-frames.png')).toString('base64');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:840,height:642},deviceScaleFactor:1});
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#f8f7f1;font:15px Arial,sans-serif;color:#214937}header{display:flex;justify-content:space-between;align-items:baseline;padding:22px 28px 14px}strong{font-size:21px}section{padding:9px 24px}section.dark{background:#172e2c;color:#f6f4dc}div{display:grid;grid-template-columns:146px repeat(6,1fr);align-items:center;justify-items:center;height:90px}label{justify-self:start;margin-left:5px}canvas{width:80px;height:80px}footer{padding:12px 28px;display:flex;align-items:center;gap:14px}footer canvas{width:40px;height:40px}</style><header><strong>羽迹　/　0.4.142</strong><span>Map counts　·　2× detail</span></header>`);
  const result=await page.evaluate(async({png,modules})=>{
   const lib={'../../services/canvas':{}};
   for(const k in modules){lib[k]={};Function('exports','require',modules[k])(lib[k],id=>lib[id]);}
   const {drawClusterIcon}=lib.icons,{markerBox,markerFrame,paintMarkerCount}=lib['./marker-count'];
   const img=new Image();img.src=png;await img.decode();
   const add=(tag,target=document.body,cls='')=>{const el=document.createElement(tag);target.append(el);el.className=cls;return el;};
   const counts=[4,38,162,1000,8888,10000],styles=['public-swift','public-egret','private-white-eye'];
   for(const theme of ['','-dark']){
    const area=add('section',document.body,theme?'dark':'');
    for(const [i,style] of styles.entries()){
     const row=add('div',area);add('label',row).textContent=['A　Swift','B　Egret','C　White-eye'][i];
     for(const n of counts)drawClusterIcon(add('canvas',row),n,style+theme,img);
    }
   }
   const footer=add('footer');add('label',footer).textContent='40 px';
   for(const n of [1,4,7,17,28,93,162,537,1001,3456,9999,54123])drawClusterIcon(add('canvas',footer),n,n===4?'private':n===93?'public-egret':'public',img);
   let samples=0,overlap=0;const collisions=[];
   for(const [i,style] of styles.entries()){
    const frame=markerFrame(1,style),paper=document.createElement('canvas'),ink=document.createElement('canvas');
    paper.width=paper.height=ink.width=ink.height=96;
    const pc=paper.getContext('2d'),ic=ink.getContext('2d',{willReadFrequently:true});
    pc.drawImage(img,i*144,0,144,144,0,0,96,96);
    const art=pc.getImageData(0,0,96,96).data;
    for(const n of [1,2,3,4,5,6,7,8,9,10,11,22,33,44,55,66,77,88,99,100,111,222,333,444,555,666,777,888,999,1000,1111,2222,3333,4444,5555,6666,7777,8888,9999,10000]){
     ic.clearRect(0,0,96,96);paintMarkerCount(ic,markerBox(n,frame));samples++;
     const data=ic.getImageData(0,0,96,96).data;
     let bad=0;
     for(let j=3;j<data.length;j+=4)if(data[j]>16&&art[j]>32)bad++;
     if(bad){collisions.push([style,n,bad]);overlap+=bad;}
    }
   }
   return {samples,overlap,collisions};
  },{png,modules});
  await page.screenshot({path:path.join(out,'Map.png'),fullPage:true});console.log(JSON.stringify(result));if(result.overlap)process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
