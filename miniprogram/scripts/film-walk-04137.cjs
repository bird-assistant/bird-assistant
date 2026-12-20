// Sample the projected source at 50 Hz. The enlarged row displays the same
// selected cells at fixed positions so the poses can be inspected separately.
const {chromium}=require('playwright');
const sharp=require('sharp'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const root=path.resolve(process.env.BIRD_REVIEW_DIR||'.test-output/windows-04135');
const dest=path.join(root,'walk');
const frames=3360/20;
const plate=(svg)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1208" height="314" font-family="Inter, sans-serif">'+svg+'</svg>');
const label=(x,y,text,size,colour,weight=500,anchor='middle')=>
  '<text x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+anchor+'" font-weight="'+weight+'" fill="'+colour+'">'+text+'</text>';
async function movie(){
  fs.mkdirSync(dest,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const columns=[246,608,962],pages=[],poses=[];
  const art=await Promise.all(['mallard','duckling'].map(async id=>{
    const sprite=path.resolve(__dirname,'../miniprogram/assets/companion/'+id+'-walk.png');
    const {height:h}=await sharp(sprite).metadata();
    return Promise.all(Array.from({length:12},(_,i)=>sharp(sprite)
      .extract({left:i*h,top:0,width:h,height:h}).resize(h*2).png().toBuffer()));
  }));
  try{
    for(const theme of ['light','dark']){
      const page=await browser.newPage({viewport:{width:400,height:882},deviceScaleFactor:1.5});
      await page.goto(pathToFileURL(path.join(root,'pura',theme,'flock-pura-400x882.html')).href);
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.querySelectorAll('.duck-art')].map(i=>i.decode()));
        const lane=document.querySelector('.duck-lane');
        window.clips=lane.getAnimations({subtree:true});
        if(window.clips.length!==6)throw Error('Expected three crops and three sprite tracks');
        for(const a of window.clips){a.pause();a.currentTime=0;}
        await document.querySelector('.forum-page').getAnimations({subtree:true})
          .filter(a=>a.effect.getTiming().iterations===1).reduce((p,a)=>p.then(()=>a.finished),Promise.resolve());
      });
      pages.push(page);
    }
    for(let i=0;i<frames;i++){
      const ms=i*20+2;
      const captures=await Promise.all(pages.map(async(page,k)=>{
        const cells=await page.evaluate(async ms=>{
          for(const a of window.clips)a.currentTime=ms;
          await new Promise(r=>requestAnimationFrame(r));
          return [...document.querySelectorAll('.duck-art')].map(el=>{
            const box=el.parentElement.getBoundingClientRect(),art=el.getBoundingClientRect();
            return Math.round((box.left-art.left)/box.width);
          });
        },ms);
        const input=await page.screenshot({clip:{x:0,y:26,width:400,height:196},type:'png'});
        return {layer:{input,left:k*608,top:0},cells};
      }));
      const cells=captures[0].cells;
      assert.deepEqual(cells,captures[1].cells);
      poses.push(cells);
      let title='<rect width="1208" height="314" fill="#edf2eb"/>'+
        label(46,43,'WALK CYCLE',20,'#23544a',700,'start')+
        label(1162,43,'Same poses with travel held still   /   4×',19,'#48635b',500,'end')+
        '<path stroke="#c4d3c8" d="M46 65H1162 M46 244H1162"/>';
      const enlarged=columns.map((x,j)=>{
        const h=j===0?176:128,idx=cells[j];
        title+=label(x,285,(j?'Duckling '+j:'Mallard')+'    ·    '+(j?'420':'560')+' ms',20,'#284d42',600);
        return {input:art[+!!j][idx],left:x-h/2,top:294+244-h+Math.round(h*.10)};
      });
      await sharp({create:{width:1208,height:608,channels:3,background:'#c6d4cc'}})
        .composite([...captures.map(c=>c.layer),{input:plate(title),left:0,top:294},...enlarged])
        .png().toFile(path.join(dest,String(i).padStart(3,'0')+'.png'));
    }
    for(let j=0;j<3;j++)assert.equal(new Set(poses.map(p=>p[j])).size,12);
    fs.writeFileSync(path.join(dest,'poses.json'),JSON.stringify(poses));
  }finally{await browser.close();}
  execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-framerate','50','-i',path.join(dest,'%03d.png'),
    '-vf','loop=loop=1:size='+frames+':start=0,format=yuv420p','-frames:v',String(frames*2),
    '-c:v','libx264','-crf','15','-movflags','+faststart',path.join(dest,'Forum-Waddle-0.4.137.mp4')]);
}
movie().catch(e=>{console.error(e);process.exitCode=1;});
