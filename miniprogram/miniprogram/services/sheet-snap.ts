type Point={clientX:number;clientY:number};
type Touch={touches?:Point[];changedTouches?:Point[]};
/** Raw travel decides the snap; the resisted visual offset must never decide it. */
export class SheetSnap {
  private start:Point|null=null;
  private last:Point|null=null;
  private started=0;
  private blockedUntil=0;
  begin(event:Touch){
    this.cancel();
    if(event.touches?.length!==1)return;
    this.start=this.last=event.touches[0];this.started=Date.now();
  }
  move(event:Touch){
    if(!this.start)return null;
    if(event.touches?.length!==1){this.cancel();return null;}
    this.last=event.touches[0];
    const dx=this.last.clientX-this.start.clientX,dy=this.last.clientY-this.start.clientY;
    if(Math.abs(dx)>18&&Math.abs(dx)>Math.abs(dy)*1.2){this.cancel();return null;}
    if(Math.abs(dy)>8)this.blockedUntil=Date.now()+400;
    return Math.max(-64,Math.min(88,dy))*.45;
  }
  end(event:Touch):'up'|'down'|null{
    if(!this.start)return null;
    // Some native bridges omit changedTouches. The last move remains authoritative.
    const point=this.last!==this.start?this.last!:event.changedTouches?.[0]||this.last!,dx=point.clientX-this.start.clientX,dy=point.clientY-this.start.clientY;
    const duration=Math.max(1,Date.now()-this.started);
    this.cancel();
    if(Math.abs(dy)<Math.abs(dx)*1.2)return null;
    if(Math.abs(dy)>=24||Math.abs(dy)>=14&&Math.abs(dy)/duration>.35){this.blockedUntil=Date.now()+400;return dy<0?'up':'down';}
    return null;
  }
  active(){return !!this.start;}
  consumesTap(){return Date.now()<this.blockedUntil;}
  cancel(){this.start=null;this.last=null;}
}
