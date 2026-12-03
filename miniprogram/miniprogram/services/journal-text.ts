import type {JournalElement} from './journal-model';

export type TextPart='title'|'body';
export type TextTarget=TextPart|'both';
export interface JournalTextStyle {
  font?:string;fontSize?:number;color?:string;bold?:boolean;italic?:boolean;underline?:boolean;
  textAlign?:'left'|'center'|'right';
}
export type ResolvedTextStyle=Required<JournalTextStyle>;
export function textStyle(e:JournalElement,part:TextPart):ResolvedTextStyle {
  return {font:e.font,fontSize:part==='title'?(e.titleSize||Math.round(e.fontSize*1.3)):e.fontSize,
    color:e.color,bold:part==='title'?true:!!e.bold,italic:!!e.italic,underline:!!e.underline,
    textAlign:e.textAlign||'left',...(part==='title'?e.titleStyle:e.bodyStyle)};
}
export function textTarget(e:JournalElement,part:TextPart):TextTarget{return e.textStyleLinked===false?part:'both';}
/** Freeze the untouched part before changing shared legacy fields. Old documents keep their appearance. */
export function applyTextStyle(e:JournalElement,patch:JournalTextStyle,target:TextTarget){
  const title=textStyle(e,'title'),body=textStyle(e,'body');
  if(target!=='body')Object.assign(title,patch);
  if(target!=='title')Object.assign(body,patch);
  e.titleStyle=title;e.bodyStyle=body;
  Object.assign(e,{font:body.font,fontSize:body.fontSize,color:body.color,bold:body.bold,
    italic:body.italic,underline:body.underline,textAlign:body.textAlign,titleSize:title.fontSize});
}
/** A linked size change preserves the existing heading/body hierarchy. */
export function resizeTextStyle(e:JournalElement,size:number,target:TextTarget){
  const title=textStyle(e,'title'),body=textStyle(e,'body');
  if(target==='both'){
    const ratio=title.fontSize/body.fontSize;applyTextStyle(e,{fontSize:size},'body');
    applyTextStyle(e,{fontSize:Math.max(12,Math.min(128,Math.round(size*ratio)))},'title');
  }else applyTextStyle(e,{fontSize:size},target);
}
export function textStyleView(e:JournalElement|undefined,part:TextPart){
  const fallback={font:'sans',fontSize:24,fontSizeMax:64,color:'#285b49',bold:false,italic:false,underline:false,textAlign:'left' as const};
  if(!e||e.type!=='text')return {...fallback,linked:true,mixed:{bold:false,italic:false,underline:false}};
  const title=textStyle(e,'title'),body=textStyle(e,'body'),linked=e.textStyleLinked!==false,current=linked?body:part==='title'?title:body;
  return {...current,fontSizeMax:!linked&&part==='title'?128:64,font:current.font==='fangsong'?'serif':current.font,linked,mixed:{bold:linked&&title.bold!==body.bold,italic:linked&&title.italic!==body.italic,underline:linked&&title.underline!==body.underline}};
}
export function validTextStyle(v:unknown):v is JournalTextStyle {
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  const s=v as Record<string,unknown>;
  return Object.keys(s).every(k=>['font','fontSize','color','bold','italic','underline','textAlign'].includes(k))&&
    (s.font===undefined||typeof s.font==='string'&&['serif','sans','hand','brush','running','cursive','fangsong','mono'].includes(s.font))&&
    (s.fontSize===undefined||typeof s.fontSize==='number'&&Number.isFinite(s.fontSize)&&s.fontSize>=12&&s.fontSize<=128)&&
    (s.color===undefined||typeof s.color==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s.color))&&
    ['bold','italic','underline'].every(k=>s[k]===undefined||typeof s[k]==='boolean')&&
    (s.textAlign===undefined||['left','center','right'].includes(String(s.textAlign)));
}
