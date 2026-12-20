// The projected refresher remains inside its original scroll-view.
const {chromium,webkit}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const suite=require('./windows-04135.json');
const stress=process.env.WINDOW_SET==='stress';
const profiles=stress?suite.stressProfiles:suite.profiles;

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
  const strips=refresh?nodes.map(n=>n.querySelector('.duck-art')):[];
  const strides=strips.map(n=>n.getAnimations().find(a=>a.animationName==='duckStride'));
  const area=refresh?document.querySelector('.duck-lane').getBoundingClientRect():null;
  if(area&&Math.abs(area.left+area.width/2-innerWidth/2)>1)throw Error('Off-centre native slot projection');
  const box=el=>{
    const b=el.getBoundingClientRect(),opacity=Number(getComputedStyle(el).opacity);
    const offset=area?.left||0;
    const visible=area?opacity>.1&&b.right>area.left&&b.left<area.right&&b.bottom>area.top&&b.top<area.bottom:opacity>.1;
    return {x:+(b.left-offset).toFixed(2),y:+(b.top-(area?.top||0)).toFixed(2),opacity:+opacity.toFixed(3),visible};
  };
  if(reduce)return {animations:[...tracks,...strides].filter(Boolean).length,rest:nodes.map(box)};
  if(strides.some(a=>!a))throw Error('Missing step animation');
  const gait=strides.map(a=>{a.pause();const {delay,duration}=a.effect.getTiming();return {delay,duration};});
  const pose=(strip,i)=>{
    const crop=nodes[i].getBoundingClientRect(),img=strip.getBoundingClientRect();
    const cell=(crop.left-img.left)/crop.width;
    if(Math.abs(cell-Math.round(cell))>.001||cell<-.001||cell>11.001)throw Error('Unaligned sprite '+cell);
    return Math.round(cell);
  };
  if(!tracks.length||!tracks.every(Boolean))throw Error('Missing animation '+state);
  const timing=tracks.map(t=>{t.pause();const {delay,duration}=t.effect.getTiming();return {delay,duration};});
  const steps=refresh?288:13;
  const samples=[];
  for(let i=0;i<=steps;i++){
    // Sample inside each hold. At the exact boundary engines can choose
    // either adjacent pose owing to fractional milliseconds.
    const ms=(i+(refresh ? .5 : 0))*timing[0].duration/steps;
    for(const track of [...tracks,...strides])track.currentTime=ms;
    if(!refresh)await frame();
    samples.push({ms,nodes:nodes.map(box),poses:strips.map(pose)});
  }
  let exit=null;
  if(refresh){
    const slot=document.querySelector('.pull-refresh');
    slot.classList.add('pull-leaving');
    void getComputedStyle(slot).opacity;
    const fade=slot.getAnimations().find(a=>a.transitionProperty==='opacity');
    if(!fade)throw Error('Missing release fade');
    fade.pause();const duration=fade.effect.getTiming().duration;
    const opacity=[0,.5,1].map(f=>{fade.currentTime=f*duration;return Number(getComputedStyle(slot).opacity);});
    exit={duration,opacity};
  }
  return {timing,gait,samples,exit};
}

function validate(state,normal,reduced){
  const {timing,samples}=normal;
  const walk=state==='flock';
  assert.equal(timing.length,walk?3:2);
  assert.ok(timing.every(t=>t.duration===(walk?3360:260)));
  assert.equal(reduced.animations,0);
  assert.equal(reduced.rest.length,timing.length);
  if(walk){
    const {opacity,duration}=normal.exit;
    assert.equal(duration,96);
    assert.ok(opacity[0]>.99&&opacity[1]>0&&opacity[1]<1&&opacity[2]<.01,'release fade');
    assert.equal(new Set(timing.map(t=>t.delay)).size,3);
    assert.ok(reduced.rest.every(n=>n.visible));
    assert.deepEqual(normal.gait.map(t=>t.duration),[560,420,420]);
    assert.notEqual(normal.gait[1].delay,normal.gait[2].delay);
    assert.ok(samples.every(s=>s.poses[1]!==s.poses[2]),'ducklings marching in lockstep');
    assert.ok(samples.every(s=>s.nodes.some(n=>n.opacity>.8 && n.x>0 && n.x<140)),'flock disappears in fade');
    assert.ok(samples.every(s=>s.nodes.some(n=>n.visible)),'empty refresh frame');
    for(let i=0;i<3;i++){
      const poses=samples.map(s=>s.poses[i]);
      assert.equal(new Set(poses).size,12,'pose count');
      assert.equal(poses[0],poses.at(-1),'gait loop');
      for(let j=1;j<poses.length;j++)assert.ok([0,1].includes((poses[j]+12-poses[j-1])%12),'skipped frame');
      const points=samples.map(s=>s.nodes[i]);
      assert.ok(points.some(n=>n.opacity>.15&&n.opacity<.85&&n.x>140),'fade in');
      assert.ok(points.some(n=>n.opacity>.15&&n.opacity<.85&&n.x<0),'fade out');
      const xs=points.filter(n=>n.visible).map(n=>n.x);
      assert.ok(Math.max(...xs)-Math.min(...xs)>180,'short walk');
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
    const ids=process.env.WINDOWS?process.env.WINDOWS.split(','):profiles.map(p=>p.id);
    for(const id of ids)for(const theme of ['light','dark']){
      const profile=profiles.find(p=>p.id===id);
      if(!profile)throw Error('Unknown window');
      const {width,height,statusBarHeight}=profile;
      const dir=path.join(out,id,theme);
      const page=await browser.newPage({viewport:{width,height}});
      try{
        for(const state of (stress?['flock']:['flock','compose'])){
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
