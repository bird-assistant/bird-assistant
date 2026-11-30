// Replay the real Page touch handlers with an in-memory wx adapter. No model/network/file mutation.
const {mock}=require('node:test');
const {readFileSync,writeFileSync}=require('node:fs');
const {resolve}=require('node:path');
const [initialPath,measurePath,action,output]=process.argv.slice(2);
if(!['share','delete','carousel'].includes(action))throw new Error('Expected share, delete or carousel');
const initial=JSON.parse(readFileSync(initialPath)),rects=JSON.parse(readFileSync(measurePath));
const {journalDeckLayout}=require('../.test-build/services/journal-workspace.js');
const windowWidth=rects.window?.width||365,windowHeight=rects.window?.height||814;
const store=new Map();for(const [id,doc]of Object.entries(initial.documents||{}))store.set('bird-assistant.journal.preview.v1.'+id,doc);let modal;
mock.timers.enable({apis:['setTimeout','Date'],now:0});
global.wx={canIUse:()=>false,nextTick:f=>f(),getWindowInfo:()=>({windowWidth,windowHeight,screenHeight:windowHeight,statusBarHeight:24,pixelRatio:3}),getMenuButtonBoundingClientRect:()=>({left:windowWidth-100,top:30,bottom:62}),getStorageSync:k=>structuredClone(store.get(k)||''),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),pageScrollTo(){},getFileSystemManager:()=>({unlink(){throw new Error('Replay may not delete a file');}}),showModal:o=>modal=o};
global.wx.createSelectorQuery=()=>{const selected=[];let selector,callback;return {select(s){selector=s;return this;},boundingClientRect(fn){selected.push({selector,fn});return this;},exec(fn){const rows=selected.map(({selector,fn})=>{const rect=rects[selector]||null;fn?.(rect);return rect;});fn?.(rows);}};};
let definition;global.Page=v=>definition=v;require('../.test-build/pages/journal/index.js');
const p={data:structuredClone(initial.data),setData(v,done){Object.assign(this.data,v);done?.();},getTabBar:()=>({setData(){}})};
for(const[k,v]of Object.entries(definition))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);
p._active=true;p._documents=p.data.libraryRows.map(row=>({...row,thumbnailHeight:1440,thumbnailRenderer:require('../.test-build/services/journal-shelf.js').JOURNAL_PREVIEW_RENDERER}));p.data.doc=initial.documents?.[p.data.libraryRows[p.data.deckIndex].id]||{...initial.document,id:p.data.libraryRows[p.data.deckIndex].id};
p.setData(journalDeckLayout(rects['.journal-deck-frame'].width,rects['.journal-deck-frame'].height));p.projectDeck();clearTimeout(p._thumbTimer);
// Make bird placement reproducible while still executing the production sampler.
const random=Math.random;let seed=43;Math.random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const card=rects['.deck-active .deck-card'],id=p.data.deckCurrent.id,start={x:card.left+card.width/2,y:card.top+card.height*.6};
const finger=(x=start.x,y=start.y)=>({touches:[{clientX:x,clientY:y}],currentTarget:{dataset:{id:p.data.deckCurrent?.id||id,index:p.data.deckIndex}}});
const states=[],frames=[];let lastJson='',state=-1;
function capture(time){const json=JSON.stringify(p.data);if(json!==lastJson){states.push({data:JSON.parse(json)});state++;lastJson=json;}frames.push({time,state});}
const events=[];
if(action==='carousel'){
 events.push([250,()=>p.deckTouchStart(finger())]);
 for(let i=1;i<=24;i++)events.push([250+i*25,()=>p.deckTouchMove(finger(start.x-i*p.data.deckPitch/24/.85,start.y))]);
 events.push([875,()=>p.deckTouchEnd()]);
 for(const [time,sign]of [[1450,1],[2650,1],[3750,-1]]){events.push([time,()=>p.deckTouchStart(finger())]);for(let i=1;i<=20;i++)events.push([time+i*25,()=>p.deckTouchMove(finger(start.x+sign*i*p.data.deckPitch/20/.85,start.y))]);events.push([time+525,()=>p.deckTouchEnd()]);}
}else{
 events.push([0,()=>p.deckTouchStart(finger())]);
 for(let i=1;i<=30;i++)events.push([1150+i*35,()=>p.deckTouchMove(finger(start.x,start.y+(action==='share'?-1:1)*i*(action==='share'?11:6.5)))]);
 events.push([2250,()=>p.deckTouchEnd()]);
 events.push([3900,()=>{if(action==='share')p.closeShare();else {if(!modal)throw new Error('Real controller did not request deletion confirmation');modal.success({confirm:false});}}]);
}
let at=0;
for(let time=0;time<=4500;time+=1000/24){
 while(events.length&&events[0][0]<=time){const[next,fn]=events.shift();mock.timers.tick(next-at);at=next;fn();}
 mock.timers.tick(time-at);at=time;capture(time);
}
writeFileSync(output,JSON.stringify({action,document:initial.document,documents:initial.documents,states,frames,provenance:{controller:'pages/journal/index.ts',input:'deckTouchStart/Move/End; closeShare or simulated native confirmation cancellation',nativeWeChat:false,fileOrNetworkActions:false}}));
Math.random=random;p._active=false;p.closePaperAction();mock.timers.reset();
console.log(JSON.stringify({action,states:states.length,frames:frames.length,output}));
