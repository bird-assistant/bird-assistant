package cn.yuji.field;

import android.graphics.*;
import android.view.*;
import android.widget.SeekBar;
import java.util.Locale;

/** A continuous draggable log ruler. SeekBar retains native keyboard and TalkBack controls. */
final class ZoomRail extends SeekBar {
    private final Viewfinder host;
    private final float dp;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private float down,z;
    private boolean moving;
    ZoomRail(Viewfinder host){
        super(host);
        this.host=host;dp=getResources().getDisplayMetrics().density;
        setMax(Math.max(1,Math.round((host.max-host.min)*10)));
        setProgress(Math.round((host.zoom-host.min)*10));
        setKeyProgressIncrement(1);
        setBackground(null);setThumb(null);setProgressDrawable(null);setPadding(0,0,0,0);
        paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(11*dp);
        setOnSeekBarChangeListener(new OnSeekBarChangeListener(){
            public void onStartTrackingTouch(SeekBar v){}
            public void onStopTrackingTouch(SeekBar v){}
            public void onProgressChanged(SeekBar v,int progress,boolean user){
                if(user)host.setZoom(host.min+(host.max-host.min)*progress/getMax());
            }
        });
        sync();
    }
    void sync(){
        setProgress(host.max<=host.min?0:Math.round((host.zoom-host.min)*getMax()/(host.max-host.min)));
        setContentDescription("调整变焦，当前 "+host.multiple());
        invalidate();
    }
    @Override protected synchronized void onDraw(Canvas c){
        float mid=getWidth()*.5f;
        float from=LensScale.step(host.zoom,-mid,dp,host.min,host.max);
        float to=LensScale.step(host.zoom,mid,dp,host.min,host.max);
        float last=-100*dp,lastText=-80*dp;
        // Half-stop labels at the wide end. Reduce tick density at telephoto.
        int stride=host.zoom>20?10:host.zoom>8?5:host.zoom>4?2:1;
        for(int i=(int)Math.ceil(from*10);i<=to*10+.001f;i++){
            if(i%stride!=0&&i%10!=0)continue;
            float x=mid+LensScale.offset(host.zoom,i*.1f,dp);
            boolean big=i%10==0||(i%5==0&&host.zoom<2.2);
            if(!big&&x-last<4*dp)continue;
            last=x;
            paint.setColor(big?0xfff6f7ef:0x94ffffff);paint.setStrokeWidth(big?1.4f*dp:dp);
            c.drawLine(x,(big?5:11)*dp,x,19*dp,paint);
            if(big&&x-lastText>30*dp&&x>10*dp&&x<getWidth()-10*dp){
                c.drawText(i%10==0?String.valueOf(i/10):String.format(Locale.US,"%.1f",i*.1f),x,34*dp,paint);
                lastText=x;
            }
        }
        paint.setColor(0xffe3fa96);paint.setStrokeWidth(2.6f*dp);paint.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(mid,2*dp,mid,22*dp,paint);
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                down=e.getX();z=host.zoom;moving=false;
                getParent().requestDisallowInterceptTouchEvent(true);return true;
            case MotionEvent.ACTION_MOVE:
                if(Math.abs(e.getX()-down)>3*dp)moving=true;
                if(moving)host.setZoom(LensScale.step(z,down-e.getX(),dp,host.min,host.max));
                return true;
            case MotionEvent.ACTION_UP:
                if(!moving)host.setZoom(LensScale.step(z,e.getX()-getWidth()/2f,dp,host.min,host.max));
                performClick();return true;
            default:return true;
        }
    }
    @Override public boolean performClick(){super.performClick();return true;}
}
