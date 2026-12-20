// The projected refresher remains inside its original scroll-view.
const {chromium,webkit}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {profiles}=require('./windows-04135.json');

async function sample({state,top,reduce}){
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  await document.fonts.ready;
  const refresh=state==='flock';
  const nodes=Array.from(document.querySelectorAll(refresh?'.duck-lane .duck-step':'.compose-pinned,.forum-scroll.writing-scroll'));
  // A short entry animation may have ended by the time the fonts settle.
  // Replay only the CSS declared by the page, paused at the initial frame.
  if(!reduce){
    const names=nodes.map(n=>getComputedStyle(n).animationName);
    for(const n of nodes){n.style.animationName='none';n.style.animationPlayState='paused';}
    void document.body.offsetWidth;
    for(const [i,n] of nodes.entries()){
      n.style.removeProperty('animation-name');
      if(getComputedStyle(n).animationName!==names[i])throw Error('Changed animation '+state);
    }
  }
  await frame();
  const tracks=nodes.map(n=>n.getAnimations().find(a=>a.animationName===(refresh?'duckCross':'forumWriteIn')));
  const area=refresh?document.querySelector('.duck-lane').getBoundingClientRect():null;
  if(area&&Math.abs(area.left+area.width/2-innerWidth/2)>1)throw Error('Off-centre native slot projection');
  const box=el=>{
    const b=el.getBoundingClientRect(),opacity=Number(getComputedStyle(el).opacity);
    const offset=area?.left||0;
    const visible=area?opacity>.1&&b.right>area.left&&b.left<area.right&&b.bottom>area.top&&b.top<area.bottom:opacity>.1;
    return {x:+(b.left-offset).toFixed(2),y:+(b.top-(area?.top||0)).toFixed(2),opacity:+opacity.toFixed(3),visible};
  };
  if(reduce)return {animations:tracks.filter(Boolean).length,rest:nodes.map(box)};
  if(!tracks.length||!tracks.every(Boolean))throw Error('Missing animation '+state);
  const timing=tracks.map(t=>{t.pause();const {delay,duration}=t.effect.getTiming();return {delay,duration};});
  const steps=refresh?35:13;
  const samples=[];
  for(let i=0;i<=steps;i++){
    const ms=i*timing[0].duration/steps;
    for(const track of tracks)track.currentTime=ms;
    await frame();
    samples.push({ms,nodes:nodes.map(box)});
  }
  return {timing,samples};
}

function validate(state,normal,reduced){
  const {timing,samples}=normal;
  const flight=state==='flock';
  assert.equal(timing.length,flight?3:2);
  assert.ok(timing.every(t=>t.duration===(flight?1560:260)));
  assert.equal(reduced.animations,0);
  assert.equal(reduced.rest.length,timing.length);
  if(flight){
    assert.equal(new Set(timing.map(t=>t.delay)).size,3);
    assert.ok(reduced.rest.some(n=>n.visible));
    assert.ok(samples.every(s=>s.nodes.some(n=>n.visible)),'empty refresh frame');
    for(let i=0;i<3;i++){
      const points=samples.map(s=>s.nodes[i]);
      const xs=points.filter(n=>n.visible).map(n=>n.x);
      assert.ok(Math.max(...xs)-Math.min(...xs)>55,'short flight');
      for(let j=1;j<points.length;j++){
        const a=points[j-1],b=points[j];
        if(a.visible&&b.visible)assert.ok(b.x<a.x,'rightward motion');
      }
    }
  }else{
    assert.ok(samples[0].nodes.every(n=>n.x>0));
    assert.ok(samples.at(-1).nodes.every(n=>Math.abs(n.x)<.51));
    assert.ok(samples.every((s,i)=>Math.abs(s.nodes[0].x-s.nodes[1].x)<.51
      &&(!i||s.nodes[0].x<=samples[i-1].nodes[0].x+.01)),'composer and action bar diverged');
    assert.ok(reduced.rest.every(n=>n.visible&&Math.abs(n.x)<.51));
  }
}

async function run(){
  const out=process.env.BIRD_REVIEW_DIR;
  if(!out)throw Error('Set BIRD_REVIEW_DIR to a projection with KEEP_HTML=1 and SCENES=flock,compose');
  const engine=process.env.BIRD_ENGINE||'chromium';
  if(!['chromium','webkit'].includes(engine))throw Error('Choose chromium or webkit');
  const browser=engine==='webkit'?await webkit.launch({executablePath:process.env.BIRD_WEBKIT||undefined})
    :await chromium.launch({executablePath:process.env.BIRD_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const records=[];
  try{
    const ids=process.env.WINDOWS?.split(',')||profiles.map(p=>p.id);
    for(const id of ids)for(const theme of ['light','dark']){
      const profile=profiles.find(p=>p.id===id);
      if(!profile)throw Error('Unknown window');
      const {width,height,statusBarHeight}=profile;
      const dir=path.join(out,id,theme);
      const page=await browser.newPage({viewport:{width,height}});
      try{
        for(const state of ['flock','compose']){
          const file=path.join(dir,state+'-'+id+'-'+width+'x'+height+'.html');
          const replay=async reduce=>{
            await page.emulateMedia({reducedMotion:reduce?'reduce':'no-preference'});
            await page.goto(pathToFileURL(file).href);
            return page.evaluate(sample,{state,top:statusBarHeight+44,reduce});
          };
          const normal=await replay(false),reduced=await replay(true);
          fs.writeFileSync(path.join(dir,state+'-motion.json'),JSON.stringify({normal,reduced}));
          validate(state,normal,reduced);
          records.push({id,theme,state,frames:normal.samples.length,rest:reduced.rest.filter(n=>n.visible).length});
        }
      }finally{await page.close();}
    }
    const report={engine,version:browser.version(),records};
    fs.writeFileSync(path.join(out,'motion.json'),JSON.stringify(report,null,2)+'\n');
    console.log(engine,records.length,records.reduce((n,r)=>n+r.frames,0));
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
