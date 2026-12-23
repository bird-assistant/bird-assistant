/** Bounded preview work. These are analysis copies, never replacements for a shutter photo. */
export function sceneGrid(bytes:Uint8Array,w:number,h:number){
  const out:number[]=[];
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    let sum=0;
    for(const dy of [1,2,3])for(const dx of [1,2,3]){
      const p=4*(Math.floor((y*4+dy)*h/32)*w+Math.floor((x*4+dx)*w/32));
      sum+=bytes[p]*3+bytes[p+1]*6+bytes[p+2];
    }
    out.push(sum/90);
  }
  return out;
}
export class LiveSampling {
  private sent=-Infinity;
  private checked=-Infinity;
  private stable=0;
  private confirming=false;
  private signature:number[]=[];
  private sentSignature:number[]=[];
  private target='';
  private changed=false;
  sceneChanged(){return this.changed;}
  private compareScene(){
    const a=this.sentSignature,b=this.signature;
    // Compare transmitted frames, including when the native camera skipped an intermediate sample.
    const delta=b.map((v,i)=>v-a[i]);
    const mean=(v:number[])=>v.reduce((sum,n)=>sum+n,0)/v.length;
    const shift=mean(delta);
    const structure=delta.map(v=>Math.abs(v-shift));
    // Ignore moderate uniform exposure sweeps. A new subject can replace only the centre.
    const centre=structure.filter((_,i)=>i%8>=2&&i%8<=5&&i>=16&&i<48);
    this.changed=a.length>=16&&a.length===b.length&&(
      Math.abs(shift)>=58||
      (mean(structure)>=24&&structure.filter(n=>n>=22).length>=b.length*.3)||
      (b.length===64&&mean(centre)>=39&&centre.filter(n=>n>=32).length>=9));
    this.sentSignature=b.slice();
    if(this.changed){this.target='';this.stable=0;}
  }
  // Leave time for encoding and transport before the 1600 ms overlay expires.
  private latency?:number;
  roundTrip(ms:number){if(Number.isFinite(ms)&&ms>=0)this.latency=ms;}
  private previousMode='';
  feedback(targets:Array<{id:number;appearance:string;state?:string}>){
    this.confirming=targets.some(track=>track.appearance==='tentative'||(track.appearance==='confirmed'&&track.state==='waiting_for_quality'));
    const key=targets.filter(track=>track.appearance!=='lost').map(track=>track.id).sort((a,b)=>a-b).join(',');
    this.stable=key&&key===this.target?this.stable+1:0;this.target=key;
  }
  interval(mode:string,server:number){return this.confirming?Math.max(server,450):Math.max(server,mode==='burst'?500:mode==='wait'?(this.stable>=3?4000:1800):(this.stable>=4?(this.latency===undefined?1600:Math.max(1000,1400-this.latency)):1000));}
  nextDelay(now:number,mode:string,server:number){return Math.max(0,this.sent+this.interval(mode,server)-now,this.checked+Math.max(300,server)-now);}
  allow(now:number,mode:string,server:number,rgba:ArrayBuffer,w=0,h=0){
    if(mode!==this.previousMode){this.stable=0;this.previousMode=mode;}
    if(now-this.checked<Math.max(300,server))return false;
    this.checked=now;const bytes=new Uint8Array(rgba),signature:number[]=w>0&&h>0&&w*h*4===bytes.length?sceneGrid(bytes,w,h):[];
    if(!signature.length)for(let i=0;i<64;i++){const p=Math.floor(i*Math.max(0,bytes.length/4-1)/63)*4;signature.push(((bytes[p]||0)*3+(bytes[p+1]||0)*6+(bytes[p+2]||0))/10);}
    const motion=this.signature.length?signature.reduce((sum,n,i)=>sum+Math.abs(n-this.signature[i]),0)/signature.length:0;
    this.signature=signature;if(motion>12)this.stable=0;
    if(now-this.sent<this.interval(mode,server))return false;
    this.compareScene();this.sent=now;return true;
  }
  recordSignature(now:number,mode:string,signature?:number[]){
    if(mode!==this.previousMode){this.stable=0;this.previousMode=mode;}
    this.checked=now;
    if(signature&&signature.length){
      const motion=this.signature.length===signature.length?signature.reduce((sum,n,i)=>sum+Math.abs(n-this.signature[i]),0)/signature.length:0;
      this.signature=signature;if(motion>12)this.stable=0;
    }
    this.compareScene();this.sent=now;
  }
}

export class RecoveryFrames<T extends {id:string;capturedAt:string;image:ArrayBuffer}> {
  private entries:Array<{value:T;score:number}>=[];
  constructor(private age=20000,private budget=2400000){}
  private prune(now:number){this.entries=this.entries.filter(item=>now-Date.parse(item.value.capturedAt)<=this.age&&Date.parse(item.value.capturedAt)<=now+1000);}
  add(value:T,score:number,now=Date.now()){
    this.prune(now);if(!(score>0)||value.image.byteLength>this.budget)return;
    this.entries=this.entries.filter(item=>item.value.id!==value.id);
    this.entries.push({value,score});this.entries.sort((a,b)=>b.score-a.score||b.value.capturedAt.localeCompare(a.value.capturedAt));
    this.entries=this.entries.slice(0,2);
    while(this.entries.reduce((sum,item)=>sum+item.value.image.byteLength,0)>this.budget)this.entries.pop();
  }
  list(now=Date.now()){this.prune(now);return this.entries.map(item=>item.value);}
  clear(){this.entries=[];}
}
