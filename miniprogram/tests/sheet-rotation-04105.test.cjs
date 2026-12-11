const {test}=require('node:test'),assert=require('node:assert/strict');
const sheets=require('../.test-build/services/adaptive-sheets.js');
for(const order of ['overlay','resize-before-keyboard','keyboard-before-resize'])test('open assistant rotation keeps a full control above an '+order+' keyboard',t=>{
 let window={windowHeight:814,screenHeight:844,screenTop:30,statusBarHeight:24},listener;
 global.wx={getWindowInfo:()=>window,nextTick:f=>f(),onKeyboardHeightChange:f=>listener=f,offKeyboardHeightChange(){},createSelectorQuery(){const q={in:()=>q,selectAll:()=>q,fields:()=>q,exec(done){done([[{height:1600,dataset:{sheetId:'journal0'}}],[{height:110,dataset:{sheetId:'journal0'}}]]);}};return q;}};
 const p={data:{sheetHeights:{}},setData(v,done){Object.assign(this.data,v);done?.();}};sheets.installAdaptiveSheets(p);t.after(()=>sheets.stopAdaptiveSheets(p));listener({height:280});
 window={windowHeight:327,screenHeight:357,screenTop:30,statusBarHeight:20};
 if(order==='resize-before-keyboard'){window.windowHeight=203;sheets.fitAdaptiveSheets(p);listener({height:124});}
 else{listener({height:124});if(order==='keyboard-before-resize'){window.windowHeight=203;sheets.fitAdaptiveSheets(p);}}
 const body=p.data.sheetHeights.journal0;assert.ok(body>=44);assert.ok(body+110+20+8<=203,'rotated sheet exceeds the visible region above the keyboard');
 window={windowHeight:814,screenHeight:844,screenTop:30,statusBarHeight:24};listener({height:280});assert.ok(p.data.sheetHeights.journal0>300,'portrait space must recover without dismissing the sheet');
});
