import {customFont,fontSource} from './journal-fonts';
import {journalFontCatalog} from './journal-font-catalog';
import {JournalDocument,textLayout} from './journal-model';

// A registered WebView font can still be silently substituted by native Canvas.
// Read only our own shipped subsets (format 4 cmap, glyf or unhinted CFF1).
// Commands use font units and are retained only for characters on the page.
type Glyph={advance:number;baseline:number;path:number[]};
type Point={x:number;y:number;on:boolean};
type Context=WechatMiniprogram.CanvasRenderingContext.CanvasRenderingContext2D;
type Row=ReturnType<typeof textLayout>['rows'][number];
function invalid():never{throw Error('手帐字体文件无法读取，请重新加载后再导出。');}
function decodeSource(source:string){
 const encoded=source.slice(source.indexOf(',')+1,-2);
 if(typeof wx.base64ToArrayBuffer==='function')return wx.base64ToArrayBuffer(encoded);
 // Some bridges can encode file bytes for WebView but omit the inverse helper.
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
 const bytes=new Uint8Array(Math.floor(encoded.replace(/=+$/,'').length*6/8));
 let bits=0,value=0,n=0;
 for(const ch of encoded){
  if(ch==='=')break;
  const digit=alphabet.indexOf(ch);if(digit<0)invalid();
  value=(value<<6)|digit;bits+=6;
  if(bits>=8){bits-=8;bytes[n++]=value>>bits;}
 }
 return bytes.buffer;
}
function reader(bytes:ArrayBuffer){
 const v=new DataView(bytes),u=(p:number)=>v.getUint16(p),s=(p:number)=>v.getInt16(p),byte=(p:number)=>v.getUint8(p);
 const tables:Record<string,number>={};
 for(let i=0;i<u(4);i++){
  const p=12+16*i,offset=v.getUint32(p+8);
  if(offset+v.getUint32(p+12)>v.byteLength)invalid();
  tables[String.fromCharCode(byte(p),byte(p+1),byte(p+2),byte(p+3))]=offset;
 }
 const {head,cmap,hmtx,hhea,loca,glyf}=tables,em=u(head+18),metrics=u(hhea+34);
 const map=cmap+v.getUint32(cmap+8),n=u(map+6)/2;
 if(em!==1000||u(map)!==4||!metrics||!n)invalid();
 const baseline=.7+(s(hhea+4)+s(hhea+6))/(2*em);
 function lookup(code:number){
  let a=0,b=n;
  while(a<b){const i=(a+b)>>1;if(u(map+14+2*i)<code)a=i+1;else b=i;}
  if(a>=n)return 0;
  const p=map+16+n*2+a*2,start=u(p),delta=s(p+n*2),range=p+n*4;
  if(code<start)return 0;
  const id=u(range)?u(range+u(range)+(code-start)*2):code;
  return id?(id+delta)&65535:0;
 }
 const offset=(id:number)=>glyf+(s(head+50)?v.getUint32(loca+4*id):2*u(loca+2*id));
 function quadratic(id:number,path:number[],x=0,y=0,depth=0){
  if(depth>6||id>=u(tables.maxp+4))invalid();
  let p=offset(id);
  if(p===offset(id+1))return;
  const count=s(p);p+=10;
  if(count<0){
   let flags;
   do{
    flags=u(p);const component=u(p+2);p+=4;
    // The bundled composites use translated components only.
    if(!(flags&2)||(flags&200))invalid();
    const step=flags&1?2:1,delta=(i:number)=>step===2?s(i):v.getInt8(i);
    quadratic(component,path,x+delta(p),y+delta(p+step),depth+1);p+=step*2;
   }while(flags&32);
   return;
  }
  if(!count)return;
  const ends=Array.from({length:count},(_,i)=>u(p+2*i)),length=ends[count-1]+1;
  p+=2*count;p+=2+u(p);
  const flags:number[]=[];
  while(flags.length<length){
   const f=byte(p++),repeat=f&8?byte(p++):0;
   for(let j=0;j<=repeat;j++)flags.push(f);
  }
  const axis=(short:number,same:number)=>{
   let a=0;return flags.map(f=>{
    if(f&short)a+=(f&same?1:-1)*byte(p++);
    else if(!(f&same)){a+=s(p);p+=2;}
    return a;
   });
  };
  const xs=axis(2,16),ys=axis(4,32);
  const point=(i:number)=>({x:x+xs[i],y:y+ys[i],on:!!(flags[i]&1)});
  const middle=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,on:true});
  let start=0;
  for(const end of ends){
   const a=point(start),b=point(end),first=a.on?a:b.on?b:middle(a,b);
   path.push(0,first.x,first.y);
   let control:Point|undefined;
   for(let i=start+(a.on?1:0);i<=end;i++){
    const next=point(i);
    if(control){
     const to=next.on?next:middle(control,next);
     path.push(2,control.x,control.y,to.x,to.y);
    }else if(next.on)path.push(1,next.x,next.y);
    control=next.on?undefined:next;
   }
   if(control)path.push(2,control.x,control.y,first.x,first.y);
   path.push(4);start=end+1;
  }
 }
 // Shipped Song is a CID font. Subsetting expands all subroutines and hints.
 function index(p:number){
  const count=u(p),size=byte(p+2),base=p+3+(count+1)*size-1;
  if(!count||size<1||size>4)invalid();
  return (i:number)=>{
   if(i>count)invalid();
   let value=0;for(let j=0;j<size;j++)value=value*256+byte(p+3+i*size+j);
   return base+value;
  };
 }
 function decode(b:number,cursor:{p:number},dict:boolean){
  if(b===28){cursor.p+=2;return s(cursor.p-2);}
  if(dict&&b===29||!dict&&b===255){cursor.p+=4;return v.getInt32(cursor.p-4)/(dict?1:65536);}
  if(b<32)invalid();
  if(b<247)return b-139;
  return b<251?(b-247)*256+byte(cursor.p++)+108:-(b-251)*256-byte(cursor.p++)-108;
 }
 function strings(cff:number){
  const name=cff+byte(cff+2),top=index(index(name)(u(name))),cursor={p:top(0)};
  let value=0;
  while(cursor.p<top(1)){
   const b=byte(cursor.p++);
   if(b===17)return index(cff+value);
   if(b===12)cursor.p++;
   else if(b===30){while(cursor.p<top(1)&&(byte(cursor.p++)&15)!==15){} }
   else if(b>=28)value=decode(b,cursor,true);
  }
  return invalid();
 }
 const chars=glyf?null:strings(tables['CFF ']);
 function cubic(id:number,path:number[]){
  const cursor={p:chars!(id)},end=chars!(id+1),a:number[]=[];
  let x=0,y=0,open=false;
  const curve=(i:number,j:number,k:number,l:number,m:number,o:number)=>path.push(3,x+=i,y+=j,x+=k,y+=l,x+=m,y+=o);
  while(cursor.p<end){
   const b=byte(cursor.p++);
   if(b>=32||b===28){a.push(decode(b,cursor,false));continue;}
   let i=0;
   if(b===14){if(open)path.push(4);return;}
   if(b===4||b===21||b===22){
    if(open)path.push(4);
    open=true;
    if(b!==4)x+=a[a.length-(b===21?2:1)];
    if(b!==22)y+=a[a.length-1];
    path.push(0,x,y);
   }else if(b===6||b===7){
    let h=b===6;
    for(const v of a){if(h)x+=v;else y+=v;h=!h;path.push(1,x,y);}
   }else if(b===5||b===8||b===24||b===25){
    while(i<a.length){
     if(b===5||b===24&&a.length-i===2||b===25&&a.length-i>6)path.push(1,x+=a[i++],y+=a[i++]);
     else curve(a[i++],a[i++],a[i++],a[i++],a[i++],a[i++]);
    }
   }else if(b===26||b===27){
    let extra=a.length%2?a[i++]:0;
    while(i<a.length){
     const u=a[i++],v=a[i++],w=a[i++],z=a[i++];
     if(b===26)curve(extra,u,v,w,0,z);else curve(u,extra,v,w,z,0);
     extra=0;
    }
   }else if(b===30||b===31){
    let h=b===31;
    while(i<a.length){
     const u=a[i++],v=a[i++],w=a[i++],z=a[i++],last=i===a.length-1?a[i++]:0;
     if(h)curve(u,0,v,w,last,z);else curve(0,u,v,w,z,last);
     h=!h;
    }
   }else invalid();
   a.length=0;
  }
  invalid();
 }
 return (character:string):Glyph|undefined=>{
  const id=lookup(character.codePointAt(0)!);
  if(!id)return;
  if(id>=u(tables.maxp+4))invalid();
  const path:number[]=[];
  if(glyf)quadratic(id,path);else cubic(id,path);
  if(!path.every(Number.isFinite))invalid();
  return {path,baseline,advance:u(hmtx+4*Math.min(metrics-1,id))/em};
 };
}
export async function journalOutlines(d:JournalDocument){
 const parts=new Map<string,Set<string>>(),glyphs=new Map<string,Glyph>();
 for(const e of d.elements)if(e.type==='text')for(const row of textLayout(e,d).rows){
  const key=customFont(row.font),face=journalFontCatalog[key];
  if(!face)continue;
  for(const ch of row.text){
   const code=ch.codePointAt(0)!,i=face.ranges.findIndex(r=>r[0]<=code&&code<=r[1]);
   if(i<0)continue;
   const id=key+':'+i;
   if(!parts.has(id))parts.set(id,new Set());
   parts.get(id)!.add(ch);
  }
 }
 const pending=Array.from(parts.keys());
 async function loadPart(id:string){
  const chars=parts.get(id)!;
  const name=id.split(':'),key=name[0],source=await fontSource(key,Number(name[1]));
  if(!source)invalid();
  const glyph=reader(decodeSource(source));
  for(const ch of chars){const item=glyph(ch);if(item)glyphs.set(key+ch,item);}
 }
 // Bound downloads and decoded buffers during a cold start on a shared book.
 for(let i=0;i<pending.length;i+=3)await Promise.all(pending.slice(i,i+3).map(loadPart));
 return (ctx:Context,row:Row)=>{
  const key=customFont(row.font);
  ctx.font=row.size+'px serif';ctx.textAlign='left';
  const cells=Array.from(row.text,ch=>{
   const g=glyphs.get(key+ch);
   return {g,ch,width:g?g.advance*row.size:ctx.measureText(ch).width};
  });
  const width=cells.reduce((n,c)=>n+c.width,0),scale=row.size/1000;
  let x=row.textAlign==='center'?-width/2:row.textAlign==='right'?-width:0;
  for(const {g,ch,width} of cells){
   if(!g){
    // Only this uncovered character may use the system face.
    const y=row.size*(key==='serif'?1.1325:1.08);
    ctx.textBaseline='alphabetic';
    if(row.bold&&ctx.strokeText){ctx.lineWidth=row.size*.025;ctx.strokeText(ch,x,y);}
    ctx.fillText(ch,x,y);ctx.textBaseline='top';
   }
   else if(g.path.length){
    const a=g.path,y=row.size*g.baseline;
    ctx.beginPath();
    for(let i=0;i<a.length;){
     switch(a[i++]){
      case 0:ctx.moveTo(x+a[i++]*scale,y-a[i++]*scale);break;
      case 1:ctx.lineTo(x+a[i++]*scale,y-a[i++]*scale);break;
      case 2:ctx.quadraticCurveTo(x+a[i++]*scale,y-a[i++]*scale,x+a[i++]*scale,y-a[i++]*scale);break;
      case 3:ctx.bezierCurveTo(x+a[i++]*scale,y-a[i++]*scale,x+a[i++]*scale,y-a[i++]*scale,x+a[i++]*scale,y-a[i++]*scale);break;
      case 4:ctx.closePath();break;
     }
    }
    ctx.fill();
    if(row.bold){ctx.lineWidth=row.size*.025;ctx.lineJoin='round';ctx.stroke();}
   }
   x+=width;
  }
  return width;
 };
}
