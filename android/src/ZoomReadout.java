package cn.yuji.field;

import android.animation.ValueAnimator;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.view.View;

/** A transient, touch-through camera readout. Preset buttons have permanent labels. */
final class ZoomReadout extends View {
    private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float dp;
    private final ZoomCue cue=new ZoomCue();
    private int controlsX,controlsY;
    private boolean wide;
    private String label="";
    private final Runnable beginFade=this::invalidate;

    ZoomReadout(Viewfinder host){
        super(host);
        dp=getResources().getDisplayMetrics().density;
        // The ruler and the lower-left control already expose the value to TalkBack.
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        setClickable(false);setFocusable(false);
        pen.setColor(Color.WHITE);
        pen.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        pen.setFontFeatureSettings("tnum");
        pen.setTextAlign(Paint.Align.CENTER);
        pen.setShadowLayer(5*dp,0,dp,0xb8081614);
    }
    void place(int x,int y,boolean landscape){
        controlsX=x;controlsY=y;wide=landscape;
        if(cue.active)invalidate();
    }
    void showRatio(float value){
        label=LensScale.label(value);
        boolean motion=ValueAnimator.areAnimatorsEnabled();
        cue.update(SystemClock.uptimeMillis(),motion);
        removeCallbacks(beginFade);
        postDelayed(beginFade,ZoomCue.HOLD);
        invalidate();
    }
    void clear(){
        removeCallbacks(beginFade);
        if(cue.active){cue.active=false;invalidate();}
    }
    @Override protected void onDetachedFromWindow(){clear();super.onDetachedFromWindow();}
    @Override protected void onDraw(Canvas canvas){
        if(!cue.active)return;
        long now=SystemClock.uptimeMillis();
        float alpha=cue.opacity(now);
        if(cue.expired(now)){cue.active=false;return;}
        // Keep the visual centre clear of the ruler on short and rotated displays.
        float size=Math.min(52*dp,getHeight()*.128f);
        float x=getWidth()*.5f,y=getHeight()*.5f;
        pen.setTextSize(size);
        if(controlsY>0){
            if(wide&&y+size*.65f>controlsY)x=Math.min(x,controlsX-pen.measureText(label)*.5f-12*dp);
            else y=Math.min(y,controlsY-size*.65f);
        }
        float scale=cue.scale(now);
        pen.setAlpha(Math.round(228*alpha));
        canvas.save();
        canvas.scale(scale,scale,x,y);
        canvas.drawText(label,x,y-(pen.ascent()+pen.descent())*.5f,pen);
        canvas.restore();
        if(cue.animating(now))postInvalidateOnAnimation();
    }
}
