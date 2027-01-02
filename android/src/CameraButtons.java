package cn.yuji.field;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;
import android.widget.Button;

/** Draw camera controls at display resolution. No scaled bitmap edges. */
final class CameraButtons extends View {
    private final boolean settings;
    private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    CameraButtons(Viewfinder host,boolean settings){
        super(host);
        this.settings=settings;
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setStrokeWidth(1.85f);
    }
    @Override public CharSequence getAccessibilityClassName(){return Button.class.getName();}
    @Override protected void onDraw(Canvas c){
        c.save();
        c.scale(getWidth()/44f,getHeight()/44f);
        pen.setStyle(Paint.Style.FILL);
        pen.setColor(0xb80a231f);
        c.drawCircle(22,22,21,pen);
        pen.setColor(CameraUi.WHITE);
        if(settings){
            pen.setStyle(Paint.Style.STROKE);
            slider(c,18,14.5f);
            slider(c,26,22);
            slider(c,19.5f,29.5f);
        }else{
            c.drawRoundRect(15.8f,14,19.6f,30,1.3f,1.3f,pen);
            c.drawRoundRect(24.4f,14,28.2f,30,1.3f,1.3f,pen);
        }
        c.restore();
    }
    private void slider(Canvas c,float x,float y){
        c.drawLine(12,y,x-2.7f,y,pen);
        c.drawCircle(x,y,2.45f,pen);
        c.drawLine(x+2.7f,y,32,y,pen);
    }
}
