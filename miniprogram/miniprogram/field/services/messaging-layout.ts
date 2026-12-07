import {personalLayout} from '../../services/personal-layout';
import {beijingDate} from '../../services/observation-context';
import {publicSharePreview} from '../../services/social-local';

/** Conversation panes follow the available window, never a guessed physical hinge. */
export function messagingLayout(width:number,height:number){
  width=Number.isFinite(width)?Math.max(0,width):390;height=Number.isFinite(height)?Math.max(0,height):650;const panes=personalLayout(width,height);
  return {...panes,personalRailWidth:panes.personalSplit?Math.round(width>=1000?width/3:width/2):width,inboxCompact:height<460&&!panes.personalSplit,conversationRowHeight:height<340?60:68};
}

/** Whole group rows while reserving usable direct-message space. */
export function inboxGroupLayout(available:number,count:number,rowHeight=68,compact=false){
  available=Math.max(0,Number.isFinite(available)?available:0);count=Math.max(0,Math.floor(count));
  if(compact){const rows=Math.max(1,Math.floor(available/rowHeight));return {rows,sectionHeight:available,viewportHeight:Math.min(available,rows*rowHeight)};}
  const heading=35,gap=8;let rows=available>=heading+2*rowHeight+gap+34+rowHeight?2:1;
  for(const choice of [4,3])if(available>=heading+choice*rowHeight+gap+34+2*rowHeight+36){rows=choice;break;}
  rows=Math.max(1,Math.min(rows,count||1));
  return {rows,sectionHeight:heading+rows*rowHeight,viewportHeight:rows*rowHeight};
}

/** Fixed native textarea height: one initial line, five maximum, fewer with short-window tools. */
export function composerTextHeight(lines:number,available:number,tools=false){
  const limit=available<380?(tools?1:3):5;
  return Math.max(1,Math.min(limit,Number.isFinite(lines)?Math.ceil(lines):1))*22;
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
  const text=item.card?'['+(labels[item.card.kind]||'分享')+'] '+(item.card.title||''):
    publicSharePreview(item.body||'')||publicSharePreview(item.excerpt||'')||item.excerpt||item.body||'';
  return (item.sender&&item.sender===owner?'我：':senderName?senderName+'：':'')+text;
}

/** Group times by a real five-minute gap; retain a separator for a day change. */
export function messageSeparator(current:string,previous?:string,today=beijingDate()){
  const now=Date.parse(current),before=previous?Date.parse(previous):NaN;
  if(!Number.isFinite(now))return '';
  const day=(t:number)=>new Date(t+8*3600000).toISOString().slice(0,10);
  return !Number.isFinite(before)||now-before>=5*60000||day(now)!==day(before)?conversationTime(current,today):'';
}
