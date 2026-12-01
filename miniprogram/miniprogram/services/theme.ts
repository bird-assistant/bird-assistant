export type ThemeChoice='system'|'light'|'dark';
type Theme='light'|'dark';
type Host={setData:(data:Record<string,unknown>)=>void};
const key='bird-assistant.theme.v1';
let choice:ThemeChoice='system',system:Theme='light',loaded=false,listening=false;
const hosts=new Map<Host,boolean>();
const darkTokens='--ui-surface:#182923;--ui-soft:#23382e;--ui-glass:rgba(24,41,35,.93);--ui-ink:#dce7df;--ui-muted:#a6b9ad;--ui-line:#354b3e;--ui-on-accent:#f4f8f0;--ui-warning:#e7bb9c;';
function systemTheme():Theme{
  try{return (wx.getAppBaseInfo?.().theme||wx.getSystemInfoSync?.().theme)==='dark'?'dark':'light';}catch{return system;}
}
function load(){
  if(loaded||typeof wx==='undefined')return;loaded=true;
  try{const saved=wx.getStorageSync(key);if(saved==='light'||saved==='dark'||saved==='system')choice=saved;}catch{}
  system=systemTheme();
}
export function themeData(){
  load();const theme=choice==='system'?system:choice;
  return {uiTheme:theme,themeChoice:choice,uiThemeClass:'ui-theme ui-'+theme,uiThemeStyle:theme==='dark'?darkTokens:'',uiPageStyle:(theme==='dark'?darkTokens:'')+'background:'+(theme==='dark'?'#101e19':'#fafbf5')+';color:'+(theme==='dark'?'#dce7df':'#253c34')+';'};
}
function nativeTheme(){
  const theme=themeData().uiTheme,color=theme==='dark'?'#14261e':'#fafbf5';
  // Custom navigation still needs the system status-bar foreground and overscroll surface.
  try{wx.setNavigationBarColor?.({frontColor:theme==='dark'?'#ffffff':'#000000',backgroundColor:color,fail:()=>{}});}catch{}
  try{wx.setBackgroundColor?.({backgroundColor:theme==='dark'?'#101e19':'#fafbf5',fail:()=>{}});}catch{}
  try{wx.setBackgroundTextStyle?.({textStyle:theme==='dark'?'light':'dark',fail:()=>{}});}catch{}
}
function publish(){const data=themeData();for(const host of hosts.keys())host.setData(data);nativeTheme();}
export function refreshTheme(){
  if(typeof wx==='undefined')return;
  load();const next=systemTheme();if(system!==next){system=next;if(choice==='system')publish();}
  if(!listening&&typeof wx.onThemeChange==='function'){
    try{wx.onThemeChange(event=>{system=event.theme;if(choice==='system')publish();});listening=true;}catch{}
  }
}
/** Pages and isolated components subscribe once and release themselves on unload/detach. */
export function bindTheme(host:Host,page=false){refreshTheme();hosts.set(host,page);host.setData(themeData());if(page)nativeTheme();}
export function unbindTheme(host:Host){hosts.delete(host);}
export function setThemeChoice(value:ThemeChoice){
  if(!['system','light','dark'].includes(value))return;
  // A failed save must leave the old preference and rendered appearance intact.
  wx.setStorageSync(key,value);choice=value;system=systemTheme();publish();
}
