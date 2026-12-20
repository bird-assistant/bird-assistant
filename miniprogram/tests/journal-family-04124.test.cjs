const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {environment,host,build,tap,service}=require('./helpers/received-books.cjs');
function phone(){
  environment();
  wx.getWindowInfo=()=>({windowWidth:365,windowHeight:814,screenHeight:814,statusBarHeight:26,safeArea:{bottom:790}});
  wx.getMenuButtonBoundingClientRect=()=>({top:32,bottom:64});
  wx.nextTick=f=>f();wx.showToast=()=>{};wx.pageScrollTo=()=>{};
}
function book(ratio='3:4'){
  return build('services/journal-model').makeJournal([{id:'one',src:'/user/photo.jpg',label:'河岸',notes:'',selected:true,persisted:true}], '雨后的河岸',ratio);
}
test('all habitat plates ship as transparent full-size PNGs with matching metadata and no source enlargement',()=>{
  const inventory=require('../design/field-journal-04124/delivery-04136.json');
  const {journalDecorations:art,ornamentSource}=build('services/journal-appearance');
  const groups=build('journal/services/insert-ornament').ornamentGroups;
  assert.deepEqual(groups.flatMap(g=>g.items),art);assert.equal(art.length,24);assert.equal(new Set(art.map(x=>x.id)).size,24);
  assert.deepEqual(readdirSync('miniprogram/journal/assets/decorations').sort(),art.map(a=>a.id+'.png').sort());
  assert.equal(ornamentSource('not-an-ornament'),'');
  for(const a of art){
    const r=inventory.find(x=>x.id===a.id),png=readFileSync('miniprogram'+ornamentSource(a.id));
    assert.equal(createHash('sha256').update(png).digest('hex'),r.sha256);
    assert.equal(png.readUInt32BE(16),a.width);assert.equal(png.readUInt32BE(20),a.height);
    assert.ok(Math.max(a.width,a.height)>=360);assert.ok(a.width<=r.crop[2]-r.crop[0]&&a.height<=r.crop[3]-r.crop[1]);
    assert.ok(png.includes(Buffer.from('tRNS')));assert.ok(png.length===r.bytes);
  }
});
test('each ornament fits all three page ratios, starts proportionally and retains its shape through resize and thumbnail projection',()=>{
  phone();const m=build('services/journal-model'),{insertOrnament}=build('journal/services/insert-ornament');
  const {resizeOrnament}=build('services/journal-resize'),{journalThumbnail}=build('services/journal-thumbnail');
  for(const ratio of ['3:4','1:1','4:3'])for(const art of build('services/journal-appearance').journalDecorations){
    const d=book(ratio),before=structuredClone(d.elements),e=insertOrnament(d,art.id);
    assert.deepEqual(d.elements,before);assert.ok(e.ornamentRatioLocked);assert.ok(e.x>=0&&e.y>=0&&e.x+e.w<=d.width&&e.y+e.h<=d.height);
    assert.ok(Math.abs(e.w/e.h-art.width/art.height)<.001);d.elements.push(e);
    for(const key of ['w','h']){
      resizeOrnament(e,key,3000,d);m.fit(d);
      assert.ok(Math.abs(e.w/e.h-art.width/art.height)<.003);assert.ok(e.x+e.w<d.width+.01&&e.y+e.h<d.height+.01);
    }
    const t=journalThumbnail(d,400).elements.at(-1);
    if(e.type!=='tape')assert.equal(t.src,'/journal/assets/decorations/'+art.id+'.png');
  }
});
test('read-only files round trip all 24 ornaments and leave old unlocked positions and dimensions untouched',async()=>{
  phone();const d=book(),m=build('services/journal-model'),s=service();
  const legacy=m.element('fern',{x:42,y:29,w:237,h:111});
  d.elements.push(legacy,...build('services/journal-appearance').journalDecorations.map(art=>build('journal/services/insert-ornament').insertOrnament(d,art.id)));
  const original=JSON.stringify(d);const out=await s.exportReadOnlyJournal(d,'观鸟者'),saved=await s.importReadOnlyJournal(out.path);
  assert.equal(JSON.stringify(d),original);
  const opened=await s.openReadOnlyJournal(saved.id),items=opened.document.elements.slice(-25);opened.release();assert.equal(items.length,25);
  assert.deepEqual(items.map(e=>[e.type,e.x,e.y,e.w,e.h,e.ornamentRatioLocked]),d.elements.slice(-25).map(e=>[e.type,e.x,e.y,e.w,e.h,e.ornamentRatioLocked]));
});
test('a failed artwork load does not poison later shelf renders and concurrent callers share one job',async()=>{
  const source=readFileSync('.test-build/services/journal-art.js','utf8'),exports={};
  let loads=0;const local=()=>({nativeDeadline:start=>new Promise(start)});
  local.async=path=>{assert.equal(path,'../journal/ready.js');return ++loads===1?Promise.reject(Error('offline')):Promise.resolve({})};
  new Function('require','exports',source)(local,exports);
  const first=exports.prepareOrnaments();assert.equal(first,exports.prepareOrnaments());await assert.rejects(first,/offline/);
  await Promise.all([exports.prepareOrnaments(),exports.prepareOrnaments()]);assert.equal(loads,2);
});
test('burst deletion writes only the selected view layer, retains one undo unit and rejects stale input',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});phone();
  const d=book(),p=host('journal/editor');p.openDocument(d,false);
  const a=d.elements.find(e=>e.type==='text'),other=d.elements.find(e=>e.type==='text'&&e.id!==a.id);
  p.select(tap('id',a.id));const orig=a.text,patches=[],write=p.setData.bind(p);
  p.setData=(patch,done)=>{patches.push(Object.keys(patch));write(patch,done);};
  const event=value=>({currentTarget:{dataset:{id:a.id,key:'text'}},detail:{value}});
  for(let n=80;n>=0;n--)p.text(event('芦苇边的白鹭'+'观'.repeat(n)));
  t.mock.timers.tick(50);
  assert.equal(p.data.doc.elements.find(x=>x.id===a.id).text,'芦苇边的白鹭');
  assert.ok(!patches.flat().some(k=>['doc','selected','renderElements','bookPages','backgroundPresets'].includes(k)));
  assert.ok(patches.flat().filter(k=>k.endsWith('.rows')).length<=2);
  assert.ok(p.data.renderElements.find(x=>x.id===a.id).rows.some(r=>r.text.includes('芦苇边的白鹭')));
  p.editorInputBlur();assert.equal(p._past.length,1);p.undo();assert.equal(p.data.doc.elements.find(e=>e.id===a.id).text,orig);
  p.redo();p.select(tap('id',other.id));const snapshot=JSON.stringify(p.data.doc);p.text(event('迟到的输入'));assert.equal(JSON.stringify(p.data.doc),snapshot);
});
test('a locked feather at the page edge can grow to the requested width and return to the previous anchor',t=>{
  t.mock.timers.enable({apis:['setTimeout']});phone();const p=host('journal/editor');
  p.openDocument(book(),false);p.addDecoration(tap('id','feather'));
  const a=p.data.selected,d=p.data.doc;Object.assign(a,{x:d.width-a.w,y:d.height-a.h});p.refresh();
  const before=structuredClone(a),adjust=w=>p.previewAdjust({currentTarget:{dataset:{key:'w'}},detail:{value:w}});
  adjust(260);p.flushPendingPreview();assert.equal(a.w,260);assert.ok(a.x+a.w<=d.width+.01&&a.y+a.h<=d.height+.01);
  adjust(before.w);p.flushPendingPreview();assert.ok(Math.abs(a.x-before.x)<.02&&Math.abs(a.y-before.y)<.02);
  adjust(260);p.finishAdjustment();p.undo();assert.equal(p.data.selected.w,before.w);
});
