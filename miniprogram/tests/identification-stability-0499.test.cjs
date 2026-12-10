const {test}=require('node:test'),assert=require('node:assert/strict');
const {captureWorkspace}=require('../.test-build/services/capture-workspace.js');
const {primaryLiveTrack,trackOverlays}=require('../.test-build/services/vision-live.js');
const H=require('./helpers/originals.cjs');
const candidate={rank:1,name:'大山雀',score:.6,scoreType:'relative_similarity',scoreText:'相对相似度60%'};
const track=(id,appearance,extra={})=>({id,appearance,candidates:[],box:{x1:.2,y1:.2,x2:.5,y2:.6},label:appearance==='lost'?'暂时丢失 · 预测位置':'正在确认目标',...extra});
test('a detected target takes priority over an earlier lost track without changing either result',()=>{
 const lost=track(1,'lost'),seen=track(2,'confirmed',{candidates:[candidate]});const input=[lost,seen],before=structuredClone(input);
 assert.equal(primaryLiveTrack(input),seen);assert.deepEqual(input,before);
 assert.equal(primaryLiveTrack([lost,track(3,'tentative')]).id,3);assert.equal(primaryLiveTrack([lost]),lost);assert.equal(primaryLiveTrack([]),undefined);
});
test('confirmed current candidates take priority while true losses remain labelled as predictions',()=>{
 const ordinary=track(3,'confirmed',{candidates:[candidate]}),reviewed=track(5,'confirmed',{candidates:[{...candidate,scoreType:'dongniao_confidence'}]});
 assert.equal(primaryLiveTrack([track(1,'lost'),track(2,'tentative'),ordinary,reviewed]),reviewed);
 assert.equal(primaryLiveTrack([track(1,'lost'),track(2,'tentative'),ordinary]),ordinary);
});
test('a redundant prediction overlay yields to the current box, retaining the full underlying review track',()=>{
 const lost=track(1,'lost'),seen=track(2,'confirmed'),away=track(3,'lost',{box:{x1:.7,y1:.3,x2:.85,y2:.5}}),input=[lost,seen,away],before=structuredClone(input);
 const projected=trackOverlays(input,390,650,390,650);assert.equal(projected[0].style,'display:none');assert.equal(projected[0].labelStyle,'display:none');assert.notEqual(projected[1].style,'display:none');assert.notEqual(projected[2].style,'display:none');assert.equal(projected.length,3);assert.deepEqual(input,before);
 assert.notEqual(trackOverlays([lost],390,650,390,650)[0].style,'display:none');
});
test('natural panel growth keeps normal camera controls above the separate shutter and adds one scroll budget',()=>{
 const compact=captureWorkspace(390,670,{tools:170,footer:104}),expanded=captureWorkspace(390,670,{tools:310,footer:104});
 assert.equal(compact.captureToolsHeight,170);assert.equal(expanded.captureToolsHeight,310);assert.equal(expanded.captureFooterHeight,104);assert.ok(expanded.capturePanelHeight>compact.capturePanelHeight);assert.equal(expanded.captureScrollable,false);
 const long=captureWorkspace(390,670,{tools:1300,footer:104});assert.equal(long.capturePanelHeight,538);assert.equal(long.captureToolsHeight+long.captureFooterHeight,long.capturePanelHeight);assert.equal(long.captureScrollable,true);
});
test('panel geometry remains bounded across invalid, zero, narrow, short and split dimensions',()=>{
 for(const [w,h]of [[NaN,NaN],[0,0],[320,250],[390,380],[430,740],[844,320],[1024,650]])for(const tools of [0,100,9000]){
  const r=captureWorkspace(w,h,{tools,footer:108});assert.ok(Object.values(r).filter(v=>typeof v==='number').every(v=>Number.isFinite(v)&&v>=0));assert.ok(r.capturePanelHeight<=Math.max(0,Number.isFinite(h)?h:0));assert.equal(r.capturePanelHeight,r.captureToolsHeight+r.captureFooterHeight);
 }
});
function page(){H.setup();let def;global.Page=v=>def=v;H.vmModule('pages/identify/index');delete global.Page;const p={data:structuredClone(def.data),setData(v,done){Object.assign(this.data,v);done?.();}};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);Object.assign(p.data,{height:650,cameraPaneWidth:390,captureSplit:false,captureToolsWidth:390});p._visible=true;return p;}
test('production expansion, collapse and zoom actions measure natural content after the UI commit',()=>{
 const p=page(),ticks=[];let query,measurements=0;wx.nextTick=f=>ticks.push(f);wx.createSelectorQuery=()=>{let selectors=[];query={in(){return this;},select(s){selectors.push(s);return this;},boundingClientRect(){return this;},exec(done){if(selectors.includes('.capture-tools-content')){measurements++;done([{height:p.data.expanded?330:140},{height:104}]);}}};return query;};
 p.expand();assert.equal(p.data.expanded,true);assert.equal(measurements,0);ticks.splice(0).forEach(f=>f());assert.equal(p.data.captureToolsHeight,332);
 p.toggleClues();ticks.splice(0).forEach(f=>f());assert.equal(p.data.clueCollapsed,false);
 p.expand();ticks.splice(0).forEach(f=>f());assert.equal(p.data.captureToolsHeight,142);
 p.toggleZoom();assert.equal(p.data.zoomOpen,true);ticks.splice(0).forEach(f=>f());assert.ok(measurements>=3);
});
test('a hidden page rejects a late layout result and repeated measure requests coalesce',()=>{
 const p=page(),ticks=[];let finish,calls=0;wx.nextTick=f=>ticks.push(f);wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},boundingClientRect(){return this;},exec(done){calls++;finish=done;}});
 p.measureClues();p.measureClues();assert.equal(ticks.length,1);ticks.shift()();assert.equal(calls,1);const before=p.data.capturePanelHeight;p._visible=false;p._clueMeasureGeneration++;finish([{height:600},{height:104}]);assert.equal(p.data.capturePanelHeight,before);
});
