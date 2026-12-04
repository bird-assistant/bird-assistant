const {test}=require('node:test');
const assert=require('node:assert/strict');
const model=require('../.test-build/services/journal-model.js');
const format=require('../.test-build/services/journal-text.js');
const {journalThumbnail}=require('../.test-build/services/journal-thumbnail.js');
const {renderJournal}=require('../.test-build/services/journal-render.js');
const {registerPage}=require('./helpers/page-lifecycle.cjs');
function page(t){
 t.mock.timers.enable({apis:['setTimeout']});global.wx={canIUse:()=>false,getWindowInfo:()=>({windowWidth:360,windowHeight:780,statusBarHeight:24}),getMenuButtonBoundingClientRect:()=>({left:260,top:30,bottom:62}),getStorageSync:()=>'',setStorageSync(){},nextTick:f=>f(),pageScrollTo(){},getFileSystemManager:()=>({unlink(){}})};
 let def;global.Page=d=>def=d;const file=require.resolve('../.test-build/journal/editor/index.js');delete require.cache[file];require(file);
 const p={data:structuredClone(def.data),setData(v){Object.assign(this.data,v);},getTabBar:()=>({setData(){}})};for(const[k,v]of Object.entries(def))if(k!=='data')p[k]=typeof v==='function'?v.bind(p):structuredClone(v);registerPage(p);p.onLoad();p._active=true;
 const d=model.makeJournal([],'Keep name');d.paper='plain';d.elements=[model.element('text',{title:'Heading',text:'Body',font:'sans',w:600,h:400})];p.openDocument(d,true);p.select({currentTarget:{dataset:{id:d.elements[0].id}}});return p;
}
const action=(key,value='')=>({currentTarget:{dataset:{key,value}}});
test('legacy heading stays bold until explicitly changed; split body style leaves the heading intact',()=>{
 const e=model.element('text',{title:'Title',text:'Body',fontSize:24});const original=structuredClone(e);
 assert.equal(format.textStyle(e,'title').bold,true);assert.equal(format.textStyle(e,'body').bold,false);
 format.applyTextStyle(e,{italic:true,underline:true,color:'#a04f35',bold:true},'body');
 assert.deepEqual(format.textStyle(e,'title'),format.textStyle(original,'title'));assert.equal(format.textStyle(e,'body').bold,true);
 format.applyTextStyle(e,{bold:false},'title');assert.equal(model.textLayout(e,{height:1200}).rows[0].bold,false);
});
test('separate formatting, linked formatting, size hierarchy and undo survive the editor and document round trip',t=>{
 const p=page(t);p.toggleTextLink({detail:{value:false}});p.selectTextPart({currentTarget:{dataset:{part:'title'}}});p.appearance(action('bold'));p.appearance(action('italic'));p.appearance(action('underline'));p.appearance(action('color','#a04f35'));
 assert.equal(format.textStyle(p.data.selected,'title').bold,false);assert.equal(format.textStyle(p.data.selected,'title').underline,true);assert.equal(format.textStyle(p.data.selected,'body').underline,false);
 p.undo();assert.notEqual(format.textStyle(p.data.selected,'title').color,'#a04f35');p.redo();assert.equal(format.textStyle(p.data.selected,'title').color,'#a04f35');
 p.toggleTextLink({detail:{value:true}});p.appearance(action('bold'));assert.equal(format.textStyle(p.data.selected,'title').bold,true);assert.equal(format.textStyle(p.data.selected,'body').bold,true);
 const ratio=format.textStyle(p.data.selected,'title').fontSize/format.textStyle(p.data.selected,'body').fontSize;format.resizeTextStyle(p.data.doc.elements[0],32,'both');assert.equal(format.textStyle(p.data.doc.elements[0],'title').fontSize,Math.round(32*ratio));
 const saved=JSON.parse(JSON.stringify(p.data.doc));assert.ok(model.validJournal(saved));assert.equal(saved.title,'Keep name');assert.deepEqual(model.textLayout(saved.elements[0],saved),model.textLayout(p.data.doc.elements[0],p.data.doc));
});
test('switching to a separate heading keeps the larger linked size editable without shrinking the body',t=>{
 const p=page(t);p.adjust({...action('fontSize'),detail:{value:64}});const heading=format.textStyle(p.data.selected,'title').fontSize;assert.ok(heading>64);
 p.toggleTextLink({detail:{value:false}});p.selectTextPart({currentTarget:{dataset:{part:'title'}}});assert.equal(p.data.textFormat.fontSizeMax,128);assert.equal(p.data.textFormat.fontSize,heading);
 p.adjust({...action('fontSize'),detail:{value:100}});assert.equal(format.textStyle(p.data.selected,'title').fontSize,100);assert.equal(format.textStyle(p.data.selected,'body').fontSize,64);assert.ok(model.validJournal(p.data.doc));
 p.selectTextPart({currentTarget:{dataset:{part:'body'}}});assert.equal(p.data.textFormat.fontSizeMax,64);p.adjust({...action('fontSize'),detail:{value:100}});assert.equal(format.textStyle(p.data.selected,'body').fontSize,64);
});
test('bold, italic, underline and per-part colors reach both thumbnail lines and exported canvas',async()=>{
 global.wx={};const d=model.makeJournal([],'Formatting');d.paper='plain';const e=model.element('text',{title:'Title',text:'Body',font:'sans',w:600,h:400});d.elements=[e];format.applyTextStyle(e,{bold:false,textAlign:'right'},'title');format.applyTextStyle(e,{bold:true,italic:true,underline:true,color:'#9b4e35',textAlign:'center'},'body');
 const rows=journalThumbnail(d).elements[0].rows;assert.match(rows[0].style,/font-weight:400/);assert.match(rows[1].style,/text-decoration:underline/);assert.match(rows[1].style,/skewX/);assert.match(rows[1].style,/#9b4e35/);
 const calls=[],ctx={save(){},restore(){},translate(){},rotate(){},fillRect(){},transform(...v){calls.push(['italic',...v]);},fillText(text){calls.push(['fill',text,this.font,this.fillStyle,this.textAlign]);},strokeText(text){calls.push(['bold',text]);},measureText:()=>({width:60}),beginPath(){},moveTo(){},lineTo(){},stroke(){calls.push(['underline']);}};
 await renderJournal({getContext:()=>ctx},d);assert.deepEqual(calls.filter(c=>c[0]==='bold').map(c=>c[1]),['Body']);assert.equal(calls.filter(c=>c[0]==='italic').length,1);assert.equal(calls.filter(c=>c[0]==='underline').length,1);assert.equal(calls.find(c=>c[0]==='fill'&&c[1]==='Body')[3],'#9b4e35');
});
test('malformed persisted style values are rejected instead of producing invisible or NaN text',()=>{
 const d=model.makeJournal([],'Validation'),e=d.elements.find(e=>e.type==='text');for(const value of [{font:null},{fontSize:null},{bold:null},{fontSize:NaN},{fontSize:999},{textAlign:'justify'},{unexpected:true}]){e.titleStyle=value;assert.equal(model.validJournal(d),false,JSON.stringify(value));}e.titleStyle={bold:false,italic:true,underline:true};assert.equal(model.validJournal(d),true);
});
test('cover normalization scales independent heading/body sizes without mutating the authored journal',()=>{
 const d=model.makeJournal([],'Cover');d.width=450;d.height=600;d.elements=[model.element('text',{title:'Heading',text:'Body',fontSize:16,titleSize:24,w:350})];format.applyTextStyle(d.elements[0],{fontSize:18,underline:true},'body');const before=structuredClone(d);
 const cover=require('../.test-build/services/journal-cover.js').journalCoverDocument(d);assert.equal(format.textStyle(cover.elements[0],'title').fontSize,48);assert.equal(format.textStyle(cover.elements[0],'body').fontSize,36);assert.deepEqual(d,before);
});
test('bundled font registration deduplicates aliases, reads the packaged OpenType bytes and retries rejection',async()=>{
 const {fontRuntime}=require('./helpers/journal-font-runtime.cjs');let fail=true;
 const runtime=fontRuntime({failRegistration:()=>fail}),fonts=runtime.fonts;
 const a=fonts.loadJournalFont('serif'),b=fonts.loadJournalFont('fangsong');assert.equal(a,b);assert.equal(await a,false);assert.equal(fonts.journalFontReady('serif'),false);
 fail=false;assert.equal(await fonts.loadJournalFont('serif'),true);assert.equal(fonts.journalFontReady('fangsong'),true);
 const parts=require('../.test-build/services/journal-font-catalog.js').journalFontCatalog.serif.parts;assert.equal(runtime.packageCalls,parts);assert.equal(runtime.reads.length,parts);assert.equal(runtime.registrations.length,parts+2);
 assert.deepEqual(Array.from(runtime.registrations[0].scopes),['webview']);assert.match(runtime.registrations[0].source,/^url\("data:font\/otf;base64,T1RUTw/);
});
