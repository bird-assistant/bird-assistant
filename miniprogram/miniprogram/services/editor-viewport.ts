type WindowSize={windowHeight:number;screenHeight:number};

/** A fixed editor owns keyboard avoidance; native inputs must not also push the page. */
export class EditorViewport {
  private resting=0;
  private screen=0;
  private chrome=0;
  private keyboard=0;
  private focused=false;

  measure(window:WindowSize){
    const height=Math.max(0,window.windowHeight);
    if(!this.resting||(!this.keyboard&&!this.focused)){
      this.resting=height;this.chrome=Math.max(0,window.screenHeight-height);
    }else if(this.screen&&this.screen!==window.screenHeight){
      // Rotation changes the physical height; preserve the system chrome, not the old portrait height.
      this.resting=Math.max(height,window.screenHeight-this.chrome);
    }
    this.screen=window.screenHeight;
    // Android may already resize windowHeight. Overlay keyboards need the other side of the minimum.
    return Math.max(0,Math.min(height,this.resting-this.keyboard));
  }

  focus(window:WindowSize){this.measure(window);this.focused=true;}
  blur(){this.focused=false;}
  keyboardChanged(height:number,window:WindowSize){
    this.keyboard=Number.isFinite(height)?Math.max(0,height):0;
    return this.measure(window);
  }
}
