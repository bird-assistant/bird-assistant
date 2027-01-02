package cn.yuji.field;

import android.animation.ValueAnimator;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.view.animation.DecelerateInterpolator;
import android.widget.*;
import java.util.*;
import static cn.yuji.field.CameraUi.*;

/** Presets float over the image. The separate ruler owns fine dragging. */
final class ZoomPanel extends LinearLayout {
    private final Viewfinder host;
    private final Runnable collapse;
    private final List<Float> stops;
    private final ArrayList<TextView> keys=new ArrayList<>();
    private final LinearLayout row;
    private final HorizontalScrollView viewport;
    private final TextView less,more;
    private final ZoomRail rail;
    private ValueAnimator glide;
    private int selected=-1;
    private String last="";
    private boolean adjusting;
    private int d(int dp){return host.dp(dp);}

    ZoomPanel(Viewfinder host,Runnable collapse){
        super(host);
        this.host=host;this.collapse=collapse;
        stops=LensScale.stops(host.min,host.max);
        setOrientation(VERTICAL);
        LinearLayout shortcuts=host.line();
        less=stepper(false);more=stepper(true);
        shortcuts.addView(less,lp(d(44),d(48)));
        row=host.line();row.setBaselineAligned(false);
        viewport=new HorizontalScrollView(host){
            private float x,y;
            private boolean swipe;
            @Override protected void onMeasure(int w,int h){
                int size=LensScale.presetSize(MeasureSpec.getSize(w),keys.size(),d(43),d(46));
                for(TextView key:keys){
                    ViewGroup.LayoutParams p=key.getLayoutParams();
                    p.width=p.height=size;
                }
                super.onMeasure(w,h);
            }
            @Override public boolean onInterceptTouchEvent(MotionEvent e){
                if(e.getActionMasked()==MotionEvent.ACTION_DOWN){
                    x=e.getX();y=e.getY();swipe=false;
                }
                if(row.getWidth()>getWidth())return super.onInterceptTouchEvent(e);
                if(e.getActionMasked()==MotionEvent.ACTION_MOVE&&Math.abs(e.getX()-x)>d(9)
                    &&Math.abs(e.getX()-x)>Math.abs(e.getY()-y))swipe=true;
                return swipe;
            }
            @Override public boolean onTouchEvent(MotionEvent e){
                if(!swipe)return super.onTouchEvent(e);
                if(e.getActionMasked()==MotionEvent.ACTION_UP&&Math.abs(e.getX()-x)>d(20)){
                    float dir=x-e.getX();
                    int n=selected;
                    if(dir>0&&stops.get(n)<=host.zoom+.05f)n++;
                    if(dir<0&&stops.get(n)>=host.zoom-.05f)n--;
                    if(n>=0&&n<stops.size())choose(stops.get(n));
                }
                return true;
            }
        };
        viewport.setFillViewport(true);viewport.setHorizontalScrollBarEnabled(false);viewport.setOverScrollMode(OVER_SCROLL_NEVER);
        viewport.addView(row);
        shortcuts.addView(viewport,new LayoutParams(0,d(48),1));
        shortcuts.addView(more,lp(d(44),d(48)));
        addView(shortcuts,lp(-1,-2));
        for(float value:stops){
            TextView key=host.field.one(LensScale.label(value),13,WHITE,true);
            key.setShadowLayer(d(3),0,d(1),0xff05120f);
            key.setTextDirection(TEXT_DIRECTION_LTR);
            key.setHorizontallyScrolling(false);key.setMaxLines(1);
            key.setAutoSizeTextTypeUniformWithConfiguration(10,13,1,android.util.TypedValue.COMPLEX_UNIT_SP);
            key.setPadding(d(3),0,d(3),0);
            host.field.press(key,"变焦 "+key.getText(),v->choose(value));
            keys.add(key);
            row.addView(key,lp(d(46),d(46)));
        }
        viewport.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(r-l!=or-ol)reveal(false);
        });
        rail=new ZoomRail(host,this);
        addView(rail,lp(-1,d(46)));
        sync();
    }
    private TextView stepper(boolean plus){
        TextView step=host.field.one(plus?"+":"−",23,WHITE,false);
        step.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        step.setShadowLayer(d(3),0,d(1),0xff091912);
        return host.field.press(step,plus?"放大 0.1 倍":"缩小 0.1 倍",v->{
            stop();
            host.setZoom(LensScale.nudge(host.zoom,plus?1:-1,host.min,host.max));
            reveal(true);
        });
    }
    private void reveal(boolean animate){
        if(viewport.getWidth()==0||selected<0)return;
        TextView key=keys.get(selected);
        int to=LensScale.scrollTarget(key.getLeft()+key.getWidth()/2,viewport.getWidth(),row.getWidth());
        if(animate&&ValueAnimator.areAnimatorsEnabled())viewport.smoothScrollTo(to,0);
        else viewport.scrollTo(to,0);
    }
    private void state(TextView t,boolean enabled){
        t.setEnabled(enabled);
        t.setAlpha(enabled?1:.42f);
    }
    void sync(){
        rail.sync();
        String reading=LensScale.label(host.zoom);
        state(less,host.zoom>host.min);state(more,host.zoom<host.max);
        if(reading.equals(last))return;
        last=reading;
        int i=LensScale.closest(stops,host.zoom);
        if(selected!=i){
            if(selected>=0){
                TextView prev=keys.get(selected);
                prev.setText(LensScale.label(stops.get(selected)));
                prev.setContentDescription("变焦 "+prev.getText());
                prev.setTextColor(WHITE);prev.setSelected(false);prev.setBackground(null);
            }
            selected=i;
            GradientDrawable dot=new GradientDrawable();
            dot.setShape(GradientDrawable.OVAL);dot.setColor(0xd0083026);
            dot.setStroke(Math.max(1,d(1)),0x8ceaf9bb);
            TextView key=keys.get(i);
            android.graphics.drawable.InsetDrawable circle=new android.graphics.drawable.InsetDrawable(dot,d(3));
            key.setBackground(circle);key.setSelected(true);key.setTextColor(LIME);
        }
        TextView key=keys.get(i);
        if(!adjusting&&(key.getLeft()<viewport.getScrollX()||
                key.getRight()>viewport.getScrollX()+viewport.getWidth()))reveal(true);
        key.setText(reading);
        key.setContentDescription("当前 "+reading+"，点按回到 "+LensScale.label(stops.get(i)));
    }
    void choose(float z){
        stop();
        if(!ValueAnimator.areAnimatorsEnabled()||Math.abs(z-host.zoom)<.15f){
            host.setZoom(z);reveal(true);return;
        }
        float start=host.zoom;
        float delta=LensScale.offset(start,z,1);
        glide=ValueAnimator.ofFloat(0,1);
        glide.setDuration(Math.min(320,155+(int)Math.abs(delta)/2));
        glide.setInterpolator(new DecelerateInterpolator(1.5f));
        glide.addUpdateListener(v->{
            float t=(float)v.getAnimatedValue();
            host.setZoom(t>=1?z:LensScale.step(start,delta*t,1,host.min,host.max));
        });
        glide.start();
    }
    void stop(){
        if(glide!=null){glide.cancel();glide=null;}
        adjusting=false;
    }
    void startDrag(){stop();adjusting=true;}
    void finishDrag(){adjusting=false;reveal(true);}
    void dismiss(){collapse.run();}
    @Override protected void onDetachedFromWindow(){stop();super.onDetachedFromWindow();}
}
