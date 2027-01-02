package cn.yuji.field;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;

/** Local amplitude and a selection overlay. SeekBars provide the equivalent accessible controls. */
final class CallStrip extends View {
    interface Select {void set(int from,int to);}
    private final Paint ink=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float dp;
    private final int slop;
    private final Select select;
    private CallTrace trace;
    private int begin,end,cursor=-1,anchor;
    private float downX,downY;
    private boolean tracking,drag;

    CallStrip(Context context,Select callback){
        super(context);
        select=callback;
        dp=getResources().getDisplayMetrics().density;
        slop=ViewConfiguration.get(context).getScaledTouchSlop();
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        setVisibility(GONE);
    }
    void show(CallTrace t){
        trace=t;
        setVisibility(VISIBLE);
        invalidate();
    }
    void setRange(int a,int b){
        begin=a;end=b;invalidate();
    }
    void playhead(int now){
        cursor=now;invalidate();
    }
    private float x(int ms){
        return 8*dp+(getWidth()-16*dp)*(ms-trace.from)/(trace.to-trace.from);
    }
    private int ms(float pos){
        return CallTrace.at(trace.from,trace.to,(pos-8*dp)/Math.max(1,getWidth()-16*dp));
    }
    @Override protected void onDraw(Canvas c){
        if(trace==null)return;
        float w=getWidth(),h=getHeight(),l=x(trace.from),r=x(trace.to);
        float a=x(begin),b=x(end),y=h*.5f;
        ink.setColor(Viewfinder.SOFT);
        c.drawRoundRect(0,0,w,h,12*dp,12*dp,ink);
        ink.setColor(0xff345946);
        c.drawRect(a,4*dp,b,h-4*dp,ink);
        int n=Math.min(CallTrace.COLUMNS,Math.max(1,(int)((r-l)/(3*dp))));
        float width=(r-l)/n;
        for(int i=0;i<n;i++){
            float t=trace.height(i*CallTrace.COLUMNS/n,(i+1)*CallTrace.COLUMNS/n);
            float pos=l+(i+.5f)*width,v=Math.max(dp,t*(y-9*dp));
            ink.setColor(pos>=a&&pos<=b?0xffb6edca:0xff7a9a90);
            c.drawRoundRect(pos-.32f*width,y-v,pos+.32f*width,y+v,dp,dp,ink);
        }
        ink.setColor(Viewfinder.GOLD);
        c.drawRoundRect(a-dp,4*dp,a+dp,h-4*dp,dp,dp,ink);
        c.drawRoundRect(b-dp,4*dp,b+dp,h-4*dp,dp,dp,ink);
        c.drawCircle(a,6*dp,4*dp,ink);
        c.drawCircle(b,h-6*dp,4*dp,ink);
        if(cursor>=begin&&cursor<end){
            ink.setColor(Viewfinder.WHITE);
            c.drawRect(x(cursor)-dp,3*dp,x(cursor)+dp,h-3*dp,ink);
        }
    }
    private void highlight(float pos){
        int[] times=CallTrace.select(trace.to,anchor,ms(pos),drag);
        setRange(times[0],times[1]);
    }
    private int savedA,savedB;
    private void cancelDrag(){
        tracking=false;
        getParent().requestDisallowInterceptTouchEvent(false);
        setRange(savedA,savedB);
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(trace==null||select==null)return false;
        float px=e.getX();
        if(e.getActionMasked()==MotionEvent.ACTION_DOWN){
            downX=px;downY=e.getY();anchor=ms(px);
            savedA=begin;savedB=end;
            tracking=true;drag=false;return true;
        }
        if(!tracking)return false;
        if(e.getActionMasked()==MotionEvent.ACTION_CANCEL||e.getPointerCount()!=1){
            cancelDrag();return true;
        }
        if(!drag){
            float dx=Math.abs(px-downX),dy=Math.abs(e.getY()-downY);
            if(dy>slop&&dy>dx){cancelDrag();return true;}
            if(dx>slop){drag=true;getParent().requestDisallowInterceptTouchEvent(true);}
        }
        if(drag||e.getActionMasked()==MotionEvent.ACTION_UP)highlight(px);
        if(e.getActionMasked()==MotionEvent.ACTION_UP){
            tracking=false;getParent().requestDisallowInterceptTouchEvent(false);
            if(!drag)performClick();
            select.set(begin,end);
        }
        return true;
    }
    @Override public boolean performClick(){super.performClick();return true;}
}
