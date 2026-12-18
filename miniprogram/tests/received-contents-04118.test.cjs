const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,host,tap}=require('./helpers/received-books.cjs');

function reader() {
  environment();
  let size={windowWidth:844,windowHeight:390,screenHeight:390,statusBarHeight:0,safeArea:{bottom:369}};
  wx.getWindowInfo=()=>size;
  wx.getMenuButtonBoundingClientRect=()=>({left:size.windowWidth-96,top:6,bottom:38});
  const page=host('journal/received');
  page._pages=Array.from({length:25},(_,i)=>({id:'page-'+i,elements:[{type:'text',text:'湖边 '+i}]}));
  page._document={version:2,coverPageId:'page-0'};
  page.setData({view:'read',current:13,pages:25,bookmarkIds:['page-3','page-21']});
  page.openContents();
  return {page,resize:()=>{size={...size,windowWidth:390,windowHeight:844,screenHeight:844,safeArea:{bottom:810}};page.resize();}};
}

test('short contents can leave the current group and return to the bookmarked page across resize',()=>{
  const {page:p,resize}=reader();
  assert.ok(p.data.contentsTiny);
  assert.equal(p.data.contentsPage,2);
  assert.equal(p.data.contentsTarget,'received-page-13');
  p.contentsTurn(tap('delta',1));
  assert.equal(p.data.contentsTarget,'received-page-16');
  p.contentsTurn(tap('delta',1));
  assert.equal(p.data.contentsTarget,'received-page-24');
  assert.equal(p.data.contentsMore,false);
  p.contentsTurn(tap('delta',1));
  assert.equal(p.data.contentsPage,4);
  p.contentsTurn(tap('delta',-1));
  assert.equal(p.data.contentsPage,3);
  p.contentsFilter(tap('kind','marked'));
  assert.deepEqual(p.data.contentsRows.map(r=>r.index),[3,21]);
  assert.equal(p.data.contentsTarget,'received-page-3');
  resize();
  assert.equal(p.data.contentsCompact,false);
  assert.equal(p.data.contentsMarked,true);
  assert.equal(p.data.contentsTotal,2);
});

test('closing a search rejects late keyboard events and empty searches clear scroll targets',()=>{
  const {page:p}=reader();
  p.contentsKeyboard({detail:{height:180}});
  p.contentsInput({detail:{value:'没有这个短语'}});
  p.contentsSearch();
  assert.equal(p.data.contentsKeyboard,0);
  assert.equal(p.data.contentsTarget,'');
  p.closeContents();
  p.contentsKeyboard({detail:{height:200}});
  assert.equal(p.data.contentsKeyboard,0);
  p.openContents();
  assert.equal(p.data.contentsTarget,'received-page-13');
});
