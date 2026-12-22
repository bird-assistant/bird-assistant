import {JournalPlayback,validJournalPlayback} from './journal-playback';
import {JournalClip,validJournalClip,mediaElement} from './journal-media-model';
import {JournalStroke,validJournalInk} from './journal-ink';
import {applyTextStyle,textStyle,validTextStyle,JournalTextStyle} from './journal-text';
import {mergeJournalRecoveries} from './journal-recovery';
import {readProtectedData} from './protected-local-data';
import { clamp } from './map-model';
import { round2, floor2 } from './numbers';
import {JournalPhotoMetadata,validJournalPhotoMetadata} from './journal-metadata';
import {journalDecorations} from './journal-appearance';
import {JournalBackground,validJournalBackground} from './journal-background';
import {JournalPage,JOURNAL_READ_PAGE_LIMIT,journalPages,journalPageDocument,syncJournalPages} from './journal-book';
export interface JournalElement { media?:JournalClip;id:string;type:string;x:number;y:number;w:number;h:number;rotation:number;color:string;title:string;text:string;fontSize:number;font:string;src:string;photoNumber:number;opacity?:number;photoDimensionsKnown?:boolean;photoMetadata?:JournalPhotoMetadata;borderWidth?:number;borderColor?:string;cornerRadius?:number;photoShadow?:'none'|'soft'|'lift';textAlign?:'left'|'center'|'right';bold?:boolean;italic?:boolean;underline?:boolean;titleStyle?:JournalTextStyle;bodyStyle?:JournalTextStyle;textStyleLinked?:boolean;photoFit?:'cover'|'stretch';ornamentRatioLocked?:boolean;ornamentOriginalRatio?:number;ratioLock?:'current'|'original'|'free';lockedRatio?:number;photoId?:string;titleSize?:number;maxLines?:number;flowPosition?:'before-photos'|'after-photos'|'left-of-photos'|'right-of-photos';zoom:number;cropX:number;cropY:number;persisted:boolean;iw:number;ih:number; }
export interface JournalDocument { playback?:JournalPlayback;version:1|2;id:string;title:string;ratio:string;style:string;width:number;height:number;background:string;variant:number;elements:JournalElement[];strokes?:JournalStroke[];backgroundImage?:JournalBackground;createdAt?:string;updatedAt:string;headingId?:string;period?:string;paper?:string;editHistory?:JournalEditHistory;pages?:JournalPage[];activePageId?:string;coverPageId?:string; }
export interface JournalAsset {unavailable?:boolean;id:string;src:string;label:string;notes:string;sample:boolean;selected:boolean;persisted?:boolean;source?:string;date?:string;width?:number;height?:number;photoMetadata?:JournalPhotoMetadata;}
export interface Snapshot { document:JournalDocument;selected:string; }
export interface JournalEditHistory {version:1;past:Snapshot[];future:Snapshot[];selected:string;}
export const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
export const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
export function element(type:string,values:Partial<JournalElement>={}):JournalElement {return {id:uid(),type,x:80,y:260,w:300,h:200,rotation:0,color:'#285b49',title:'',text:'',fontSize:24,font:'serif',src:'',photoNumber:0,zoom:1,cropX:50,cropY:50,persisted:false,iw:600,ih:450,...values};}
export function textLines(value:string,width:number,size:number) {
  const rows:string[]=[],units=(c:string)=>/[\u2e80-\uffff]/.test(c)?size:size*.56;
  for(const paragraph of String(value).split('\n')){
    let line:string[]=[],used=0;
    for(const c of paragraph){
      if(line.length&&used+units(c)>width){
        // Keep Chinese closing punctuation with its preceding word. Move two
        // characters where possible so a centered last line has a readable tail.
        let move=0,carry=0;
        if(/[。！？，、：；）》」』】”’…]/.test(c)){
          while(move<2&&line.length>move+1&&carry+units(line[line.length-1-move])+units(c)<=width)
            carry+=units(line[line.length-1-move++]);
        }
        rows.push(line.splice(0,line.length-move).join(''));used=carry;
      }
      line.push(c);used+=units(c);
    }
    rows.push(line.join(''));
  }
  return rows;
}
export function textLayout(e:JournalElement,d:JournalDocument) {
  const rows:Array<{text:string;size:number;bold:boolean;italic:boolean;underline:boolean;font:string;color:string;textAlign:'left'|'center'|'right';y:number}>=[];let y=0;
  for(const part of ['title','body'] as const){
    const value=part==='title'?e.title:e.text,style=textStyle(e,part);if(!value)continue;
    if(rows.length)y+=textStyle(e,'body').fontSize*.25;
    for(const text of textLines(value,e.w,style.fontSize)){rows.push({text,size:style.fontSize,bold:style.bold,italic:style.italic,underline:style.underline,font:style.font,color:style.color,textAlign:style.textAlign,y});y+=style.fontSize*1.4;}
  }
  const h=Math.max(textStyle(e,'body').fontSize*1.4,y),available=Math.max(1,d.height-e.y),visible=rows.filter(r=>r.y+r.size*1.4<=available).slice(0,e.maxLines||rows.length);
  const overflow=visible.length<rows.length;
  if(overflow&&visible.length){const r=visible[visible.length-1];r.text=r.text.replace(/.$/u,'')+'…';}
  return {rows:visible,height:Math.min(h,available,e.maxLines&&visible.length?visible[visible.length-1].y+visible[visible.length-1].size*1.4:Infinity),overflow};
}

export function fit(d:JournalDocument) {
  for(const e of d.elements){
    for(const key of ['x','y','w','h','rotation','fontSize','titleSize','zoom','cropX','cropY'] as const){
      const value=e[key];if(typeof value==='number')e[key]=round2(value);
    }
    e.fontSize=Math.round(clamp(e.fontSize,12,64));if(e.titleSize)e.titleSize=Math.max(1,Math.round(e.titleSize));
    e.x=clamp(e.x,0,Math.max(0,d.width-50));
    e.y=clamp(e.y,0,Math.max(0,d.height-1));
    e.w=round2(clamp(e.w,Math.min(e.ornamentRatioLocked?1:50,d.width-e.x),floor2(d.width-e.x)));
    if(e.type==='text')e.h=round2(textLayout(e,d).height);
  }
  return d;
}
export function elementLabel(e:JournalElement,d:JournalDocument) {
  const col=clamp(Math.floor((e.x+e.w/2)/d.width*3),0,2),row=clamp(Math.floor((e.y+e.h/2)/d.height*3),0,2);
  if(mediaElement(e.type))return (e.type==='video'?'视频':'音频')+' · '+(e.media?.title||'未命名片段');
  if(e.type==='photo')return '照片 '+e.photoNumber+'（'+[['左上','上中','右上'],['左中','正中','右中'],['左下','下中','右下']][row][col]+'）';
  if(e.type==='text'){const t=e.title||e.text||'空文本框';return Array.from(t).slice(0,18).join('')+(Array.from(t).length>18?'…':'');}
  return journalDecorations.find(item=>item.id===e.type)?.name||'装饰';
}
export function makeJournal(assets:JournalAsset[],title:string,ratio='3:4',style='nature',variant=1,includeNotes=false):JournalDocument {
  const width=900,height=ratio==='1:1'?900:ratio==='4:3'?675:1200;
  const createdAt=new Date().toISOString();
  const d:JournalDocument={version:1,id:uid(),title:title||'未命名手帐',ratio,style,width,height,background:style==='minimal'?'#fffef9':style==='magazine'?'#eee8da':'#f5efdf',variant,paper:style==='minimal'?'plain':style==='nature'?'botanical':'fiber',elements:[],createdAt,updatedAt:createdAt};
  d.elements.push(element('text',{x:72,y:height*.055,w:756,fontSize:19,font:'sans',text:'',color:'#7a876c'}),element('text',{x:72,y:height*.105,w:756,fontSize:23,titleSize:46,font:style==='nature'?'brush':'serif',maxLines:3,title:d.title,text:'把每一次发现，留在纸上。'}));
  d.headingId=d.elements[1].id;
  if(style==='magazine'){
    Object.assign(d.elements[0],{text:'PHOTO JOURNAL  /  羽迹',color:'#865537'});
    Object.assign(d.elements[1],{text:'',color:'#613e2e',font:'serif',titleSize:48});
  }else if(style==='minimal'){
    Object.assign(d.elements[0],{text:'SPECIES  /  羽迹',textAlign:'center',font:'sans',color:'#52665c'});
    Object.assign(d.elements[1],{text:'',textAlign:'center',font:'sans',titleSize:38,color:'#1e392f'});
  }
  assets.forEach((a,i)=>{
    const photo=element('photo',{src:a.src,...(a.photoMetadata?{photoMetadata:copy(a.photoMetadata)}:{}),persisted:!!a.persisted||a.sample,photoNumber:i+1,photoDimensionsKnown:!!(a.width&&a.height),iw:a.width||600,ih:a.height||450,ratioLock:'current',rotation:style==='nature'?(i%2?3:-3):0});d.elements.push(photo);
    d.elements.push(element('text',{photoId:photo.id,maxLines:2,text:a.label+(includeNotes&&a.notes?'\n'+a.notes:''),fontSize:style==='minimal'?21:24,font:style==='minimal'?'sans':style==='magazine'?'serif':'hand',textAlign:style==='minimal'?'center':'left',color:style==='magazine'?'#66452f':'#52654e'}));
  });
  if(style==='nature'){const art=journalDecorations.find(item=>item.id==='leaf')!,ratio=art.width/art.height;d.elements.push(element('leaf',{x:745,y:height*.04,w:75*ratio,h:75,color:'#839771',rotation:12,ornamentOriginalRatio:ratio,ornamentRatioLocked:true}));}
  if(style==='magazine'){const art=journalDecorations.find(item=>item.id==='tape')!,ratio=art.width/art.height;d.elements.push(element('tape',{x:630,y:height*.058,w:164,h:164/ratio,color:'#b7be90',rotation:6,ornamentOriginalRatio:ratio,ornamentRatioLocked:true}));}
  return reflowJournalPhotos(d);
}

export function fullTextHeight(e:JournalElement,d:JournalDocument){return textLayout({...e,y:0},{...d,height:100000}).height;}

/** Reflow the photo region for both page ratio and photo count; keep content and crop edits. */
export function reflowJournalPhotos(d:JournalDocument) {
  if(d.elements.some(e=>e.type==='text'&&(e.flowPosition==='left-of-photos'||e.flowPosition==='right-of-photos')))return reflowSideStory(d);
  const photos=d.elements.filter(e=>e.type==='photo'),n=photos.length;
  const headers=d.elements.filter(e=>e.type==='text'&&!e.photoId&&!e.flowPosition).slice(0,2);
  let top=Math.max(d.height*.26,...headers.map(e=>e.y+fullTextHeight(e,d)+36));
  const before=d.elements.filter(e=>e.type==='text'&&e.flowPosition==='before-photos'),after=d.elements.filter(e=>e.type==='text'&&e.flowPosition==='after-photos');
  for(const box of [...before,...after]){box.x=72;box.w=d.width-144;}
  for(const box of before){box.y=top;top+=fullTextHeight(box,d)+20;}
  const reserve=after.reduce((height,box)=>height+fullTextHeight(box,d)+16,0);
  const bottom=d.height-48-reserve-(after.length?16:0);let textY=bottom+16;
  for(const box of after){box.y=textY;textY+=fullTextHeight(box,d)+16;}
  const captionHeight=(photo:JournalElement,width:number)=>Math.max(0,...d.elements.filter(e=>e.photoId===photo.id).map(e=>fullTextHeight({...e,w:width},d)))+18;
  // Reflow on explicit layout or ratio changes.
  if(d.variant===1 && n>0 && n<=6 && !before.length && !after.length && (d.style==='magazine'||d.style==='minimal')){
    const story=d.style==='magazine',portrait=d.height>d.width,landscape=d.height<d.width;
    const margin=story?56:100,space=d.width-2*margin,gap=story?24:36;
    // Share a row on short pages to avoid cropping tall photos.
    if(story&&n===2&&photos.every(p=>p.photoDimensionsKnown)&&(!portrait||photos.some(p=>p.iw<p.ih))){
      const a=photos[0],b=photos[1],r1=a.iw/a.ih,r2=b.iw/b.ih;
      const room=bottom-top-Math.max(64,...photos.map(p=>captionHeight(p,space*.3)));
      const h=Math.min(room,(space-gap)/(r1+r2));
      if(h>=90&&Math.min(r1,r2)*h>=100){
        const x=(d.width-gap-h*(r1+r2))/2,y=top+(room-h)*.25;
        Object.assign(a,{x,y,w:h*r1,h,rotation:0});
        Object.assign(b,{x:x+h*r1+gap,y,w:h*r2,h,rotation:0});
        return finishPhotoLayout(d);
      }
    }
    // Lead photo or equal prints.
    const perRow=n===1?1:story?n-1:(n<=2?2:landscape||n>=5?3:2);
    const rows=n===1?1:story?2:Math.ceil(n/perRow);
    const cell=(space-(perRow-1)*gap)/perRow;
    const rowCaption=Math.max(58,...photos.map(photo=>captionHeight(photo,cell)));
    const room=bottom-top-rows*rowCaption-gap*(rows-1);
    if(room>=rows*88){
      let y=top;
      const lead=rows===1?room:Math.min(room-76,Math.max(76,room*(portrait?.62:landscape?.53:.58)));
      for(let row=0;row<rows;row++){
        const start=story&&row?1:row*perRow;
        const count=story&&row===0?1:Math.min(perRow,n-start);
        const slot=story&&row===0?space:cell;
        const rowH=story?(row===0?lead:room-lead):room/rows;
        const x0=(d.width-count*slot-(count-1)*gap)/2;
        for(let col=0;col<count;col++){
          const p=photos[start+col];
          let w=story?slot:Math.min(slot,n===1?510:slot);
          let h=story?Math.min(rowH,slot*(row===0?(portrait?.78:.59):.81)):Math.min(rowH*(rows===1?.84:.91),w*(portrait?1.25:.94));
          if(p.photoDimensionsKnown&&p.iw>0&&p.ih>0){
            const aspect=p.iw/p.ih;
            w=Math.min(w,Math.max(80,h*aspect));h=Math.min(h,Math.max(65,w/aspect));
          }
          const x=x0+col*(slot+gap)+(slot-w)/2;
          Object.assign(p,{x,y:y+(rowH-h)*(story?.08:.45),w,h,rotation:0,lockedRatio:w/h});
        }
        y+=rowH+rowCaption+gap;
      }
      return finishPhotoLayout(d);
    }
  }
  if(n===1||n===2){
    const variant=((d.variant-1)%3+3)%3+1,available=bottom-top;
    const inset=d.style==='minimal'?90:72,maxW=d.width-2*inset;
    const caption=Math.max(64,...photos.map(photo=>captionHeight(photo,n===1?maxW*.76:(maxW-40)*.36)));
    const place=(photo:JournalElement,x:number,y:number,w:number,h:number)=>{
      Object.assign(photo,{x,y,w,h,rotation:0,lockedRatio:w/h});
      for(const text of d.elements.filter(e=>e.photoId===photo.id))Object.assign(text,{x,y:y+h+18,w,maxLines:text.maxLines===0?0:2});
    };
    const contained=(p:JournalElement,w:number,h:number)=>{
      const r=p.iw>0&&p.ih>0?p.iw/p.ih:4/3;
      const width=Math.min(w,h*r);return {w:width,h:width/r};
    };
    if(n===2&&variant===3&&available>=220){
      // Facing notes with independent captions.
      const row=(available-24)/2,frame=maxW*.58,lane=maxW-frame-28;
      if(photos.every(p=>captionHeight(p,lane)<=row)){
        photos.forEach((p,i)=>{
          const box=contained(p,frame,row),base=top+i*(row+24);
          place(p,i?d.width-inset-box.w:inset,base+(row-box.h)/2,box.w,box.h);
          for(const c of d.elements.filter(e=>e.photoId===p.id)){
            c.w=lane;c.x=i?inset:inset+frame+28;c.y=base+(row-fullTextHeight(c,d))/2;
          }
        });
        return fit(d);
      }
    }
    if(n===2&&variant===2&&available>caption+110){
        const original=d.variant;d.variant=1;reflowJournalPhotos(d);d.variant=original;
      const horizontal=Math.abs(photos[0].y-photos[1].y)<Math.min(photos[0].h,photos[1].h)*.65;
      const h=horizontal?(available-2*caption-24)/2:available-caption;
      if(h>70){
        const w=horizontal?maxW:(maxW-28)/2;
        photos.forEach((p,i)=>{
          const box=contained(p,w,h);
          place(p,inset+(w-box.w)/2+(horizontal?0:i*(w+28)),top+(h-box.h)/2+(horizontal?i*(h+caption+24):0),box.w,box.h);
        });
        return finishPhotoLayout(d);
      }
    }
    if(n===2&&d.style==='nature'&&variant===1&&photos.every(p=>p.photoDimensionsKnown&&p.iw>0&&p.ih>0)){
      // Pair tall images.
      const a=photos[0],b=photos[1],ra=a.iw/a.ih,rb=b.iw/b.ih,gap=26;
      const row=Math.min(available-caption,(maxW-gap)/(ra+rb));
      const stack=Math.min(maxW,(available-2*caption-gap)/(1/ra+1/rb));
      if(row>=95&&row*Math.min(ra,rb)>=100&&row*row*(ra+rb)>=stack*stack*(1/ra+1/rb)){
        const x=(d.width-gap-row*(ra+rb))/2,y=top+(available-caption-row)*.32;
        place(a,x,y,ra*row,row);place(b,x+ra*row+gap,y,rb*row,row);
        return finishPhotoLayout(d);
      }
      if(stack>=145&&stack/Math.max(ra,rb)>=88){
        const x=(d.width-stack)/2,y=top+(available-2*caption-gap-stack/ra-stack/rb)*.25;
        place(a,x,y,stack,stack/ra);place(b,x,y+stack/ra+caption+gap,stack,stack/rb);
        return finishPhotoLayout(d);
      }
    }
    if(n===1){
      const regionH=Math.max(65,available-caption),wide=variant===3;
      const box=wide?{w:maxW,h:Math.min(regionH,maxW*.56)}:contained(photos[0],maxW*(variant===2?.76:1),regionH*(variant===2?.82:1));
      place(photos[0],(d.width-box.w)/2,top+(regionH-box.h)*(variant===2?.40:.10),box.w,box.h);
    }else if(d.height>d.width){
      // Offset the second print.
      const gap=variant===3?44:28,usable=Math.max(130,available-caption*2-gap);
      const share=variant===1?.61:variant===2?.50:.54;
      const a=contained(photos[0],maxW*(variant===2?.87:1),usable*share);
      const b=contained(photos[1],maxW*(variant===1?.76:.88),usable*(1-share));
      const spare=Math.max(0,usable-a.h-b.h),y=top+spare*.12;
      place(photos[0],variant===2?(d.width-a.w)/2:inset,y,a.w,a.h);
      place(photos[1],variant===2?(d.width-b.w)/2:d.width-inset-b.w,y+a.h+caption+gap+spare*.35,b.w,b.h);
    }else{
      // Common baseline.
      const gap=40,share=variant===1?.64:variant===2?.53:.58;
      const leftW=(maxW-gap)*share,rightW=maxW-gap-leftW;
      const a=contained(photos[0],leftW,Math.max(65,available-caption));
      const b=contained(photos[1],rightW,Math.max(65,available-caption-(variant===2?38:70)));
      place(photos[0],inset,top+(variant===3?28:0),a.w,a.h);
      place(photos[1],d.width-inset-b.w,top+(variant===2?0:Math.max(36,a.h-b.h)),b.w,b.h);
    }
    return finishPhotoLayout(d);
  }
  const cols=d.width>d.height&&n>=3&&n!==4?3:2,rows=Math.ceil(n/cols),gapX=36,gapY=28;
  const cellW=(d.width-144-gapX*(cols-1))/cols,rowCaptions=Array.from({length:rows},(_,row)=>Math.max(0,...photos.slice(row*cols,(row+1)*cols).map(photo=>captionHeight(photo,cellW))));
  const photoHeight=Math.max(40,Math.min(cellW*.78,(bottom-top-gapY*Math.max(0,rows-1)-rowCaptions.reduce((a,b)=>a+b,0))/Math.max(1,rows)));
  photos.forEach((photo,i)=>{
    let w=cellW,h=photoHeight;
    if(n===1)w=Math.min(cellW,h*1.45);
    const row=Math.floor(i/cols),inRow=Math.min(cols,n-row*cols),rowWidth=inRow*cellW+(inRow-1)*gapX;
    let x=(d.width-rowWidth)/2+(i%cols)*(cellW+gapX)+(cellW-w)/2,y=top+row*(photoHeight+gapY)+rowCaptions.slice(0,row).reduce((a,b)=>a+b,0);
    if(n===4&&d.ratio==='3:4'&&d.style!=='minimal'&&top<d.height*.28&&!before.length&&!after.length&&d.elements.filter(e=>e.photoId).every(e=>e.text.length<=12&&!e.title)){
      const slot=[[.08,.25,.48,.29],[.65,.31,.27,.18],[.12,.65,.32,.20],[.53,.64,.38,.25]][i];x=d.width*slot[0];y=d.height*slot[1];w=d.width*slot[2];h=d.height*slot[3];
    }
    if(d.variant%2===0&&n>1)x=d.width-x-w;
    Object.assign(photo,{x,y,w,h});
    for(const text of d.elements.filter(e=>e.photoId===photo.id))Object.assign(text,{x,y:y+h+18,w,maxLines:text.maxLines===0?0:2});
  });
  return finishPhotoLayout(d);
}
function finishPhotoLayout(d:JournalDocument){
  const photos=d.elements.filter(e=>e.type==='photo');
  for(const p of photos){
    if(p.ratioLock==='original'&&p.iw>0&&p.ih>0){const scale=Math.min(p.w/p.iw,p.h/p.ih),w=p.iw*scale,h=p.ih*scale;p.x+=(p.w-w)/2;p.w=w;p.h=h;}
    p.lockedRatio=p.w/p.h;
    for(const caption of d.elements.filter(e=>e.photoId===p.id))Object.assign(caption,{x:p.x,y:p.y+p.h+18,w:p.w});
  }
  return fit(d);
}
export function compositionName(d:JournalDocument) {
  if(managedPage(d))return (d.elements.filter(p=>p.type==='photo').length===1?['整页主图','侧栏札记','留白画幅']:['主次叙事','反向叙事','均衡对照'])[d.variant-1];
  if(d.elements.some(e=>e.flowPosition==='left-of-photos'||e.flowPosition==='right-of-photos'))return '图文并排 · '+(d.elements.some(e=>e.flowPosition==='left-of-photos')?'左文右图':'左图右文');
  const n=d.elements.filter(e=>e.type==='photo').length,index=((d.variant-1)%3+3)%3;
  return (n===1?['留白主图','标本札记','横幅故事']:n===2?['主次叙事','双图对照','交错图文']:['照片组页','镜像组页','照片组页'])[index];
}
/** Real text lanes beside photos, shared by editor, previews and exported images. */
function reflowSideStory(d:JournalDocument){
  const texts=d.elements.filter(e=>e.type==='text'),photos=d.elements.filter(e=>e.type==='photo');
  const headers=texts.filter(e=>!e.photoId&&!e.flowPosition).slice(0,2);
  let top=Math.max(d.height*.24,...headers.map(e=>e.y+fullTextHeight(e,d)+28));
  const before=texts.filter(e=>e.flowPosition==='before-photos'),after=texts.filter(e=>e.flowPosition==='after-photos');
  for(const e of before){Object.assign(e,{x:72,y:top,w:d.width-144});top+=fullTextHeight(e,d)+20;}
  const reserve=after.reduce((n,e)=>n+fullTextHeight({...e,w:d.width-144},d)+20,0),bottom=d.height-48-reserve;
  let below=bottom+20;for(const e of after){Object.assign(e,{x:72,y:below,w:d.width-144});below+=fullTextHeight(e,d)+20;}
  const left=texts.filter(e=>e.flowPosition==='left-of-photos'),right=texts.filter(e=>e.flowPosition==='right-of-photos');
  const sides=Number(!!left.length)+Number(!!right.length),lane=Math.round(d.width*(sides===2?.24:.30)),gap=30;
  const photoX=72+(left.length?lane+gap:0),photoW=d.width-144-sides*(lane+gap);
  for(const pair of [{boxes:left,x:72},{boxes:right,x:d.width-72-lane}]){
    let y=top;for(const e of pair.boxes){Object.assign(e,{x:pair.x,y,w:lane,rotation:0,maxLines:0});y+=fullTextHeight(e,d)+24;}
  }
  const cols=photos.length>=4?2:1,rows=Math.max(1,Math.ceil(photos.length/cols)),cellW=(photoW-gap*(cols-1))/cols;
  let rowH=Math.max(36,(bottom-top-gap*(rows-1))/rows),captionHeights:number[]=[];
  // Caption wrapping depends on the actual contained image width, not the grid slot.
  for(let attempt=0;attempt<8;attempt++){
    captionHeights=Array.from({length:rows},(_,row)=>Math.max(0,...photos.slice(row*cols,(row+1)*cols).map(p=>{const aspect=p.iw>0&&p.ih>0?p.iw/p.ih:4/3,w=Math.min(cellW,rowH*aspect);return Math.max(0,...texts.filter(e=>e.photoId===p.id).map(e=>fullTextHeight({...e,w},d)+18));})));
    rowH=Math.max(36,Math.min(rowH,(bottom-top-gap*(rows-1)-captionHeights.reduce((a,b)=>a+b,0))/rows));
  }
  photos.forEach((p,i)=>{const row=Math.floor(i/cols),aspect=p.iw>0&&p.ih>0?p.iw/p.ih:4/3,w=Math.min(cellW,rowH*aspect),h=w/aspect;
    Object.assign(p,{x:photoX+(i%cols)*(cellW+gap)+(cellW-w)/2,y:top+row*(rowH+gap)+captionHeights.slice(0,row).reduce((a,b)=>a+b,0),w,h,rotation:0,lockedRatio:w/h});
    for(const e of texts.filter(e=>e.photoId===p.id))Object.assign(e,{x:p.x,y:p.y+p.h+18,w:p.w});
  });
  return fit(d);
}
export function positionJournalText(document:JournalDocument,id:string,position:string){
  if(!['free','before-photos','after-photos','left-of-photos','right-of-photos'].includes(position))throw new Error('请选择有效的文字位置。');
  const d=journalContent(document),target=d.elements.find(e=>e.id===id&&e.type==='text');if(!target)throw new Error('请先选择文字框。');
  delete target.photoId;
  if(position==='free')delete target.flowPosition;else target.flowPosition=position as JournalElement['flowPosition'];
  reflowJournalPhotos(d);
  const content=d.elements.filter(e=>e.type==='photo'||e.type==='text'),overlap=(a:JournalElement,b:JournalElement)=>a.x<b.x+b.w-.1&&b.x<a.x+a.w-.1&&a.y<b.y+b.h-.1&&b.y<a.y+a.h-.1;
  if(d.elements.some(e=>e.type==='text'&&textLayout(e,d).overflow)||content.some((e,i)=>(e.flowPosition||e.photoId)&&content.some((b,j)=>i!==j&&overlap(e,b))))throw new Error('并排文字暂时放不下，请缩短正文或减小字号后再试。');
  return d;
}
export function changeJournalRatio(d:JournalDocument,ratio:string) {
  if(!['3:4','1:1','4:3'].includes(ratio))return false;
  if(d.version===2){
    const pages=journalPages(d).map(page=>{const single=journalPageDocument(d,page.id);changeJournalRatio(single,ratio);return {...page,elements:single.elements,strokes:single.strokes};});
    d.pages=pages;const active=pages.find(p=>p.id===d.activePageId)!;d.elements=copy(active.elements);if(active.strokes)d.strokes=copy(active.strokes);else delete d.strokes;d.height=ratio==='1:1'?900:ratio==='4:3'?675:1200;d.ratio=ratio;return true;
  }
  const height=ratio==='1:1'?900:ratio==='4:3'?675:1200,sy=height/d.height;
  for(const e of d.elements)if(e.type!=='photo'&&!e.photoId){e.y*=sy;if(e.type!=='text')e.h*=sy;}
  if(d.strokes)for(const stroke of d.strokes)for(const point of stroke.points)point[1]=Math.round(point[1]*sy*10)/10;
  d.height=height;d.ratio=ratio;
  if(managedPage(d)){
    const draft=copy(d),head=d.elements.find(e=>e.id===d.headingId)!;
    if(composePage(draft,{font:head.titleStyle?.font,ink:head.color})){Object.assign(d,draft);return true;}
  }
  reflowJournalPhotos(d);return true;
}
export function journalContent(document:JournalDocument):JournalDocument {const value=syncJournalPages(copy(document));delete value.editHistory;return value;}
/** Original media references include the backdrop, also in Undo/Redo snapshots. */
export function journalMedia(document:JournalDocument):Array<{src:string;persisted:boolean}>{const images:Array<{src:string;persisted:boolean}>=[];for(const page of [document,...(document.version===2?document.pages||[]:[])]){for(const e of page.elements){if(e.type==='photo'||mediaElement(e.type))images.push(e);if(e.media?.poster){const media=e.media;images.push({get src(){return media.poster!;},set src(value:string){media.poster=value;},persisted:!!media.posterPersisted});}}if(page.backgroundImage)images.push(page.backgroundImage);}return images;}
export function snapshot(document:JournalDocument,selected:string):Snapshot {return {document:journalContent(document),selected};}
export function recordHistory(past:Snapshot[],future:Snapshot[],before:Snapshot,document:JournalDocument) {if(journalFingerprint(before.document)===journalFingerprint(document))return false;past.push(copy(before));if(past.length>50)past.shift();future.splice(0);return true;}
export function focusOffset(e:JournalElement|undefined,scale:number,documentHeight:number,viewport:number) {return e?clamp((e.y+e.h/2)*scale-viewport/2,0,Math.max(0,documentHeight*scale-viewport)):0;}
export const JOURNAL_KEY='bird-assistant.journals.v1';
const validJournalPage=(d:any)=>d&&typeof d.id==='string'&&typeof d.title==='string'&&typeof d.updatedAt==='string'&&typeof d.background==='string'&&
    (d.backgroundImage==null||validJournalBackground(d.backgroundImage))&&validJournalInk(d.strokes,d.width,d.height)&&
    (d.createdAt==null||(typeof d.createdAt==='string'&&Number.isFinite(Date.parse(d.createdAt))))&&
    [d.width,d.height].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)&&Array.isArray(d.elements)&&
    d.elements.every((e:any)=>e&&typeof e.id==='string'&&typeof e.type==='string'&&typeof e.text==='string'&&typeof e.src==='string'&&(e.lockedRatio==null||(Number.isFinite(e.lockedRatio)&&e.lockedRatio>0))&&
      (e.photoDimensionsKnown==null||typeof e.photoDimensionsKnown==='boolean')&&
      (e.photoMetadata==null||validJournalPhotoMetadata(e.photoMetadata))&&validJournalClip(e.type,e.media)&&
      (e.borderWidth==null||(Number.isInteger(e.borderWidth)&&e.borderWidth>=0&&e.borderWidth<=12))&&
      (e.cornerRadius==null||(Number.isInteger(e.cornerRadius)&&e.cornerRadius>=0&&e.cornerRadius<=5))&&
      (e.borderColor==null||(typeof e.borderColor==='string'&&/^#[0-9a-fA-F]{6}$/.test(e.borderColor)))&&
      (e.photoShadow==null||['none','soft','lift'].includes(e.photoShadow))&&
      (e.opacity==null||(Number.isFinite(e.opacity)&&e.opacity>=0&&e.opacity<=1))&&
      (e.textAlign==null||['left','center','right'].includes(e.textAlign))&&(e.bold==null||typeof e.bold==='boolean')&&
      (e.italic==null||typeof e.italic==='boolean')&&(e.underline==null||typeof e.underline==='boolean')&&
      (e.textStyleLinked==null||typeof e.textStyleLinked==='boolean')&&(e.titleStyle==null||validTextStyle(e.titleStyle))&&(e.bodyStyle==null||validTextStyle(e.bodyStyle))&&
      (e.photoFit==null||['cover','stretch'].includes(e.photoFit))&&
      (e.flowPosition==null||['before-photos','after-photos','left-of-photos','right-of-photos'].includes(e.flowPosition))&&
      (e.ornamentRatioLocked==null||typeof e.ornamentRatioLocked==='boolean')&&
      (e.ornamentOriginalRatio==null||(Number.isFinite(e.ornamentOriginalRatio)&&e.ornamentOriginalRatio>0))&&
      (e.ratioLock==null||['current','original','free'].includes(e.ratioLock))&&
      [e.x,e.y,e.w,e.h,e.rotation,e.fontSize,e.zoom,e.cropX,e.cropY,e.iw,e.ih].every(n=>typeof n==='number'&&Number.isFinite(n))&&e.w>0&&e.h>0)&&
    new Set(d.elements.map((e:any)=>e.id)).size===d.elements.length;
export function validJournal(d:any):boolean{
  if(!d||![1,2].includes(d.version)||!validJournalPage(d)||!validJournalPlayback(d.playback))return false;
  if(d.version===1)return d.pages==null&&d.activePageId==null&&d.coverPageId==null;
  return Array.isArray(d.pages)&&d.pages.length>0&&d.pages.length<=JOURNAL_READ_PAGE_LIMIT&&typeof d.activePageId==='string'&&typeof d.coverPageId==='string'&&
    d.pages.every((page:any)=>page&&typeof page.id==='string'&&page.id.length>0&&typeof page.style==='string'&&Number.isFinite(page.variant)&&validJournalPage({title:d.title,updatedAt:d.updatedAt,width:d.width,height:d.height,...page}))&&
    new Set(d.pages.map((page:any)=>page.id)).size===d.pages.length&&d.pages.some((page:any)=>page.id===d.activePageId)&&d.pages.some((page:any)=>page.id===d.coverPageId);
}
export function validJournalCollection(value:unknown):value is JournalDocument[]{return Array.isArray(value)&&value.every(validJournal)&&new Set(value.map(d=>d.id)).size===value.length;}
export function readJournals():JournalDocument[] {
  const value:unknown=readProtectedData('journals',validJournalCollection);if(value===''||value==null)return copy(mergeJournalRecoveries([],validJournal));
  if(!Array.isArray(value)||!value.every(validJournal)||new Set(value.map(d=>d.id)).size!==value.length)throw new Error('手帐资料读取失败。');
  return copy(mergeJournalRecoveries(value as JournalDocument[],validJournal));
}

/** Durability timestamps and library cover projections are not user edits. */
export function journalFingerprint(d:JournalDocument){const value=journalContent(d) as JournalDocument&{cover?:string};value.updatedAt='';delete value.cover;for(const page of [value,...(value.pages||[])])for(const e of page.elements)delete e.photoDimensionsKnown;if(value.version===2){const {elements,strokes,background,backgroundImage,style,variant,paper,headingId,activePageId,...book}=value;return JSON.stringify(book);}return JSON.stringify(value);}

// Adaptive starting pages. Legacy documents keep their original layout rules.

type Box={x:number;y:number;w:number;h:number};
type Plan={creation?:boolean;prints?:import('./journal-ai').PrintDirection[];lead?:string;layout?:string;tilt?:number;font?:string;ink?:string;paper?:string};
const labels=['野外手记','观鸟札记','影像图鉴'];
export const inks=['#19473e','#753926','#1e3652'];
const stocks:Record<string,string>={ivory:'#fcf5e7',mist:'#e9f2ee',white:'#fffefd'};
export function managedPage(d:JournalDocument){
  const k=d.elements[0];
  return k?.type==='text'&&k.id===d.headingId+'-folio'&&
    !d.elements.some(e=>e.flowPosition||e.media||e.type==='text'&&!e.photoId&&e!==k&&e.id!==d.headingId);
}
// Divide each strip by source aspect, then fit the *rotated* print and its
// measured caption inside the cell. Keep source order, crop and photo ids.
function plate(d:JournalDocument,p:JournalElement,b:Box,angle:number,align:number,margin:number,anchor=.5){
  const cap=d.elements.find(e=>e.photoId===p.id),a=p.iw/p.ih||1;
  const t=Math.abs(angle)*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
  const lane=b.w-2*margin;
  if(lane<52||b.h<60)return false;
  const ch=cap?Math.ceil(fullTextHeight({...cap,w:lane-1},d))+14:0;
  const height=Math.min(lane/(a*c+s),(b.h-ch-2*margin)/(c+a*s)),width=a*height;
  if(!Number.isFinite(width+height)||Math.min(width,height)<51)return false;
  const rh=height*c+width*s,top=b.y+margin+(b.h-2*margin-rh-ch)*align;
  Object.assign(p,{w:width,h:height,lockedRatio:a,x:b.x+margin+(lane-width*c-height*s)*anchor+(width*(c-1)+height*s)/2,y:top+(rh-height)/2,rotation:angle});
  if(cap){
    const narrow=fullTextHeight({...cap,w:width-.1},d)>ch-13;
    // Keep the caption under its own print. Expand towards the remaining
    // margin only as far as measured line wrapping actually requires.
    let w=width;
    if(narrow){
      let lo=width,hi=lane;
      for(let i=0;i<7;i++){
        const mid=(lo+hi)/2;
        if(fullTextHeight({...cap,w:mid-.1},d)>ch-13)lo=mid;else hi=mid;
      }
      w=hi;
    }
    const x=Math.max(b.x+margin,Math.min(p.x,b.x+margin+lane-w));
    Object.assign(cap,{x,y:top+rh+12,w,rotation:0});
  }
  return true;
}
export function composePage(d:JournalDocument,plan:Plan={},fresh=false){
  const photos=d.elements.filter(p=>p.type==='photo'),n=photos.length;
  const head=d.elements.find(e=>e.id===d.headingId),k=d.elements[0];
  if(!head||!k||!n||!fresh&&!managedPage(d))return false;
  const wild=d.style==='nature',story=d.style==='magazine',index=wild?0:story?1:2;
  const color=inks.includes(plan.ink||'')?plan.ink!:inks[index],font=plan.font||['hand','serif','sans'][index];
  const dense=n>=3&&d.height<800;
  const created=plan.creation&&!!head.text.trim();
  const triptych=created&&n===3&&dense&&head.text.length<=85;
  const pad=dense?29:d.height<800?38:52,gap=dense?14:wild?22:story?16:28,W=d.width-2*pad,H=d.height-2*pad;
  if(fresh){
    head.text='';k.id=head.id+'-folio';
    d.elements=d.elements.filter(e=>!['leaf','tape'].includes(e.type));
  }
  const art=d.elements.find(e=>e.id===k.id+'-art');
  if(art)d.elements.splice(d.elements.indexOf(art),1);
  const align=story?'left':!wild?'center':n===2||n===3&&d.height>=900?'right':'center';
  const icon=wild?(n===3||n>4?'egret':d.ratio==='4:3'?'swallow':'feather'):story?(d.height>950?'postmark':'stamp'):'',size=dense?58:76;
  const reserve=icon?size+36:0,inset=align==='left'?0:reserve;
  const mark=icon?element(icon,{id:k.id+'-art',x:align==='right'?pad+14:d.width-pad-size-14,y:pad+7,w:size,rotation:wild?12:-6,ornamentRatioLocked:true}):null;
  if(mark){
    const obj=journalDecorations.find(o=>o.id===icon)!;
    mark.ornamentOriginalRatio=obj.width/obj.height;mark.h=size/mark.ornamentOriginalRatio;
    d.elements.push(mark);
  }
  if(plan.paper&&Object.prototype.hasOwnProperty.call(stocks,plan.paper)){delete d.backgroundImage;d.paper='plain';d.background=stocks[plan.paper];}
  else if(!d.backgroundImage){d.background=wild?stocks.mist:story?stocks.ivory:stocks.white;d.paper=story?'fiber':'plain';}
  const folio=labels[index]+'   ·   '+String(n).padStart(2,'0');
  Object.assign(k,{x:pad+inset,y:pad,w:W-reserve*(align==='center'?2:1),text:fresh||labels.some(v=>k.text===v+folio.slice(labels[index].length))?folio:k.text});
  applyTextStyle(k,{font:story?'serif':'sans',fontSize:dense?18:22,color:story?'#98401f':color,textAlign:align},'both');
  Object.assign(head,{x:k.x,y:pad+fullTextHeight(k,d)+6,w:k.w,maxLines:0});
  const sizeTitle=Math.max(36,Math.min(created&&dense?48:100,(wild?83:story?74:61)-(dense?23:d.height<800?16:0),Math.floor(k.w/Math.min(12,head.title.length||1))));
  applyTextStyle(head,{font,color,fontSize:sizeTitle,textAlign:align},'title');
  const body=font==='brush'?'hand':font;
  applyTextStyle(head,{font:body,color,fontSize:dense?(created?23:21):26,textAlign:head.text.length>65||align==='right'&&head.text.length>22?'left':align},'body');
  for(const e of d.elements.filter(e=>e.photoId)){
    if(fresh&&e.text.includes('\n')){const i=e.text.indexOf('\n');e.title=e.text.slice(0,i);e.text=e.text.slice(i+1);}
    const small=dense||n>4;
    applyTextStyle(e,{font:body,fontSize:small?(created?20:18):n>2?21:24,color,textAlign:index===2&&!e.title?'center':'left',bold:story&&!e.title},'body');
    applyTextStyle(e,{font:story?'serif':body,fontSize:small?21:30,color,textAlign:'left'},'title');
    e.maxLines=0;
  }
  const largest=Math.max(...photos.map(p=>p.iw*p.ih),1);
  const weight=(p:JournalElement)=>Math.max(.68,Math.pow(p.iw*p.ih/largest,.22));
  const primary=photos.find(p=>p.id===(plan.lead||plan.prints?.[0]?.id))||photos[d.variant===2?n-1:0];
  const requested=(plan.prints||[]).map(row=>photos.find(p=>p.id===row.id)).filter((p):p is JournalElement=>!!p);
  const order=requested.length?Array.from(new Set([primary,...requested,...photos])):d.variant===2&&!plan.lead?photos.slice().reverse():[primary,...photos.filter(p=>p!==primary)];
  const tilt=plan.tilt??(wild&&d.variant!==3?3:0);
  const draw=(p:JournalElement,b:Box,i:number)=>{
    const border=wild?(dense?4:9):0;
    Object.assign(p,{borderWidth:border,borderColor:'#fffefa',cornerRadius:wild?2:0,photoShadow:wild?'soft':'none'});
    const print=plan.prints?.find(row=>row.id===p.id);
    if(print){
      const scale=created?Math.max(.96,print.size/100):print.size/100,at=created?.5:print.anchor==='start'?0:print.anchor==='end'?1:.5;
      const cell={x:b.x+b.w*(1-scale)*at,y:b.y+b.h*(1-scale)*at,w:b.w*scale,h:b.h*scale};
      if(plate(d,p,cell,created?Math.min(2,Math.max(-2,print.rotation)):print.rotation,at,border+2,at))return true;
    }
    const compact=n===4&&d.height<=900&&b.w<d.width*.75;
    const anchor=created?.5:compact?(b.x+b.w/2<d.width*.48 ? .84 : b.x+b.w/2>d.width*.52 ? .16 : .5):wild&&n>1?(i%2 ? .78 : .22):.5;
    return plate(d,p,b,i%2?tilt:-tilt,created?.5:wild&&n>1?(i%2 ? .68 : .32):.5,border+2,anchor);
  };
  const auto=!plan.layout&&!requested.length&&!plan.lead&&d.variant===1;
  const box:Box={x:pad,y:pad,w:W,h:H};
  const opening=()=>head.y+fullTextHeight(head,d)+gap;
  // Try the facing text column only if it leaves room for a second print.
  const mixed=auto&&n>=2&&order[0].iw>=order[0].ih&&order[1].iw<order[1].ih;
  const pair=mixed&&n===2&&H>650&&wild;
  const side=plan.layout==='side'||n===1&&!plan.layout&&d.variant!==3&&
    (d.variant===2||primary.iw<primary.ih&&d.height<1000||head.text.length>90&&d.height<800);
  const trio=mixed&&n===3&&H>=750&&story;
  if(pair||trio||side&&(n<=2||n<=4&&(H>=750||auto))){
    // Two offset bands use the full width for the landscape print.
    if(pair&&H>950&&opening()<d.height*.29){
      const top=opening(),height=d.height-pad-top;
      const first={x:pad,y:top,w:W*.84,h:height*.52};
      const second={x:pad+W*.3,y:top+first.h+gap,w:W*.7,h:height-first.h-gap};
      if(draw(order[0],first,0)&&draw(order[1],second,1)){
        if(mark){mark.x=pad+24;mark.y=d.height-pad-mark.h-16;}
        fit(d);return true;
      }
    }
    const rail=Math.round(W*(trio ? .47 : pair&&wild ? .46 : pair ? .51 : head.text.length>120 ? .5 : .4));
    const left=trio||pair&&wild&&H>750;
    const original={x:k.x,y:head.y,w:k.w};
    const x=left?d.width-pad-rail:pad;
    k.x=head.x=x;k.w=head.w=rail;head.y=pad+fullTextHeight(k,d)+6;
    applyTextStyle(head,{fontSize:Math.min(sizeTitle,Math.floor((rail-2)/Math.min(6,head.title.length||1)))},'title');
    if(side&&head.text.length>120){
      applyTextStyle(head,{fontSize:19,textAlign:'left'},'body');
      applyTextStyle(head,{fontSize:40},'title');
    }
    if(pair&&left&&H>950){
      k.x=head.x=pad;k.w=head.w=W;head.y=pad+fullTextHeight(k,d)+6;
    }
    if((pair||trio)&&opening()+160<d.height-pad){
      const end=d.height-pad,top=opening(),other=left?pad:pad+rail+gap;
      const lower={x,y:top,w:rail,h:end-top-(mark&&trio?reserve:0)};
      const adjacent={x:other,y:pad,w:W-rail-gap,h:H};
      if(left){
        adjacent.h=trio?H*.4:H*.65;
        if(!trio&&H>950){
          adjacent.w=W*.56;adjacent.y=top;adjacent.h=(end-top)*.65;
          lower.w=W-adjacent.w-gap;lower.x=d.width-pad-lower.w;
          lower.y=top+(end-top)*.22;lower.h=end-lower.y;
        }
      }
      const base=pad+adjacent.h+gap;
      if(mark&&!left){lower.y+=reserve;lower.h-=reserve;}
      if(draw(order[0],left?adjacent:lower,0)&&
        draw(order[1],trio?{x:pad,y:base,w:adjacent.w,h:end-base}:left?lower:adjacent,1)&&
        (!trio||draw(order[2],lower,2))){
        if(mark){mark.x=trio?d.width-pad-size-12:pad+14;mark.y=left?end-mark.h-12:top+10;}
        fit(d);return true;
      }
    }else if(side&&opening()+reserve<d.height-pad){
      const offset=Math.max(0,(d.height-pad-opening()-reserve)*.48);
      k.y+=offset;head.y+=offset;
      if(mark){mark.x=pad+(rail-mark.w)/2;mark.y=opening();}
      box.x+=rail+gap;box.w-=rail+gap;
    }
    if(box.x===pad){
      Object.assign(head,original);applyTextStyle(head,{fontSize:sizeTitle},'title');k.x=head.x;k.w=head.w;
    }
  }
  if(box.x===pad){
    for(let sz=22;sz>=17&&opening()-pad>H*(dense?.42:.46);sz--){
      applyTextStyle(head,{fontSize:sz},'body');applyTextStyle(head,{fontSize:sz*2},'title');
    }
    box.y=Math.max(opening(),pad+reserve+gap);box.h-=box.y-pad;
  }
  const {x,y,w,h}=box;
  // In a short album spread a portrait lead loses most of its height if
  // split across horizontal bands. Stack the two supporting prints beside it.
  if(created&&dense&&n===3&&primary.iw<primary.ih&&plan.layout==='stack'){
    const first=order[1],second=order[2],left=d.variant!==2;
    const leadW=Math.min(w*.55,h*primary.iw/primary.ih+gap);
    const column=Math.min(w-leadW-gap,h*.62),start=x+(w-leadW-gap-column)/2;
    const rail=left?start+leadW+gap:start;
    const fraction=Math.max(.36,Math.min(.64,(first.ih/first.iw)/(first.ih/first.iw+second.ih/second.iw)));
    for(const split of [.5,fraction,.42,.58]){
      const top=(h-gap)*split;
      if(draw(primary,{x:left?start:start+column+gap,y,w:leadW,h},0)&&
        draw(first,{x:rail,y,w:column,h:top},1)&&
        draw(second,{x:rail,y:y+top+gap,w:column,h:h-top-gap},2)&&
        primary.w*primary.h>Math.max(first.w*first.h,second.w*second.h)&&
        Math.min(first.w,first.h,second.w,second.h)>=70){
        fit(d);return true;
      }
    }
  }
  // Offer a large lead opposite two supporting photos. Fit the real captions
  // and each rotated border before accepting the spread. Keep a strip for the
  // balanced variant and honor explicit row / column directions.
  if(triptych&&d.variant!==3&&(!plan.layout||plan.layout==='columns')){
    const right=d.variant===1,smallH=(h-gap)/2;
    for(const fraction of [.63,.58,.55]){
      const large=(w-gap)*fraction,small=w-gap-large,rail=right?x:x+large+gap;
      if(draw(primary,{x:right?x+small+gap:x,y,w:large,h},0)&&primary.w>w*.42&&
        draw(order[1],{x:rail,y,w:small,h:smallH},1)&&
        draw(order[2],{x:rail,y:y+smallH+gap,w:small,h:smallH},2)&&
        order.slice(1).every(p=>Math.min(p.w,p.h)>=82)){
        fit(d);return true;
      }
    }
  }
  let ok=true;
  if(n===1){
    const inset=d.variant===3 ? .06 : 0;
    ok=draw(primary,{x:x+w*inset,y,w:w*(1-2*inset),h},0);
  }
  else{
    // Reward readable supporting photos after fitting caption and tilt.
    if(h<100)return false;
    let best=-1,cells:Box[]=[];
    const tryCells=(slots:Box[])=>{
      if(!slots.every((b,i)=>draw(order[i],b,i)))return;
      const areas=order.map(p=>p.w*p.h);
      const score=areas.reduce((v,a,i)=>v+Math.sqrt(a)*weight(order[i])*(i||d.variant===3?1:1.12),0)
        +Math.sqrt(Math.min(...areas))*n*(n>=4?1.2:.45);
      // In a mixed four-photo spread, pair a portrait with each landscape.
      // Two balanced bands keep the portrait subjects large enough to read.
      const diagonal=auto&&(wild||story)&&n===4&&dense&&mixed&&slots[0].y===slots[1].y&&slots[2].y===slots[3].y&&slots[2].y>slots[0].y&&order[2].iw<order[2].ih&&order[3].iw>=order[3].ih;
      const spread=diagonal?(story?1.4:1.13):story&&n>=3&&slots[0].w>slots[1].w*1.25?1.12:
        !story&&!wild&&n===4&&Math.abs(slots[0].h-slots[1].h)<1?1.04:1;
      if(score*spread>best){cells=slots;best=score*spread;}
    };
    // Fit rows and columns by aspect.
    for(const vertical of [false,true]){
      const along=vertical?h:w,across=vertical?w:h;
      const aspect=(p:JournalElement)=>Math.max(.44,Math.min(2.25,vertical?p.ih/p.iw:p.iw/p.ih));
      const layouts=n===2?[[2],[1,1]]:[[Math.ceil(n/2),Math.floor(n/2)],[1,n-1],...(n>=4?[[1,Math.ceil((n-1)/2),Math.floor((n-1)/2)]]:[]),...(n===3?[[3]]:[])];
      for(const counts of layouts){
        // Side-by-side landscapes on a tall canvas waste most of the lower page.
        if(n===2&&h>w*.89&&order.every(p=>p.iw>=p.ih)&&counts.length===1&&plan.layout==='columns')continue;
        if(n===2&&(vertical||plan.layout==='columns'&&counts.length>1&&!(h>w*.89&&order.every(p=>p.iw>=p.ih))||plan.layout==='stack'&&counts.length===1))continue;
        if(n>2&&(plan.layout==='columns'&&(!vertical||counts.length!==2)||plan.layout==='stack'&&(vertical||counts.length!==2)))continue;
        let offset=0;
        const bands=counts.map(count=>{
          const strip=order.slice(offset,offset+=count);
          const ideal=(along-gap*(count-1))/strip.reduce((a,p)=>a+aspect(p),0);
          return {strip,ideal};
        });
        const total=bands.reduce((a,b)=>a+b.ideal,0);
        for(const blend of n===2?[.25,.6,1]:[0,.8]){
          let cross=0;
          const slots:Box[]=[];
          for(const {strip,ideal} of bands){
            const share=ideal/total*blend+(1-blend)/bands.length;
            const breadth=(across-gap*(bands.length-1))*share;
            const weights=strip.map(p=>aspect(p)*weight(p)*(p===primary&&d.variant!==3?1.14:1));
            const sum=weights.reduce((a,b)=>a+b);
            let pos=0;
            for(const part of weights){
              const len=(along-gap*(strip.length-1))*(part/sum*blend+(1-blend)/strip.length);
              slots.push(vertical?{x:x+cross,y:y+pos,w:breadth,h:len}:{x:x+pos,y:y+cross,w:len,h:breadth});
              pos+=len+gap;
            }
            cross+=breadth+gap;
          }
          tryCells(slots);
        }
      }
    }
    ok=best>=0&&cells.every((b,i)=>draw(order[i],b,i));
  }
  if(!ok)return false;
  fit(d);return true;
}
