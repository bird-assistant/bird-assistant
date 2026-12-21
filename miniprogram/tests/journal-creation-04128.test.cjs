const {test}=require('node:test'),assert=require('node:assert/strict');
const {build,environment,host,fresh}=require('./helpers/received-books.cjs');
const model=build('services/journal-model'),writing=build('journal/services/journal-writing');
const photos=n=>Array.from({length:n},(_,i)=>({id:'a'+i,src:'wxfile://private-'+i+'.jpg',sample:false,persisted:true,selected:true,width:i%2?4368:5824,height:i%2?5824:4368,label:'照片 '+(i+1)}));
function checkPage(d){
 assert.ok(model.validJournal(d));
 const boxes=[];
 for(const e of d.elements){
   if(e.type==='text')assert.equal(model.textLayout(e,d).overflow,false,e.text);
   const a=Math.abs(e.rotation)*Math.PI/180,w=Math.cos(a)*e.w+Math.sin(a)*e.h,h=Math.cos(a)*e.h+Math.sin(a)*e.w;
   const x=e.x+(e.w-w)/2,y=e.y+(e.h-h)/2;
   assert.ok(x>=-.05&&y>=-.05&&x+w<=d.width+.05&&y+h<=d.height+.05,JSON.stringify({e,x,y,w,h}));
   for(const b of boxes)assert.ok(x+w<=b.x+.05||b.x+b.w<=x+.05||y+h<=b.y+.05||b.y+b.h<=y+.05,JSON.stringify({e,b,ratio:d.ratio,style:d.style}));
   boxes.push({id:e.id,x,y,w,h});
   if(e.type==='photo')assert.ok(Math.abs(e.w/e.h-e.iw/e.ih)<.001);
 }
}
for(const ratio of ['3:4','1:1','4:3'])for(const style of ['nature','magazine','minimal']){
 test('setup, design and real rotated bounds • '+style+' '+ratio,()=>{
  for(let n=1;n<=6;n++){
    const d=model.makeJournal(photos(n),'冬天的相遇',ratio,style);
    assert.ok(model.composePage(d,{},true));checkPage(d);
    if(n>4)continue;
    const ids=d.elements.filter(e=>e.type==='photo').map(e=>e.id);
    const before=JSON.stringify(d),{input,context}=writing.journalWritingBrief(d,{selectedId:'',purpose:'照片手帐',prompt:'像平时记笔记一样写。',destination:'overview',includeCaptions:true,includeTitle:true,placement:2,photoIds:ids,font:'serif',ink:'#753926'});
    const plan=JSON.parse(input.prompt).layoutPlan;
    assert.deepEqual([plan.width,plan.height,plan.photos[0].width,plan.photos[0].height],[d.width,d.height,5824,4368]);
    assert.ok(!input.prompt.includes('wxfile'));assert.ok(input.maxChars>=60&&input.maxChars<=240);
    if(n<=2)assert.ok(input.maxChars>120);
    for(const layout of ['side','stack','columns',undefined]){
      const suggestion={title:'湖畔',body:'字'.repeat(Math.min(160,input.maxChars)),captions:ids.map(id=>({id,text:'雪枝上的鸟儿'})),design:{style,variant:1,layout,lead:ids.at(-1),tilt:4,paper:'ivory',font:'brush',ink:'#19473e'}};
      const v=writing.applyJournalWriting(d,context,suggestion,true).document;checkPage(v);
      assert.equal(v.title,d.title);assert.equal(v.background,'#fcf5e7');
      assert.equal(writing.journalHeading(v).titleStyle.font,'serif');assert.equal(writing.journalHeading(v).color,'#753926');
      assert.deepEqual(v.elements.filter(e=>e.type==='photo').map(e=>e.src),photos(n).map(p=>p.src));
    }
    assert.equal(JSON.stringify(d),before);
  }
 });
}
test('slow paper setup opens creation exactly once, after the editor, and abandons superseded setup',async t=>{
 environment();const p=host('journal/editor'),presets=build('journal/services/journal-presets');
 let resolve,count=0,opens=0;
 t.mock.method(presets,'prepareJournalPreset',()=>new Promise(r=>{resolve=r;count++;}));
 p.setData({view:'setup',setupPreview:{id:'one'}});p._active=true;p._catalog=photos(2);
 p.openDocument=d=>p.setData({doc:d,view:'editor',ai:false});
 p.openAi=()=>{assert.equal(p.data.view,'editor');opens++;p.setData({ai:true})};
 const first=p.generateFromPhotos();await p.generateFromPhotos();assert.equal(count,1);assert.equal(opens,0);
 p.data.setupPreview.id='two';resolve({src:'old'});await first;assert.equal(opens,0);
 const second=p.generateFromPhotos();resolve({src:'new'});await second;
 assert.equal(opens,1);assert.ok(p.data.ai&&p.data.aiCreation&&p.data.aiIncludeCaptions);assert.equal(p.data.purpose,3);
});
test('provider directions allow only selected ids, bounded tilt and supported inks',()=>{
 const ai=build('services/journal-ai'),input={purpose:'照片手帐',requestId:'sample',images:[{id:'a'}],maxChars:200};
 const v=ai.parseJournalSuggestion({version:1,requestId:'sample',title:'待确认',body:'枝上有只鸟；看着像鸳鸯。',design:{style:'nature',variant:2,lead:'unselected',tilt:6,paper:'url(x)',layout:'side',ink:'white',x:-40}},input);
 assert.deepEqual(v.design,{style:'nature',variant:2,layout:'side'});assert.equal(v.body,'枝上有只鸟。看着像鸳鸯。');
});
test('browsing paints a detached bitmap without mounting a live drawing surface',()=>{
 environment();let def,reads=0,native=0;
 global.Component=d=>def=d;fresh('journal/journal-ink/index');
 const ctx=new Proxy({},{get:()=>()=>{}});
 wx.createOffscreenCanvas=()=>({getContext:()=>ctx,toDataURL:()=>{reads++;return 'data:image/png;base64,YQ=='}});
 wx.createSelectorQuery=()=>{native++;throw Error('unexpected selector')};wx.nextTick=f=>f();
 const stroke={id:'s',tool:'marker',width:4,color:'#285b49',points:[[40,40],[50,55]]};
 const p={...def.methods,data:{...def.data,width:900,height:1200,scale:.4,owner:'old/1',active:false,strokes:[stroke]},setData(v){Object.assign(this.data,v)}};
 def.lifetimes.ready.call(p);assert.equal(native,0);assert.equal(reads,1);assert.equal(p.data.paperOwner,'old/1');assert.equal(p.data.rasterizing,false);
 p.data.owner='old/2';p.data.strokes=[];Object.values(def.observers)[0].call(p);assert.equal(p.data.paperInk,'');def.lifetimes.detached.call(p);
});
test('page overlay lock publishes only after the observer and follows the last open owner',t=>{
 environment();const queue=[],writes=[],page={data:{uiOverlayOpen:false},setData(v){Object.assign(this.data,v);writes.push(v.uiOverlayOpen);}};
 const old=global.getCurrentPages;t.after(()=>{global.getCurrentPages=old;});
 global.getCurrentPages=()=>[page];wx.nextTick=f=>queue.push(f);const {modalLayer}=fresh('services/modal-layer'),one={},two={};
 modalLayer(one,true);modalLayer(two,true);modalLayer(one,false);assert.deepEqual(writes,[]);queue.shift()();assert.deepEqual(writes,[true]);
 modalLayer(two,false);modalLayer(one,true);queue.shift()();assert.deepEqual(writes,[true]);modalLayer(one,false);queue.shift()();assert.deepEqual(writes,[true,false]);
});
test('a reset during login gets one new code, never replays uploads and stops on a second reset',async()=>{
 environment();const net=fresh('services/vision-network');let code=0;const seen=[];
 wx.login=o=>o.success({code:String(++code)});wx.request=o=>{seen.push(o.data.code);assert.ok(o.url.endsWith('/vision/auth/wechat'));if(code!==2)o.fail({errMsg:'net::ERR_CONNECTION_RESET'});else o.success({statusCode:200,data:{access_token:'fixture',expires_in:300}});};
 await Promise.all([net.connectBusiness(),net.connectBusiness()]);assert.deepEqual(seen,['1','2']);net.forgetConnection();
 await assert.rejects(net.connectBusiness(),/登录连接中断/);assert.deepEqual(seen,['1','2','3','4']);
});
test('model selects a different lead, size, alignment and signed rotation for each original',()=>{
 const d=model.makeJournal(photos(2),'林间','1:1','nature');
 assert.ok(model.composePage(d,{},true));
 const [a,b]=d.elements.filter(e=>e.type==='photo');
 const prints=[{id:b.id,size:95,rotation:2,anchor:'end'},{id:a.id,size:80,rotation:-4,anchor:'start'}];
 const positions=structuredClone(d);
 assert.ok(model.composePage(d,{layout:'columns',prints}));checkPage(d);
 assert.ok(b.x<a.x);assert.equal(a.rotation,-4);assert.equal(b.rotation,2);
 assert.ok(model.composePage(positions,{layout:'columns',prints:prints.map(v=>({...v,size:100}))}));
 assert.ok(positions.elements.find(p=>p.id===a.id).w>a.w);
});
test('extreme phone pairs and four full captions still admit a landscape brief',()=>{
 for(const pair of [[.56,1.778],[1.778,.56],[.75,1.333],[1.333,.75]]){
  const d=model.makeJournal(photos(4).map((p,i)=>({...p,width:pair[i%2]*1000,height:1000})),'冬日','4:3','nature');
  assert.ok(model.composePage(d,{},true));checkPage(d);
  const ids=d.elements.filter(e=>e.type==='photo').map(e=>e.id);
  const {input,context}=writing.journalWritingBrief(d,{selectedId:'',purpose:'照片手帐',prompt:'',destination:'overview',includeCaptions:true,includeTitle:true,placement:2,photoIds:ids});
  assert.ok(input.maxChars>=60);
  const v=writing.applyJournalWriting(d,context,{title:'题'.repeat(14),body:'字'.repeat(input.maxChars),captions:ids.map(id=>({id,text:'枝'.repeat(20)})),design:{style:'nature',variant:1}},true).document;
  checkPage(v);
 }
});

test('phone 4:3 portrait lead stays full height beside two stacked support photos',()=>{
 for(const style of ['nature','magazine','minimal'])for(const count of [33,72]){
  const sizes=[[4096,3072],[3072,4096],[2676,5824]];
  const d=model.makeJournal(photos(3).map((p,i)=>({...p,width:sizes[i][0],height:sizes[i][1]})),'冬日','4:3',style);
  assert.ok(model.composePage(d,{},true));
  const ids=d.elements.filter(e=>e.type==='photo').map(e=>e.id),before=structuredClone(d);
  const {context}=writing.journalWritingBrief(d,{selectedId:'',purpose:'照片手帐',prompt:'第二张作为主图，上下排，不要旋转',destination:'overview',includeCaptions:true,includeTitle:true,placement:2,photoIds:ids,font:'serif',ink:'#753926'});
  const suggestion={title:'冬日荷塘',body:'字'.repeat(count),captions:ids.map(id=>({id,text:'雪枝上的鸟儿'})),design:{style,variant:1,layout:'columns',lead:ids[0],tilt:4,paper:'ivory',font:'serif',ink:'#19473e'}};
  const page=writing.applyJournalWriting(d,context,suggestion,true).document;
  checkPage(page);assert.deepEqual(d,before);
  const [a,lead,b]=page.elements.filter(e=>e.type==='photo');
  assert.ok(a.y+a.h<b.y);
  assert.ok(lead.h>page.height/2&&lead.w*lead.h>Math.max(a.w*a.h,b.w*b.h));
  assert.deepEqual([a.rotation,lead.rotation,b.rotation],[0,0,0]);
 }
});
