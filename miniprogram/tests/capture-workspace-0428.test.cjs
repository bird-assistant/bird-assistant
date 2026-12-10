const {test}=require('node:test');
const assert=require('node:assert/strict');
const {captureWorkspace}=require('../.test-build/services/capture-workspace.js');
test('narrow capture overlays the full camera while wide panes partition the window and reserve the shutter',()=>{
 for(const w of [280,327,390,700,759,760,940,1000,1108,1440,1920])for(const h of [150,260,299,300,379,380,580,900]){
  const p=captureWorkspace(w,h);assert.equal(p.captureSplit,w>=760&&h>=180);assert.ok(p.captureToolsHeight>=0);assert.equal(p.captureToolsHeight+p.captureFooterHeight,p.capturePanelHeight);
  if(p.captureSplit){assert.equal(p.cameraPaneWidth+p.captureToolsWidth,w);assert.equal(p.cameraPaneHeight,h);assert.equal(p.capturePanelHeight,h);assert.ok(p.captureToolsWidth>=300);}
  else{assert.equal(p.cameraPaneWidth,w);assert.equal(p.cameraPaneHeight,h);assert.ok(p.capturePanelHeight<=h);assert.equal(p.captureToolsWidth,w);}
  assert.ok(p.captureFooterHeight>=64);assert.ok(p.captureFooterHeight<=p.capturePanelHeight);assert.ok(p.zoomWidth<=p.captureToolsWidth);
 }
});
test('a resized live view measures the new camera pane after layout and preserves an explicit clue collapse',()=>{
 let window={windowWidth:940,windowHeight:666,screenHeight:666,statusBarHeight:24},definition,host;
 const chain={rows:[],in(){this.rows=[];return this;},select(selector){this.selector=selector;return this;},boundingClientRect(fn){const rect=this.selector==='.viewfinder'?{top:0,bottom:host.data.cameraPaneHeight,width:host.data.cameraPaneWidth,height:host.data.cameraPaneHeight}:null;if(fn)fn(rect);this.rows.push(rect);return this;},exec(fn){fn?.(this.rows);}};
 global.wx={canIUse:()=>false,getWindowInfo:()=>window,getMenuButtonBoundingClientRect:()=>({left:840,top:30,bottom:62}),nextTick:f=>f(),createSelectorQuery:()=>chain};
 global.Page=v=>definition=v;const file=require.resolve('../.test-build/pages/identify/index.js');delete require.cache[file];require(file);
 host={data:{...structuredClone(definition.data),liveActive:true},_clueToggled:false,setData(v,done){Object.assign(this.data,v);done?.();},clearTracks(){},updateZoomView(){},measureClues(){}};
 for(const key of ['onResize','measureCameraViewport','autoClueLayout'])host[key]=definition[key].bind(host);
 host.onResize();assert.equal(host.data.captureSplit,true);assert.equal(host.data.clueCollapsed,false);assert.deepEqual(host._viewport,{width:host.data.cameraPaneWidth,height:host.data.cameraPaneHeight});assert.equal(host._overlayBounds.bottom,host.data.cameraPaneHeight-8);
 host._clueToggled=true;host.data.clueCollapsed=true;window={...window,windowWidth:1108};host.onResize();assert.equal(host.data.clueCollapsed,true);assert.equal(host._viewport.width,host.data.cameraPaneWidth);
});
