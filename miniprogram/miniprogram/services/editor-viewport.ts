type WindowSize={windowHeight:number;screenHeight:number;screenTop?:number};

/** A fixed editor owns keyboard avoidance; native inputs must not also push the page. */
export class EditorViewport {
  private resting=0;
  private screen=0;
  private chrome=0;
  private keyboard=0;
  private focused=false;

  measure(window:WindowSize){
    const height=Number.isFinite(window.windowHeight)?Math.max(0,window.windowHeight):0;
    if(!this.resting||(!this.keyboard&&!this.focused)){
      this.resting=height;this.chrome=Math.max(0,window.screenHeight-height);
    }else if(this.screen&&this.screen!==window.screenHeight){
      // Rotation changes the physical height; preserve the system chrome, not the old portrait height.
      this.resting=Math.max(height,window.screenHeight-this.chrome);
    }
    this.screen=window.screenHeight;
    // A docked system keyboard is in screen coordinates. Current clients report
    // the window origin, so event ordering and existing window clipping do not
    // require a guessed resting height (or a second subtraction).
    if(typeof window.screenTop==='number'&&Number.isFinite(window.screenTop)&&window.screenTop>=0&&Number.isFinite(window.screenHeight)&&window.screenHeight>0&&window.screenTop<=window.screenHeight){
      return this.keyboard?Math.max(0,Math.min(height,window.screenHeight-window.screenTop-this.keyboard)):height;
    }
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
