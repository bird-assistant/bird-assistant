const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const servicePath=require.resolve('../.test-build/services/floating-note.js');
let current,host,definition;
function setup(entries=[]){
 const storage=new Map(entries),calls={reads:0,writes:0,windows:0,patches:[]};
 global.wx={getStorageSync(k){calls.reads++;return storage.get(k);},setStorageSync(k,v){calls.writes++;storage.set(k,structuredClone(v));},getWindowInfo(){calls.windows++;return {windowWidth:390,windowHeight:844,screenHeight:844,statusBarHeight:24,safeArea:{bottom:844}};},getMenuButtonBoundingClientRect:()=>({top:28,bottom:60,height:32,left:285,right:382,width:97}),nextTick:fn=>fn()};
 delete require.cache[servicePath];current=require(servicePath);return {storage,calls,notes:current};
}
function overlay(calls){
 global.Component=v=>definition=v;const file=require.resolve('../.test-build/components/field-overlay/index.js');delete require.cache[file];require(file);
 host={data:structuredClone(definition.data),setData(patch){calls.patches.push(structuredClone(patch));Object.assign(this.data,patch);}};
 for(const[k,v]of Object.entries(definition.methods))host[k]=v.bind(host);definition.lifetimes.attached.call(host);return host;
}
const touch=(x,y,end=false)=>({touches:end?[]:[{clientX:x,clientY:y}],changedTouches:end?[{clientX:x,clientY:y}]:[]});
afterEach(()=>{if(host){definition.lifetimes.detached.call(host);host=null;}current?.flushFloatingNote();});
test('legacy position storage never opts a user into the floating note',()=>{
 const {notes,storage}=setup([['bird-assistant.companion-position.v1',{side:'left',ratio:.3}]]);
 assert.equal(notes.floatingNoteState().enabled,false);assert.equal(notes.floatingNoteState().side,'left');
 assert.equal(notes.setFloatingNoteEnabled(true),true);assert.equal(storage.get('bird-assistant.companion-enabled.v1'),true);
 delete require.cache[servicePath];current=require(servicePath);assert.equal(current.floatingNoteState().enabled,true);
 assert.equal(current.setFloatingNoteEnabled(false),true);assert.equal(current.floatingNoteState().enabled,false);
});
test('a failed preference write preserves the current switch and reports it',()=>{
 const {notes}=setup();wx.setStorageSync=()=>{throw Error('quota');};assert.equal(notes.setFloatingNoteEnabled(true),false);assert.equal(notes.floatingNoteState().enabled,false);assert.match(notes.floatingNoteState().preferenceError,/设置未保存/);
});
test('switching off cannot hide unsaved text after a storage failure',()=>{
 const {notes}=setup();notes.setFloatingNoteEnabled(true);notes.expandFloatingNote(true);notes.editFloatingNote('刚看见的鸟，不能丢。');wx.setStorageSync=()=>{throw Error('quota');};
 assert.equal(notes.setFloatingNoteEnabled(false),false);const state=notes.floatingNoteState();assert.equal(state.enabled,true);assert.equal(state.expanded,true);assert.equal(state.body,'刚看见的鸟，不能丢。');assert.match(state.preferenceError,/尚未保存/);
});
test('free placement survives reopening and resizing; collapsing preserves its centre',()=>{
 const {notes}=setup();const view={width:390,height:844,top:88,bottom:90};notes.setFloatingNoteEnabled(true);notes.moveFloatingNote(.5,.48);
 const compact=notes.floatingNotePlacement(view);assert.equal(compact.width,compact.height);assert.equal(compact.width,58);assert.equal(notes.floatingNoteState().docked,false);
 notes.expandFloatingNote(true);const expanded=notes.floatingNotePlacement(view);notes.expandFloatingNote(false);assert.deepEqual(notes.floatingNotePlacement(view),compact);assert.equal(expanded.x+expanded.width/2,195);
 delete require.cache[servicePath];current=require(servicePath);assert.equal(current.floatingNoteState().docked,false);assert.deepEqual(current.floatingNotePlacement(view),compact);
 const wide=current.floatingNotePlacement({...view,width:900});assert.equal(wide.x+29,450);
});
test('only the edge zone docks, including fast horizontal movement through the interior',()=>{
 const {notes}=setup(),view={width:390,height:844,top:88,bottom:90};
 assert.equal(notes.dockNote(view,{x:35,y:200},{x:160,y:205},120),'');assert.equal(notes.dockNote(view,{x:200,y:200},{x:80,y:205},120),'');
 assert.equal(notes.dockNote(view,{x:200,y:200},{x:19,y:205},500),'left');assert.equal(notes.dockNote(view,{x:30,y:200},{x:313,y:205},500),'right');
 assert.equal(notes.dockNote(view,{x:30,y:200},{x:311,y:205},500),'');
});
test('a tap with small finger jitter opens the note and a new tap works immediately after a drag',()=>{
 const {notes,calls}=setup();notes.setFloatingNoteEnabled(true);const p=overlay(calls),x=p.data.x+24,y=p.data.y+25;
 p.dragStart(touch(x,y));p.compactMove({detail:{x:p.data.x-2,y:p.data.compactY+2,source:'touch'}});p.dragEnd(touch(x-2,y+2,true));p.expand();assert.equal(notes.floatingNoteState().expanded,true);
 p.collapse();p.dragStart(touch(p.data.x+25,p.data.y+25));const start={x:p.data.x+25,y:p.data.y+25};p.dragEnd(touch(start.x-120,start.y+40,true));p.expand();assert.equal(notes.floatingNoteState().expanded,false);
 p.dragStart(touch(p.data.x+25,p.data.y+25));p.dragEnd(touch(p.data.x+25,p.data.y+25,true));p.expand();assert.equal(notes.floatingNoteState().expanded,true);
});
test('120 native drag frames use one visual-state patch, no layout reads and no storage writes',()=>{
 const {notes,calls}=setup();notes.setFloatingNoteEnabled(true);notes.moveFloatingNote(.45,.45);const p=overlay(calls),start={x:p.data.x+25,y:p.data.y+25},origin={x:p.data.x,y:p.data.compactY};p.dragStart(touch(start.x,start.y));
 calls.patches.length=0;calls.windows=0;calls.writes=0;
 for(let i=1;i<=120;i++)p.compactMove({detail:{x:origin.x+i*.4,y:origin.y+i*.3,source:'touch'}});
 assert.equal(calls.patches.length,1);assert.equal(calls.windows,0);assert.equal(calls.writes,0);assert.equal(p.data.compactDocked,false);
 p.dragEnd(touch(start.x+48,start.y+36,true));assert.equal(notes.floatingNoteState().docked,false);assert.equal(calls.writes,1);assert.equal(calls.windows,0);assert.equal(p.data.noteWidth,58);
});
test('native property-change echoes do not turn a tap into a drag',()=>{
 const {notes,calls}=setup();notes.setFloatingNoteEnabled(true);const p=overlay(calls),x=p.data.x+25,y=p.data.y+25;p.dragStart(touch(x,y));p.compactMove({detail:{x:0,y:0,source:''}});p.dragEnd(touch(x,y,true));p.expand();assert.equal(notes.floatingNoteState().expanded,true);
});
test('expanded dragging coalesces updates and leaving cancels the pending frame',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {notes,calls}=setup();notes.setFloatingNoteEnabled(true);notes.expandFloatingNote(true);const p=overlay(calls),x=p.data.x+20,y=p.data.y+15;p.dragStart(touch(x,y));calls.patches.length=0;calls.windows=0;
 for(let i=1;i<=60;i++)p.dragMove(touch(x-i,y+i));assert.equal(calls.patches.length,0);assert.equal(calls.windows,0);t.mock.timers.tick(16);assert.equal(calls.patches.length,1);
 p.dragMove(touch(x-80,y+70));definition.pageLifetimes.hide.call(p);const hidden=calls.patches.length;t.mock.timers.tick(100);assert.equal(calls.patches.length,hidden);assert.equal(p.data.visible,false);
});
