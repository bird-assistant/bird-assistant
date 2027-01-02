package cn.yuji.field;

import android.graphics.*;
import android.view.*;
import android.widget.SeekBar;
import java.util.List;

/** Transparent logarithmic ruler with a fixed focus line and native accessibility. */
final class ZoomRail extends SeekBar {
    private final Viewfinder host;
    private final ZoomPanel panel;
    private final List<LensScale.Tick> ticks;
    private final float dp,slop;
    private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    private float downX,downY,anchor;
    private int axis;
    private String reading="";
    ZoomRail(Viewfinder host,ZoomPanel panel){
        super(host);
        this.host=host;this.panel=panel;
        ticks=LensScale.ticks(host.min,host.max);
        dp=getResources().getDisplayMetrics().density;
        slop=ViewConfiguration.get(host).getScaledTouchSlop();
        setMax(Math.max(1,Math.round((host.max-host.min)*10)));
        setKeyProgressIncrement(1);
        setBackground(null);setThumb(null);setProgressDrawable(null);setPadding(0,0,0,0);
        pen.setTextAlign(Paint.Align.CENTER);pen.setTextSize(11.5f*dp);
        pen.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setShadowLayer(dp*2,0,dp,0xff06110e);
        setOnSeekBarChangeListener(new OnSeekBarChangeListener(){
            public void onStartTrackingTouch(SeekBar v){}
            public void onStopTrackingTouch(SeekBar v){}
            public void onProgressChanged(SeekBar v,int progress,boolean user){
                if(user){
                    panel.stop();
                    host.setZoom(host.min+(host.max-host.min)*progress/getMax());
                }
            }
        });
    }
    void sync(){
        int p=Math.round((host.zoom-host.min)*getMax()/(host.max-host.min));
        if(p!=getProgress())setProgress(p);
        String value=LensScale.label(host.zoom);
        if(!reading.equals(value)){
            reading=value;setContentDescription("左右滑动变焦，当前 "+value);
        }
        invalidate();
    }
    @Override protected synchronized void onDraw(Canvas c){
        float mid=getWidth()*.5f;
        float last=-100*dp,lastRight=-100*dp;
        pen.setColor(0x65ffffff);pen.setStrokeWidth(.6f*dp);
        c.drawLine(dp*5,20*dp,getWidth()-5*dp,20*dp,pen);
        for(LensScale.Tick tick:ticks){
            float x=mid+LensScale.offset(host.zoom,tick.value,dp);
            if(x<=0||x>=getWidth())continue;
            boolean big=tick.text!=null;
            if(!big&&x-last<4*dp)continue;
            last=x;
            float fade=Math.min(1,Math.min(x,getWidth()-x)/(mid*.21f));
            pen.setColor(Color.WHITE);pen.setAlpha((int)((big?250:188)*fade));
            pen.setStrokeWidth(big?1.55f*dp:dp);
            c.drawLine(x,(big?7:13)*dp,x,19*dp,pen);
            if(big){
                float half=pen.measureText(tick.text)*.5f;
                if(x-half>=lastRight+7*dp&&x>=half&&x+half<=getWidth()){
                    c.drawText(tick.text,x,36*dp,pen);lastRight=x+half;
                }
            }
        }
        pen.setColor(0xffe4ffa3);pen.setStrokeWidth(2.6f*dp);
        c.drawLine(mid,3*dp,mid,23*dp,pen);
    }
    private void drag(float dx){
        float value=LensScale.step(anchor,-dx,dp,host.min,host.max);
        host.setZoom(LensScale.tenth(value,host.min,host.max));
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            panel.startDrag();anchor=host.zoom;axis=0;
            downX=e.getX();downY=e.getY();
            getParent().requestDisallowInterceptTouchEvent(true);return true;
        }
        if(action==MotionEvent.ACTION_CANCEL||e.getPointerCount()!=1){
            axis=-1;panel.finishDrag();return true;
        }
        float dx=e.getX()-downX,dy=e.getY()-downY;
        if(axis==0&&Math.max(Math.abs(dx),Math.abs(dy))>slop)
            axis=Math.abs(dy)>Math.abs(dx)*1.2f?2:1;
        if(axis==1)drag(dx);
        if(action==MotionEvent.ACTION_UP){
            panel.finishDrag();
            if(axis==2&&dy>28*dp)panel.dismiss();
            if(axis==0){
                float z=LensScale.step(anchor,e.getX()-getWidth()/2f,dp,host.min,host.max);
                panel.choose(LensScale.tenth(z,host.min,host.max));performClick();
            }
        }
        return true;
    }
    @Override public boolean performClick(){super.performClick();return true;}
}
