const {test}=require('node:test');
const assert=require('node:assert/strict');
const {exportJournalPdf,jpegDimensions}=require('../.test-build/journal/pdf.js');
const m=require('../.test-build/services/journal-model.js'),book=require('../.test-build/services/journal-book.js');
const jpeg=require('./helpers/tiny-jpeg.cjs');
function env(){const files=new Map(),deleted=[];global.wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>({mkdirSync(){},writeFileSync:(p,d)=>files.set(p,Buffer.from(d)),appendFileSync:(p,d)=>files.set(p,Buffer.concat([files.get(p),Buffer.from(d)])),readFileSync:p=>Uint8Array.from(files.get(p)).buffer,unlinkSync:p=>{deleted.push(p);files.delete(p);}})};return {files,deleted};}
function document(){let d=m.makeJournal([],'Three pages');d=book.addJournalPage(d);return book.addJournalPage(d);}
test('PDF embeds each real JPEG once, writes exact object offsets and releases every captured page',async()=>{
 const e=env(),d=document(),before=structuredClone(d),released=[],captured=[];const path=await exportJournalPdf(d,async page=>{captured.push(page);const p='/tmp/page-'+captured.length+'.jpg';e.files.set(p,jpeg);return {path:p,release:()=>released.push(p)};});
 const pdf=e.files.get(path),text=pdf.toString('binary');assert.deepEqual(jpegDimensions(Uint8Array.from(jpeg)),{width:2,height:3});assert.equal(captured.length,3);assert.equal(released.length,3);assert.match(text,/\/Count 3/);assert.equal((text.match(/\/Subtype \/Image/g)||[]).length,3);assert.match(text,/\/MediaBox \[0 0 540 810\]/);
 const xref=Number(text.match(/startxref\n(\d+)/)[1]);assert.equal(text.slice(xref,xref+4),'xref');const lines=text.slice(xref).split('\n'),count=Number(lines[1].split(' ')[1]);assert.equal(count,12);for(let i=1;i<count;i++){const offset=Number(lines[2+i].slice(0,10));assert.ok(text.slice(offset).startsWith(i+' 0 obj\n'));}assert.deepEqual(d,before);
});
test('cancellation or a malformed later capture removes its incomplete PDF and releases only acquired images',async()=>{
 for(const invalid of [false,true]){const e=env(),released=[];let n=0,keep=true;await assert.rejects(exportJournalPdf(document(),async()=>{n++;const path='/tmp/'+n+'.jpg';e.files.set(path,invalid&&n===2?Buffer.from('bad'):jpeg);if(!invalid&&n===2)keep=false;return {path,release:()=>released.push(path)};},{current:()=>keep}),invalid?/无法读取/:/已暂停/);assert.equal(released.length,2);assert.equal([...e.files.keys()].some(p=>p.endsWith('.pdf')),false);assert.equal(e.deleted.length,1);}
});
test('invalid JPEG dimensions and unsupported component counts fail before an export is declared complete',()=>{for(const data of [Buffer.alloc(0),Buffer.from([255,216,255,192,0,3,8]),Buffer.from('not jpeg')])assert.throws(()=>jpegDimensions(data));});
