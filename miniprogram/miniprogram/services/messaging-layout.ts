import {personalLayout} from './personal-layout';
import {beijingDate} from './observation-context';

/** Conversation panes follow the available window, never a guessed physical hinge. */
export function messagingLayout(width:number,height:number){
  width=Number.isFinite(width)?Math.max(0,width):390;height=Number.isFinite(height)?Math.max(0,height):650;const panes=personalLayout(width,height);
  return {...panes,personalRailWidth:panes.personalSplit?Math.round(width>=1000?width/3:width/2):width,inboxCompact:height<460&&!panes.personalSplit};
}

export function conversationTime(value:unknown,today=beijingDate()){
  if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))return '';
  const local=new Date(Date.parse(value)+8*3600000).toISOString(),day=local.slice(0,10),clock=local.slice(11,16);
  if(day===today)return clock;
  const yesterday=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  if(day===yesterday)return '昨天 '+clock;
  return day.slice(0,4)===today.slice(0,4)?day.slice(5)+' '+clock:day;
}

const labels:Record<string,string>={journal:'手帐',observation:'私人观察',location:'地图位置',post:'讨论帖'};
export function conversationPreview(item:{body?:string;sender?:string;card?:{kind:string;title?:string};hasDraft?:boolean;excerpt?:string},owner:string,senderName=''){
  if(item.hasDraft)return item.excerpt||'草稿';
  const text=item.card?'['+(labels[item.card.kind]||'分享')+'] '+(item.card.title||''):item.excerpt||item.body||'';
  return (item.sender&&item.sender===owner?'我：':senderName?senderName+'：':'')+text;
}
