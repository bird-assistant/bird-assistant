const {test}=require('node:test'),assert=require('node:assert/strict');
const {environment,host,build}=require('./helpers/received-books.cjs');
const m=build('services/journal-model'),book=build('services/journal-book'),writing=build('journal/services/journal-writing');
const labels=['翅上的黄斑','雪下的树杈','池边的倒影','一颗种子','晨雾','溪畔'];
const images=n=>[1.333,.75,1,1.778,.56,1.25].slice(0,n).map((aspect,i)=>({
 id:'a'+i,label:labels[i],src:'/image'+i+'.jpg',width:Math.round(aspect*1000),height:1000,
 notes:'',sample:false,selected:true,persisted:true
}));
const photos=d=>d.elements.filter(e=>e.type==='photo');
const field=(id,part,value)=>({currentTarget:{dataset:{id,part}},detail:{value}});
function setup(n=4){
 environment();const p=host('journal/editor');p._catalog=images(n);
 p.setData({assets:p._catalog,title:'冬日来客',setupSubtitle:'十二月的观鸟手记',flowHeight:780,journalWindowWidth:390});
 return p;
}
function clear(d){
 assert.ok(m.validJournal(d));assert.ok(m.managedPage(d));
 const boxes=[];
 for(const e of d.elements){
   if(e.type==='text')assert.equal(m.textLayout(e,d).overflow,false);
   const a=Math.abs(e.rotation)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
   const w=c*e.w+s*e.h,h=s*e.w+c*e.h,x=e.x+(e.w-w)/2,y=e.y+(e.h-h)/2;
   assert.ok(x>=-.05&&y>=-.05&&x+w<=d.width+.05&&y+h<=d.height+.05);
   for(const b of boxes)assert.ok(x+w<=b.x+.05||b.x+b.w<=x+.05||y+h<=b.y+.05||b.y+b.h<=y+.05,e.type+' vs '+b.type);
   boxes.push({x,y,w,h,type:e.type});
   if(e.type==='photo')assert.ok(Math.abs(e.w/e.h-e.iw/e.ih)<.001);
 }
}
for(const style of ['nature','magazine','minimal'])for(const ratio of ['3:4','1:1','4:3']){
 test('visual hierarchy, original order and complete photo notes '+style+' '+ratio,()=>{
  const p=setup();
  for(let n=1;n<=4;n++){
   p._catalog=images(n);p.setData({style,ratio,detailPages:false,assets:p._catalog});
   const cover=p.starterDocument();clear(cover);assert.equal(cover.version,1);
   assert.equal(cover.elements[0].text,p.data.setupSubtitle);
   assert.ok(cover.elements[1].titleStyle.fontSize>cover.elements[0].fontSize);
   assert.deepEqual(photos(cover).map(e=>e.src),p._catalog.map(a=>a.src));
   if(n===4)assert.ok(photos(cover).every(e=>Math.min(e.w,e.h)>100));
   p.details();
   for(const a of p._catalog){
    p.photoText(field(a.id,'heading',a.label+'记'));
    p.photoText(field(a.id,'body',a.id+'字'.repeat(198)));
   }
   const d=p.starterDocument();assert.equal(d.pages.length,n+1);
   assert.equal(d.coverPageId,d.activePageId);clear(d);
   for(const [i,q] of d.pages.slice(1).entries()){
    const a=p._catalog[i],single=book.journalPageDocument(d,q.id);
    clear(single);assert.equal(photos(single)[0].src,a.src);
    assert.equal(single.elements[1].text,a.id+'字'.repeat(198));
    assert.equal(single.elements[1].title,a.label+'记');
   }
  }
 });
}
test('a two-photo diagonal and unforced left, right and center titles',()=>{
 const p=setup(2);const d=p.starterDocument(),[a,b]=photos(d);
 assert.ok(a.x<b.x&&a.y<b.y);
 assert.equal(d.elements[1].titleStyle.textAlign,'right');
 p._catalog=images(1);assert.equal(p.starterDocument().elements[1].titleStyle.textAlign,'center');
 p.data.style='magazine';assert.equal(p.starterDocument().elements[1].titleStyle.textAlign,'left');
});
test('notes follow the selected photo through reorder, cover suggestion, save and reopen',()=>{
 const p=setup(),storage=build('services/journal-storage');p.details();
 for(const a of p._catalog)p.photoText(field(a.id,'body','私人笔记'+a.id));
 p._pickedOrder=['a2','a1','a0','a3'];
 const d=p.starterDocument(),ids=photos(d).map(e=>e.id);
 const {input,context}=writing.journalWritingBrief(d,{photoIds:ids,prompt:'',purpose:'照片手帐',destination:'overview',includeTitle:true,includeCaptions:true,placement:2});
 assert.ok(!input.prompt.includes('私人笔记'));
 const result=writing.applyJournalWriting(d,context,{title:'雪地一瞥',body:'灰色的枝头落了一层雪。',captions:ids.map(id=>({id,text:'树杈'})),design:{style:'magazine',variant:1}},true).document;
 storage.saveJournalState(result,storage.editorHistory([],[]));
 const saved=m.readJournals().find(row=>row.id===d.id);assert.ok(saved);
 assert.equal(saved.title,'冬日来客');assert.equal(saved.elements[0].text,'十二月的观鸟手记');
 assert.equal(saved.elements[1].title,'雪地一瞥');
 saved.pages.slice(1).forEach((q,i)=>{
   const id=p._pickedOrder[i],single=book.journalPageDocument(saved,q.id);
   assert.equal(single.elements[1].text,'私人笔记'+id);
   assert.equal(photos(single)[0].src,p._catalog.find(a=>a.id===id).src);
 });
});
test('a dense six-photo cover gets six readable pages only with note import enabled',()=>{
 const p=setup(6);p.setData({ratio:'4:3'});p._catalog.forEach(a=>a.notes='字'.repeat(40));
 assert.equal(p.starterDocument().version,1);p.notes();
 const d=p.starterDocument();clear(d);assert.equal(d.pages.length,7);
 for(const q of d.pages.slice(1)){const single=book.journalPageDocument(d,q.id);clear(single);assert.equal(single.elements[1].text,'字'.repeat(40));}
});
test('a short observation keeps its heading and its body through a caption suggestion',()=>{
 const p=setup(1);p.notes();p._catalog[0].notes='在水面看见倒影';
 const d=p.starterDocument();const cap=d.elements.find(e=>e.photoId);
 assert.equal(cap.title,labels[0]);assert.equal(cap.text,p._catalog[0].notes);
 const {context}=writing.journalWritingBrief(d,{photoIds:[cap.photoId],prompt:'',purpose:'照片手帐',destination:'overview',includeTitle:true,includeCaptions:true,placement:2});
 const after=writing.applyJournalWriting(d,context,{title:'池边',body:'水面有涟漪。',captions:[{id:cap.photoId,text:'池边的身影'}],design:{style:'nature',variant:1}},true).document;
 assert.equal(after.elements.find(e=>e.id===cap.id).text,cap.text);
});
test('excess line breaks leave entered text in setup instead of opening a clipped draft',async()=>{
 const p=setup(1);p.details();const body='句\n'.repeat(80);
 p.photoText(field('a0','body',body));p.setData({view:'setup',style:'minimal'});
 p.openDocument=()=>assert.fail('overflow was not blocked');
 await p.generate();assert.match(p.data.error,/放不下/);assert.equal(p.data.photoTexts.a0.body,body);
});
