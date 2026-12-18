export type ThemeChoice='system'|'light'|'dark';
type Theme='light'|'dark';
type Host={setData:(data:Record<string,unknown>)=>void;onAppThemeChange?:()=>void};
const key='bird-assistant.theme.v1';
let choice:ThemeChoice='system',system:Theme='light',loaded=false,listening=false;
const hosts=new Map<Host,boolean>();
// Surface, control and selected colors have separate jobs. Sharing one surface
// for all three makes a selected segment disappear even when its text is readable.
const lightTokens='--ui-sheet-header:#fffef9;--ui-sheet-body:#edf3e8;--ui-sheet-line:#cadac4;--ui-scrim:rgba(26,48,36,.42);--ui-danger:#a34e42;--ui-danger-soft:#faeeea;--ui-danger-line:#d7a99e;--ui-danger-strong:#a94e45;--ui-muted:#5c7163;--ui-wash:linear-gradient(145deg,#f7f8ed,#e9f1e8 65%,#f9faf5);--ui-frost:rgba(255,255,251,.86);--ui-frost-line:rgba(255,255,255,.88);--ui-depth:0 8px 26px rgba(37,60,52,.07);--ui-tint:rgba(40,91,73,.07);';
const darkTokens='--ui-cross-filter:brightness(0) saturate(100%) invert(84%) sepia(18%) saturate(970%) hue-rotate(307deg);--ui-sheet-header:#324d40;--ui-sheet-body:#21382d;--ui-sheet-line:#6e917a;--ui-scrim:rgba(2,10,6,.70);--ui-danger:#f2b0a0;--ui-danger-soft:#492d28;--ui-danger-line:#a76a5e;--ui-danger-strong:#a94e45;--ui-art-filter:brightness(0) invert(.9);--ui-art-accent-filter:none;--ui-background:#101e19;--ui-surface:#182923;--ui-raised:#20362b;--ui-soft:#23382e;--ui-glass:rgba(24,41,35,.96);--ui-ink:#e6eee4;--ui-muted:#b2c5b7;--ui-line:#45614e;--ui-control:#2b4636;--ui-control-border:#70977e;--ui-track:#102219;--ui-selection:#43735a;--ui-rail-shadow:inset 0 0 0 1.5px #9fd7ae;--ui-accent:#b1d8b3;--ui-accent-ink:#132f23;--ui-on-accent:#f4f8f0;--ui-warning:#e7bb9c;--ui-wash:linear-gradient(145deg,#233c30,#14271f 68%,#182923);--ui-frost:rgba(35,56,46,.9);--ui-frost-line:rgba(177,216,179,.16);--ui-depth:0 8px 26px rgba(0,0,0,.18);--ui-tint:rgba(177,216,179,.1);';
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
  return {uiTheme:theme,themeChoice:choice,uiThemeClass:'ui-theme ui-'+theme,uiThemeStyle:theme==='dark'?darkTokens:lightTokens,uiPageStyle:(theme==='dark'?darkTokens:lightTokens)+'background:'+(theme==='dark'?'#101e19':'#fafbf5')+';color:'+(theme==='dark'?'#dce7df':'#253c34')+';'};
}
function nativeTheme(){
  const theme=themeData().uiTheme,color=theme==='dark'?'#14261e':'#fafbf5';
  // Custom navigation still needs the system status-bar foreground and overscroll surface.
  try{wx.setNavigationBarColor?.({frontColor:theme==='dark'?'#ffffff':'#000000',backgroundColor:color,animation:{duration:650,timingFunc:'easeInOut'},fail:()=>{}});}catch{}
  try{wx.setBackgroundColor?.({backgroundColor:theme==='dark'?'#101e19':'#fafbf5',fail:()=>{}});}catch{}
  try{wx.setBackgroundTextStyle?.({textStyle:theme==='dark'?'light':'dark',fail:()=>{}});}catch{}
}
function publish(){const data=themeData();for(const host of hosts.keys()){host.setData(data);host.onAppThemeChange?.();}nativeTheme();}
export function refreshTheme(){
  if(typeof wx==='undefined')return;
  load();const next=systemTheme();if(system!==next){system=next;if(choice==='system')publish();}
  if(!listening&&typeof wx.onThemeChange==='function'){
    try{wx.onThemeChange(event=>{if(system===event.theme)return;system=event.theme;if(choice==='system')publish();});listening=true;}catch{}
  }
}
/** Pages and isolated components subscribe once and release themselves on unload/detach. */
export function bindTheme(host:Host,page=false){refreshTheme();hosts.set(host,page);host.setData(themeData());host.onAppThemeChange?.();if(page)nativeTheme();}
export function unbindTheme(host:Host){hosts.delete(host);}
export function setThemeChoice(value:ThemeChoice){
  if(!['system','light','dark'].includes(value))return;
  // A failed save must leave the old preference and rendered appearance intact.
  load();
  const before=choice==='system'?system:choice,previous=choice;
  if(previous!==value)wx.setStorageSync(key,value);
  choice=value;system=systemTheme();
  if(before!==(choice==='system'?system:choice)){publish();return;}
  // Changing the preference alone should not repaint every avatar and native surface.
  if(previous!==choice)hosts.forEach((page,host)=>{if(page)host.setData({themeChoice:choice});});
}
