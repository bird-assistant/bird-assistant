const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,host,environment}=require('./helpers/received-books.cjs');
const {profiles}=require('../scripts/windows-04135.json');
const plan=require('../scripts/phone-targets-04138.json');
const catalog=require('../scripts/routes-04138.json');
const app=require('../miniprogram/app.json');

test('each user-facing route has a source projection, apart from pure asset loaders',()=>{
  const loaders=/^(typography(-[a-z]+)?|paper-art-[abc]|calendar-art)\/index$/;
  const paths=[...app.pages,...app.subpackages.flatMap(p=>p.pages.map(name=>p.root+'/'+name))];
  assert.deepEqual(Object.keys(catalog.routes).sort(),paths.filter(p=>!loaders.test(p)).sort());
  const scenes=[...Object.values(catalog.routes),...catalog.additional];
  assert.equal(new Set(scenes).size,scenes.length);
});

test('phone target groups cover every logical window and preserve the first acceptance device',()=>{
  const {targets,crossFamily}=plan;
  assert.equal(targets[0].models[0],plan.reference);
  assert.equal(plan.reference,'Pura 70 Pro+');
  const seen=new Set([...crossFamily,...targets.flatMap(t=>t.profiles)]);
  assert.deepEqual(seen,new Set(profiles.map(p=>p.id)));
  const names=targets.flatMap(t=>t.models);
  for(const model of ['Mate 80','Mate 90','Pura 90','iPhone 18 Pro','iPhone 18 Pro Max','Xiaomi 17','vivo X300','Find X9']){
    assert.ok(names.includes(model),model);
  }
});

test('two references fit a compact phone and a split guide pane, three remain scrollable',()=>{
  const {comparisonWidth}=build('services/field-guide');
  for(const p of profiles){
    const w=p.width;
    environment();
    wx.getWindowInfo=()=>({windowWidth:w,windowHeight:p.height,statusBarHeight:p.statusBarHeight});
    const page=host('field/compare');
    page.setData({ids:['duck','crane'],subject:{src:'photo.jpg'}});
    page.resizeColumns();
    const width=page.data.compareSplit?Math.floor(w*2/3)-1:w;
    assert.equal(page.data.compareSplit,w>=760,p.id);
    assert.equal(page.data.columnWidth,comparisonWidth(width,2));
    assert.ok(page.data.columnWidth>=132&&page.data.columnWidth*2+12<=width-32,p.id);
  }
  assert.equal(comparisonWidth(320,2),138);
  assert.equal(comparisonWidth(320,3),156);
});

test('short editor stacks fit the real toolbar, canvas, and two rows above the safe area',()=>{
  const {editorChrome,journalEditorPanes}=build('services/journal-workspace');
  for(const h of [360,500,526,547,548,572,588,780]){
    const chrome=h<548?46+52+18+20+4:54+60+18+28+12;
    assert.equal(editorChrome(h),chrome);
    for(const safe of [0,18,24,34]){
      const {stageHeight,controlsHeight,mediaGap}=journalEditorPanes(h,1200,false,false,safe);
      assert.equal(stageHeight+controlsHeight+chrome,h);
      if(h>=chrome+120+247+safe){
        assert.ok(stageHeight>=120);assert.ok(controlsHeight>=247+safe);
        assert.equal(mediaGap,12);
      }else assert.ok(179+mediaGap>=controlsHeight+7);
    }
  }
});

test('a short reader has two rows for playback and export on first paint',()=>{
  environment();
  const model=build('services/journal-model'),page=host('journal/reader');
  wx.getWindowInfo=()=>({windowWidth:344,windowHeight:606,screenHeight:606,statusBarHeight:36,safeArea:{bottom:588}});
  const doc=model.makeJournal([],'水岸','3:4');
  page._document=doc;page.resize();
  const first=page.data.stageHeight;
  doc.elements.push(model.element('audio',{src:'/user/call.mp3',persisted:true,media:{version:1,title:'水岸',duration:12,start:2,end:10,loop:false,muted:false,format:'mp3'}}));
  page.project(false);
  assert.equal(page.data.mediaCount,1);assert.equal(page.data.stageHeight,first);
  assert.ok(page.data.stageHeight>=240&&page.data.stageHeight+252+18<=page.data.readerHeight);
});
