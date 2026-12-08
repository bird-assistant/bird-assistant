// Existing visual language, real production templates/controllers and controlled display data.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {notesFixture} from './notes-workspace-0460-fixtures.mjs';
import {delivery085Fixture} from './delivery-0485-fixtures.mjs';
import {delivery086Fixture} from './delivery-0486-fixtures.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
export const delivery090Kinds=['notesTags','notesTagsLong','notesTagsSwipe','notesTagsTrash','encounterIncomingChoice','encounterIncomingText','encounterIncomingLong','encounterKeyboardRecovered','studioCancelledReturn'];
function incomingOptions(){const source=ts.createSourceFile('review.ts',readFileSync(new URL('../miniprogram/encounter/review/index.ts',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true);let options;function visit(n){if(ts.isMethodDeclaration(n)&&n.name.getText(source)==='acceptIncoming'){const find=c=>{if(ts.isCallExpression(c)&&c.expression.getText(source)==='showAppActionSheet')options=c.arguments[0];ts.forEachChild(c,find);};find(n);}ts.forEachChild(n,visit);}visit(source);if(!options)throw Error('Missing actual incoming-material choice');return Function('return ('+options.getText(source)+')')();}
export function delivery090Fixture(kind,defaults,module,width,height,profile,project,personal){
 if(kind.startsWith('notesTags')){const f=notesFixture(kind==='notesTagsSwipe'?'notesSwipe':kind==='notesTagsTrash'?'notesTrashList':'notesList',width,height,defaults,defaults('field/notes/index'));f.data.tags=kind==='notesTagsLong'?['很长的湖畔观察标签与英文_Waterside_Observation','鸟鸣','再去一次','未确认','迁徙记录','公园步道']:['湖边','鸟鸣','再去一次','未确认','迁徙记录'];f.data.tag='鸟鸣';return f;}
 if(kind==='studioCancelledReturn'){const f=delivery085Fixture('studioPrivate',defaults,module,width,height,profile,project,personal);Object.assign(f.data,{busy:false,notice:'已停止等待；原件、草稿与待核对的发送记录继续保留。'});return f;}
 const f=delivery086Fixture('encounterAgree',defaults,module,width,height,profile,project);
 if(kind==='encounterKeyboardRecovered'){f.data.keyboard=0;f.data.height=project('encounter/review/index',{...f.data},width,height,'resize').data.height;return f;}
 if(kind==='encounterIncomingText'){f.data.sources=[];f.data.active=null;f.data.title='只有文字，也是一份草稿';f.data.note='不能因为尚未加入照片就丢掉这段记录。';}
 if(kind==='encounterIncomingLong')f.data.title='沿着湖畔反复核对的旧草稿与观察说明'.repeat(4);
 const dialogs=module('services/app-dialogs');let dialog;const host=dialogs.bindAppDialogs(v=>{if(v)dialog=v;});host.show();void dialogs.showAppActionSheet(incomingOptions());host.hide();f.data.busy=true;f.overlay=project('components/field-overlay/index',{...defaults('components/field-overlay/index',true),visible:true,note:{enabled:false},dialog,dialogValue:''},width,height,'fitDialog',true).data;return f;
}
