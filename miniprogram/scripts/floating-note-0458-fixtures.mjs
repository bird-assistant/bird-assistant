// Actual source layouts with explicit preference/geometry fixtures; never native gesture evidence.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const floatingKinds=['notesOff','notesSquare','notesLeft','notesRight','notesOpen','notesOn','notesSaveError','forumDot'];
export function floatingFixture(kind,width,height,defaults,theme){
 const {workspaceLayout}=require('../.test-build/field/services/workspace-layout.js'),{floatingNotePlacement,noteBounds}=require('../.test-build/services/floating-note.js');
 const top=68,view={width,height,top,bottom:90},b=noteBounds(view,false),note={enabled:kind!=='notesOff'&&kind!=='forumDot',preferenceError:'',docked:kind==='notesLeft'||kind==='notesRight'||kind==='notesOn',placement:{x:.68,y:.53},body:'湖边的两只水鸟，嘴与羽色不太一样。\n先记下来，回去再仔细核对。',expanded:kind==='notesOpen'||kind==='notesSaveError',side:kind==='notesLeft'?'left':'right',ratio:.47,dirty:false,error:kind==='notesSaveError'?'本机空间不足，当前文字仍保留。':'',saved:'已保存在随手记'};
 const p=floatingNotePlacement(view,note),overlay={birdSource:"/assets/companion/warbler.png",birdMotion:false,...theme,visible:true,keyboardOpen:false,dialog:null,note,x:p.x,y:p.y,noteWidth:p.width,noteHeight:p.height,railTop:b.minY,railHeight:b.maxY-b.minY+b.height,railWidth:width,compactX:p.x,compactY:p.y-b.minY,compactDocked:note.docked,dragging:false};
 if(kind==='forumDot')return {path:'pages/community/index',tab:true,overlay,data:{...defaults('pages/community/index'),...theme,headerHeight:top,messageAttention:true,draftCount:2,posts:[],filtered:[],loading:false,error:'',tab:0}};
 return {path:'field/notes/index',tab:false,overlay,data:{...defaults('field/notes/index'),...theme,...workspaceLayout(width,height,top),workspaceTop:top,headerHeight:top,floatingEnabled:note.enabled,floatingError:'',count:0,rows:[],tags:[],trashCount:0}};
}
